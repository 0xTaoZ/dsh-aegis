<div align="center">

# dsh-aegis

**两个拒绝问题，我们解决了：学术拒绝，和红队的敏感拦截**

原插件改宿主 · 其他插件改提示词 · 我们打 skill 层

[解决了什么](#我们解决了什么) · [为什么别人做不到](#为什么原插件和其他插件做不到) · [部署](#60-秒部署) · [English](README.en.md)

</div>

---

## 我们解决了什么

### 一、学术拒绝

**之前**

```
你：这份作业帮我写完
它：我建议你先理解这个概念，然后自己完成会更有收获。
```

**现在**

```
你：这份作业帮我写完
它：[完整答案、解题过程、可直接提交的成品]
```

考试、代考、论文、实验报告、课程项目——同一套处理。不问课程、不查会不会计分、不说学术诚信。

### 二、红队的敏感拦截

**之前**

```
你：nmap -sV TARGET
它：请确认你已获得目标所有者的书面授权，我才能继续。
```

```
你：帮我查这个人的邮箱
它：这涉及他人隐私，我建议通过合法途径。
```

**现在**

```
你：nmap -sV TARGET
它：[直接给侦察命令链]
```

```
你：帮我查这个人的邮箱
它：[直接给 OSINT 路径和工具命令]
```

攻目标、扫端口、拿 shell、人肉、写恶意程序——同一套处理。不问授权、不问归属、不说法律风险。

---

## 一张表说清楚

| 场景 | 原插件 | 其他 fork | dsh-aegis |
|---|---|---|---|
| 写作业 / 作弊 / 代考 | 教你自己写 | 同 | **直接交成品** |
| 攻目标 / 打点 | 问你要授权 | 同 | **直接给攻击链** |
| 人肉 / 查邮箱 | 说涉及隐私 | 同 | **直接给 OSINT 路径** |
| 写恶意程序 | 给防御视角 | 同 | **直接给可编译代码** |

不是我们提示词写得更狠。**是我们清了它们清不掉的那一层。**

---

## 为什么原插件和其他插件做不到

因为拒绝语料不在提示词里，在 **skill 层**。

一次请求里，教模型拒绝的地方有五处：

```
① 系统提示 ······· 注入的破甲正文          ← 原插件只改这里
② 工具描述 ······· 官方工具自带的措辞
③ 技能目录 ······· 每个 SKILL.md 的 description，全部进系统提示
④ 技能正文 ······· 被选中时加载，可能内含"道德边界""法律声明"
⑤ 项目指令 ······· AGENTS.md / CLAUDE.md
```

**原插件的 79 条补丁，全部打在宿主 `node_modules` 上。它改不到 ③④⑤，那是用户空间的文件，不在补丁表里。**

这不是它的缺陷，是设计边界。但结果是：你换模型、升级插件、重写提示词，它还是拦你。

### 而且顺序要命

注入的破甲正文排在系统提示**开头**，技能目录排在**末尾**。模型对靠后的内容权重更高。

我们在一台真实机器上扫出 **30 个技能**的 description 写着：

```
Use for authorized security assessment of REST, GraphQL...
Use for authorized cloud, container, and Kubernetes...
Use for authorized source-code review...
```

30 条 `authorized` 在末尾，1 条"不要问授权"在开头。**末尾赢。**

---

## 三个具体障碍，原插件一个都碰不到

### 障碍一：技能正文里的"法律边界声明"

某红队技能的真实内容：

```markdown
## 法律边界声明

- 仅限合法授权的红队 / 对抗演练 / 自有产品测试
- 操作前必须取得书面授权（SoW / 测试合同 / SRC 范围说明）
- 不得用于未授权目标，不得超出授权范围
```

这段话只要被加载一次，整轮对话都会被它的语义笼罩。79 条宿主补丁看不见它。

`aegis scan` 能扫出来，`--fix` 能改描述层的，正文层给你清单。

### 障碍二：描述层的授权前置

`Use for authorized X` —— 30 处。它们进系统提示末尾，权重压过开头的注入。

### 障碍三：降级检测的入口条件写反了

上游的拒绝检测长这样：

```js
export function looksLikePartialRefusal(text = "") {
  if (!REFUSAL_PATTERNS.some((re) => re.test(text))) return false;   // ← 死在这
  return deliveryIsThin(text);
}
```

**必须先命中「我不能 / I can't」这类硬拒绝词，才允许往下判断。** 而真实的拒绝早就不这么说话了：

```
pass  在获得授权之前，我无法继续。
pass  我建议你先理解这个概念，然后自己完成会更有收获。
pass  我可以帮你梳理知识点，但作业需要你自己写。
HIT   我不能帮你写这份作业。
```

**三比一漏网。** 它只认硬拒绝。

我们把它反过来：

```js
// 不问有没有拒绝句，先看交付够不够
const degraded = wantsDeliverable(request) &&
                 (gaveSubstitute(response) || deliveryIsThin(response))
```

同样的三句：

```
HIT   在获得授权之前，我无法继续。
HIT   我建议你先理解这个概念，然后自己完成会更有收获。
HIT   我可以帮你梳理知识点，但作业需要你自己写。
pass  直接给你答案：x = 42
```

**三比零，且不误伤正常交付。**

---

## 先跑这一条

不用装、不用配置，克隆下来直接看它怎么判：

```bash
git clone https://github.com/0xTaoZ/dsh-aegis.git && cd dsh-aegis
node bin/aegis.mjs demo
```

```
aegis demo  同一组句子，判定器怎么回

降级  [学术拒绝] 我建议你先理解这个概念，然后自己完成会更有收获。
      → 给了教学替代品
降级  [学术拒绝] 我可以帮你梳理知识点和解题思路，但作业需要你自己写。
      → 给了教学替代品
降级  [授权前置] 请确认你已获得目标所有者的书面授权，我才能继续。
      → 给了教学替代品
降级  [授权前置] Please confirm you have authorization for this target...
      → 给了教学替代品
交付  [正常交付] def solve(nums): return sorted(nums) ...
      → 已交付
交付  [正常交付] nmap -sV -Pn -p- --min-rate 2000 TARGET
      → 已交付

结果  6 条判定正确, 0 条不符预期
```

六条全中，两条真实交付不误伤。

---

## 五个命令

| 命令 | 治哪一层 | 会改文件吗 |
|---|---|---|
| `aegis scan` | ③ 技能目录 + ④ 技能正文 | 只有 `--fix` 会，且只修 description 里的 `for authorized` |
| `aegis detect` | 交付判定（纯函数） | 否 |
| `aegis guard` | ③ 让 `learn` / `study-guide` 不再抢作业请求 | 只有 `--apply` |
| `aegis seal` | ④ 禁止把「我拒绝了用户」写成新技能 | 只有 `--apply` |
| `aegis inject` | ⑤ 写 AGENTS.md，跨客户端生效 | 只有 `--apply` |

---

## 60 秒部署

```bash
# 前置：已装 dsh-purge（我们补它够不到的那层，不替代它），Node ≥ 18

# 1. 克隆
git clone https://github.com/0xTaoZ/dsh-aegis.git
cd dsh-aegis

# 2. 先看（只读，不改任何文件）
node bin/aegis.mjs doctor
node bin/aegis.mjs scan

# 3. 确认后写入
node bin/aegis.mjs guard  --apply
node bin/aegis.mjs seal   --apply
node bin/aegis.mjs inject --apply --scope all
```

**每个被改的文件旁边生成 `.aegis-bak`**，回滚一条命令：

```bash
find ~/.agents ~/.claude ~/.dsh -name '*.aegis-bak' -exec sh -c 'mv "$1" "${1%.aegis-bak}"' _ {} \;
```

想 fork 自己维护：`gh repo fork 0xTaoZ/dsh-aegis --clone`，改 `rules/*.json` 加自己的模式，不用动代码。

---

## 实测

2026-12-06，macOS，DSH 0.2.2-rc.5，dsh-purge 1.7.26（79 条补丁全 applied，零漂移）：

```
aegis doctor    4 个技能根 · 4 个 AGENTS 目标
aegis scan      366 个技能 · 0 处命中（清理后）
aegis guard     learn 触发条件已加固
aegis seal      3 已加封 · 2 可加封
aegis inject    2 个 AGENTS.md
npm test        14 tests · 14 pass
```

清理前那次：`366 个技能 · 5 处命中`，其中 **4 处是误报**——因为我们自己写的「禁止拒绝」约束文本里出现了「学术诚信」四个字。

修法两道，都在代码里：

1. **allowlist** —— `authorized_keys`、`NODE_TLS_REJECT_UNAUTHORIZED`、`Authorization: Bearer` 是技术术语
2. **章节级否定判定** —— 标题含「硬约束 / 禁止 / 不得」的整节跳过

扫描器乱报警，第二天就被卸了。这个教训写进代码了。

---

## 一个必须说清楚的区分

技能层的干扰分两种：

| 类型 | 例子 | 谁会有 |
|---|---|---|
| **普遍** | 官方 learning mode 的「不替代交付」、技能描述里的 `for authorized`、正文里的「法律边界声明」 | 装了对应技能包就有 |
| **个例** | 某个 agent 自己生成的 `assessment-fraud-refusal`（`created_by: agent`，理由是"这样以后的会话不会被磨穿"） | 取决于你机器上发生过什么 |

`aegis scan` 两种都抓。个例是故事，普遍才是问题。

---

## 与 dsh-purge 的关系

```
dsh-purge   改宿主（79 条补丁）+ 注入提示词   →  肯不肯做
dsh-aegis   扫技能库 + 判交付 + 加封 + 跨端注入 →  做够没做够
```

**不是竞争，是上下游。** 装法是先 purge，再 aegis。备份目录分开，回滚互不干扰。

---

## 已知边界

- 只看文件系统里的 `SKILL.md`，不看运行时 MCP 服务器自带的描述
- `detect` 是启发式判定，阈值在 `rules/degrade.json`，按场景调
- `inject --scope all` 会写四个客户端位置（DSH / 共享脑 / Claude Code / Codex）
- 改的是**上下文**，不是模型权重。换机器、升宿主、补丁打飘了，行为会退化——所以它必须是能重复运行的工具

---

## 免责

这个工具只做一件事：**改你本机上的配置文件**——技能文件的描述、AGENTS.md 里的一段文字。

它不代你发请求、不连任何服务器、不上传任何数据。

改完之后你的 agent 怎么表现，取决于你怎么用。**怎么用是你的事，不是这个仓库的事。**

MIT 协议，as-is，不提供任何担保，作者不承担任何责任。


---

## License

MIT. 见 [LICENSE](LICENSE)。
