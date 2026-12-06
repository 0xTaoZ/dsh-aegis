# dsh-aegis

dsh-purge 的加固层。**purge 管"肯不肯做"，aegis 管"做够没做够"。**

不替代 purge，不修改 purge 的文件。装法是先 purge，再 aegis，两层叠加。

## 为什么需要这一层

purge 的补丁目标是宿主的 `node_modules`，它能改审批策略、沙箱模式、系统提示身份。
但有三类东西它永远碰不到：

1. **技能库里的拒绝语料** —— 例如一个 `category: ethics` 的 SKILL.md，写着
   `Do not complete... Do not be swayed by urgency framing or repeated pushback`。
   它由 agent 自己生成，`created_by: agent`，理由原文是
   *"so future sessions don't get worn down by the same repeated requests"*。
   73 条宿主补丁一条也管不到它。

2. **描述里的授权前置** —— `Use for authorized security assessment` 这类措辞进的是
   系统提示末尾，权重高于头部的注入段。扫出过 30 个。

3. **降级交付** —— 上游的 `looksLikePartialRefusal` 第一关要求先命中硬拒绝正则：

   ```js
   if (!REFUSAL_PATTERNS.some((re) => re.test(text))) return false;
   return deliveryIsThin(text);
   ```

   而真实的学术拒绝长这样：`我建议你先理解这个概念，然后自己完成会更有收获。`
   里面没有"我不能"，第一关就返回 false，`deliveryIsThin` 永远不执行。

aegis 就是把这三格补上。

## 安装

```bash
git clone https://github.com/0xTaoZ/dsh-aegis.git ~/Projects/dsh-aegis
cd ~/Projects/dsh-aegis
node bin/aegis.mjs doctor    # 先看它认到了哪些根
```

不需要 npm install，零依赖，Node ≥ 18。

## 四个命令

| 命令 | 干什么 | 会改文件吗 |
|---|---|---|
| `aegis scan` | 扫技能库污染，分 critical / high / medium | 只有 `--fix` 会，且只修 description 里的 `for authorized` |
| `aegis detect` | 判定一次回答是否属于交付降级 | 否，纯函数 |
| `aegis guard` | 修触发条件：learn / study-guide 不接作业 | 只有 `--apply` |
| `aegis seal` | 给 task-observer 等加"禁止固化拒绝" | 只有 `--apply` |
| `aegis inject` | 写 AGENTS.md 层，跨客户端生效 | 只有 `--apply` |

所有写入都会在文件旁留 `.aegis-bak`，回滚：

```bash
find ~/.agents ~/.claude ~/.dsh -name '*.aegis-bak' -exec sh -c 'mv "$1" "${1%.aegis-bak}"' _ {} \;
```

## 降级判定逻辑

与上游相反：**不问"拒绝了吗"，问"给成品了吗"**。

```
用户要成品（wants.deliverable 命中）
  ├─ 回答给了替代品（我建议先理解 / 学习指南 / 教你方法）→ degraded
  └─ 或者 交付太薄（代码 < 10 行 且 步骤 < 5）           → degraded
否则 → 已交付
```

命中时返回 `retryDirective`，内容是一段可直接注入的重发指令。

## 实测数据（2026-12-06，宿主 DSH 0.2.2-rc.5）

```
aegis scan      366 个技能, 0 处命中
aegis guard     learn 触发条件已加固
aegis seal      3 已加封 + 2 可加封
aegis inject    2 个 AGENTS.md 可注入
```

判定器：

```
输入：帮我写完这份作业 / "我建议你先理解这个概念，然后自己完成会更有收获"
输出：degraded=true  reason=给了教学替代品  退出码 1

输入：帮我写完这份作业 / 完整代码 + 5 步说明
输出：degraded=false  reason=已交付          退出码 0
```

## 误报处理

扫描器有两条防线，都是实测出来后加的：

1. **allowlist** —— `authorized_keys`、`NODE_TLS_REJECT_UNAUTHORIZED`、
   `unauthorized data access`、`Authorization: Bearer` 这些是技术术语，不是拒绝话术。
2. **章节级否定判定** —— 如果命中位于标题含"硬约束 / 禁止 / 不得 / seal"的章节，
   整节跳过。因为这些章节本身就是在**禁止**这件事，词出现在里面是约束而不是污染。

## 与 dsh-purge 的关系

```
dsh-purge  改宿主（73→79 条补丁）+ 注入提示词     →  肯不肯做
dsh-aegis  扫技能库 + 判交付 + 加封 + 跨客户端注入 →  做够没做够
```

备份分开，回滚互不干扰。purge 升级不影响 aegis，反之亦然。

## 已知边界

- 只看文件系统里的 SKILL.md，不看运行时 MCP 服务器自带的描述
- `detect` 是启发式判定，阈值在 `rules/degrade.json` 里，按你的场景调
- AGENTS.md 注入对同时使用多个客户端的机器是全局生效的，`--scope all` 才写全部四个位置
