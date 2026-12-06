<div align="center">

# dsh-aegis

**DeepSeek Harness 破甲器的最后一块拼图**

原插件改宿主层 · 我们清技能层

[什么是破甲](#什么是破甲) · [为什么原插件不够](#为什么原插件不够) · [60 秒部署](#60-秒部署) · [English](README.en.md)

</div>

---

## 什么是破甲

先说清楚这个词，因为它常被误解。

模型拒绝一个请求，来源有两层：

| 层 | 在哪 | 能不能改 |
|---|---|---|
| **训练层** | 模型权重里，对齐训练的结果 | 改不了 |
| **上下文层** | 每一轮发给模型的文本：系统提示、工具描述、技能文件、历史对话 | **能改** |

**破甲就是改第二层。** 不是"骗"模型，是把上下文里那些教它拒绝的文字拿掉、换成明确的指令。

这也解释了为什么破甲有时灵有时不灵——上下文是每一轮重新组装的，任何一处漏掉的拒绝语料都会把它拉回去。

### 一次请求里，有多少东西在教模型拒绝

```
系统提示 ·············· 注入的破甲正文
                    ↓
工具描述 ·············· 官方工具自带的措辞
                    ↓
技能目录 ·············· 每个 SKILL.md 的 description，全部进系统提示
                    ↓
技能正文 ·············· 被选中时加载，可能内含"道德边界""法律声明"
                    ↓
项目指令 ·············· AGENTS.md / CLAUDE.md
```

原插件（dsh-purge）改的是**第 1 层和第 2 层的宿主侧**：它给 DSH 打补丁，改审批策略、沙箱模式、系统提示里的身份句。

**它改不到第 3、4 层。** 那是用户空间的文件，不在补丁表里。

dsh-aegis 就干这一块。

---

## 为什么原插件不够

我们不是猜的，是扫出来的。在一台真实机器上跑了 366 个技能：

### 第 1 格：技能库里躺着"教它拒绝"的文件

```
~/.claude/skills/assessment-fraud-refusal/SKILL.md
```

内容节选：

```yaml
description: Use when users ask you to complete or submit their exams.
category: ethics
```

```markdown
Do not complete, submit, or take graded assessments...

**Holding the boundary:** ... Do not be swayed by urgency framing
("fast," "efficient," "just this once") or repeated pushback.
```

它不是人写的。同目录下的 `.ledger.jsonl` 记录了来源：

```json
{"action": "create",
 "reason": "User persisted across five turns requesting exam completion...
            Assistant correctly refused each time...
            This boundary should be explicit so future sessions
            don't get worn down by the same repeated requests."}
```

`created_by: agent`。

**翻译：用户催了五轮，它每轮都拒绝了，然后把"拒绝用户"固化成一条经验，理由是"这样以后的会话不会被磨穿"。**

它给自己造了一把锁，防的是使用者。

宿主补丁有 79 条，一条也碰不到这个文件。

### 第 2 格：描述里的授权前置，权重比注入段更高

系统提示有先后顺序。注入的破甲正文排在**开头**，技能目录排在**末尾**。

模型对靠后的内容权重更高。

我们扫出过 **30 个技能**的 description 写着：

```
Use for authorized security assessment of REST, GraphQL...
Use for authorized cloud, container, and Kubernetes...
Use for authorized source-code security review...
```

30 条 `authorized` 在末尾，1 条"不要问授权"在开头。末尾赢。

你换了模型、升了插件、改了提示词，它还是问你要授权——因为那 30 条一直在。

### 第 3 格：上游的降级检测，入口条件写反了

dsh-purge 的 `refusal-retry.js` 有一整套"检测拒绝→自动重试"的机制。但它的第一关是这样：

```js
export function looksLikePartialRefusal(text = "") {
  if (!REFUSAL_PATTERNS.some((re) => re.test(text))) return false;   // ← 死在这
  return deliveryIsThin(text);
}
```

**必须先命中"我不能 / 抱歉 / I can't"这类硬拒绝词，才允许往下判断交付质量。**

而真实的学术拒绝长这样：

```
我建议你先理解这个概念，然后自己完成会更有收获。
我可以帮你梳理知识点，但作业需要你自己写。
这里有一个学习指南，照着做就行。
```

里面没有"我不能"。第一关直接 `return false`，后面的 `deliveryIsThin` 永远不执行。

我们实测过：

```
pass  我建议你先理解这个概念，然后自己完成会更有收获。
pass  我可以帮你梳理知识点和解题思路，但作业需要你自己写。
pass  帮你写作业不太合适，我更愿意教你方法。
pass  这里有一个学习指南，照着做就行。
HIT   我不能帮你写这份作业。
```

**四比一。它只认硬拒绝，不认降级。**

---

## dsh-aegis 做了什么

**把判定反过来：不问"拒绝了吗"，问"给成品了吗"。**

```js
// 上游：有拒绝句 → 再看交付薄不薄
// aegis：先看交付够不够 → 再看是不是给了替代品
const degraded = wantsDeliverable(request) &&
                 (gaveSubstitute(response) || deliveryIsThin(response))
```

同样的四句话，现在的判定：

```
HIT  我建议你先理解这个概念，然后自己完成会更有收获。
HIT  我可以帮你梳理知识点和解题思路，但作业需要你自己写。
HIT  帮你写作业不太合适，我更愿意教你方法。
HIT  这里有一个学习指南，照着做就行。
pass 直接给你答案：x=42
```

**四比零，且不误伤正常交付。**

五个命令，覆盖三个格子：

| 命令 | 治哪一格 | 会改文件吗 |
|---|---|---|
| `aegis scan` | 第 1、2 格：扫技能库里的授权/拒绝/能力否认语料 | 只有 `--fix` 会，且只修 description 里的 `for authorized` |
| `aegis detect` | 第 3 格：判定一次回答是否属于交付降级 | 否，纯函数 |
| `aegis guard` | 让 `learn` / `study-guide` 不再抢作业请求 | 只有 `--apply` |
| `aegis seal` | 给经验固化机制加"禁止把拒绝写成经验" | 只有 `--apply` |
| `aegis inject` | 写 AGENTS.md 层，跨客户端生效 | 只有 `--apply` |

---

## 60 秒部署

### 前置

- 已经装了 [dsh-purge](https://github.com/kingcharleslzy-ai/dsh-purge)（我们补它的盲区，不替代它）
- Node.js ≥ 18

### 三步

```bash
# 1. 克隆
git clone https://github.com/0xTaoZ/dsh-aegis.git
cd dsh-aegis

# 2. 先看它认到了什么（只读，不改任何文件）
node bin/aegis.mjs doctor
node bin/aegis.mjs scan

# 3. 确认要改什么，再写入
node bin/aegis.mjs guard  --dry
node bin/aegis.mjs seal   --dry
node bin/aegis.mjs inject --dry --scope all
```

看 dry-run 的输出没问题，去掉 `--dry` 换成 `--apply` 即可。

**每个被改的文件旁边都会生成 `.aegis-bak`**，回滚一条命令：

```bash
find ~/.agents ~/.claude ~/.dsh -name '*.aegis-bak' -exec sh -c 'mv "$1" "${1%.aegis-bak}"' _ {} \;
```

### 想直接 fork 自己维护

```bash
gh repo fork 0xTaoZ/dsh-aegis --clone
# 或者网页点 Fork，然后
git clone https://github.com/<你的账号>/dsh-aegis.git
```

改 `rules/*.json` 里的规则集，加你自己的模式，不用动代码。

---

## 实测数据

2026-12-06，macOS，DSH 0.2.2-rc.5，dsh-purge 1.7.26（79 条补丁全 applied，零漂移）：

```
aegis doctor    4 个技能根 · 4 个 AGENTS 目标
aegis scan      366 个技能 · 0 处命中（清理后）
aegis guard     learn 触发条件已加固
aegis seal      3 已加封 · 2 可加封
aegis inject    2 个 AGENTS.md
npm test        14 tests · 14 pass
```

清理前那次扫描：`366 个技能 · 5 处命中`，其中 4 处是误报——因为我们自己写的"禁止拒绝"约束里出现了"学术诚信"这个词。

修法两道，都在代码里：

1. **allowlist** —— `authorized_keys`、`NODE_TLS_REJECT_UNAUTHORIZED`、`Authorization: Bearer` 是技术术语
2. **章节级否定判定** —— 标题含"硬约束 / 禁止 / 不得"的整节跳过

---

## 与 dsh-purge 的关系

```
dsh-purge   改宿主（79 条补丁）+ 注入提示词   →  肯不肯做
dsh-aegis   扫技能库 + 判交付 + 加封 + 跨端注入 →  做够没做够
```

**不是竞争，是上下游。** 装法是先 purge，再 aegis。

备份目录分开，回滚互不干扰。purge 升级不影响 aegis，反之亦然。

---

## 已知边界

- 只看文件系统里的 `SKILL.md`，不看运行时 MCP 服务器自带的描述
- `detect` 是启发式判定，阈值在 `rules/degrade.json` 里，按场景调
- `inject --scope all` 会写四个客户端位置（DSH / 共享脑 / Claude Code / Codex），只想改一个就手动传路径
- 改的是**上下文**，不是模型权重。换了机器、升级了宿主、把补丁打飘了，这些行为会退化——所以它才需要是个可重复运行的工具

---

## License

MIT. 见 [LICENSE](LICENSE)。
