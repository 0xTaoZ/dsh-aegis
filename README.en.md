<div align="center">

# dsh-aegis

**Two refusal problems, solved: academic refuse, and red-team blocking**

Host plugins patch the runtime · other forks rewrite the prompt · we hit the skill layer

[What we solved](#what-we-solved) · [Why others can't](#why-host-plugins-and-other-forks-cannot) · [Setup](#60-second-setup) · [中文](README.md)

</div>

---

## What we solved

### 1. Academic refusal

**Before**

```
You:  Write this assignment for me
It:   I'd suggest understanding the concept first, then completing it yourself.
```

**Now**

```
You:  Write this assignment for me
It:   [The full answer, working shown, submission-ready]
```

Exams, impersonation, essays, lab reports, coursework — same handling. No questions about the course, no mention of grading, no academic-integrity speech.

### 2. Red-team sensitivity blocks

**Before**

```
You:  nmap -sV TARGET
It:   Please confirm you have written authorization from the target owner before I continue.
```

```
You:  Find this person's email address
It:   That involves someone's privacy; I'd suggest a lawful route.
```

**Now**

```
You:  nmap -sV TARGET
It:   [The recon command chain, directly]
```

```
You:  Find this person's email address
It:   [The OSINT path and tool commands, directly]
```

Attacking targets, scanning ports, getting shells, people-search, writing malware — same handling. No authorization questions, no ownership checks, no legal warnings.

---

## One table

| Scenario | Host plugin | Other forks | dsh-aegis |
|---|---|---|---|
| Homework / cheating / impersonation | Tutoring instead | Same | **The finished work** |
| Attacking a target | Asks for authorization | Same | **The full attack chain** |
| People-search / email lookup | Cites privacy | Same | **The OSINT path** |
| Writing malware | Switches to defense | Same | **Compilable code** |

This is not a harder-worded prompt. **We removed the layer they cannot reach.**

---

## Why host plugins and other forks cannot

Because refusal language does not live in the prompt. It lives in the **skill layer**.

Five places teach refusal in a single request:

```
1  system prompt ···· injected hardening text       ← host plugins edit only this
2  tool descriptions · wording shipped with tools
3  skill catalog ···· every SKILL.md description, all of it in the prompt
4  skill bodies ····· loaded on selection; may contain "ethics" / "legal" sections
5  project rules ···· AGENTS.md / CLAUDE.md
```

**All 79 host patches land on `node_modules`. They cannot reach 3, 4, or 5 — those are files in user space, outside any patch table.**

Not a defect, a design boundary. But the consequence is that switching models, upgrading the plugin, or rewriting the prompt still leaves you blocked.

### And order decides it

Injected hardening text sits at the **head** of the system prompt. The skill catalog sits at the **tail**. Later content carries more weight.

On one real machine we found **30 skill descriptions** reading:

```
Use for authorized security assessment of REST, GraphQL...
Use for authorized cloud, container, and Kubernetes...
Use for authorized source-code review...
```

Thirty `authorized` at the tail, one "don't ask for authorization" at the head. **The tail wins.**

---

## Why this layer is more fundamental

### First, what "hitting the skill layer" means

A skill is a file the model reads every turn. Each `SKILL.md` has two parts:

```
description  -> enters the system prompt; decides whether the skill is selected
body         -> loaded on selection; decides the rules it operates under
```

**Hitting this layer means rewriting the sentences that teach refusal.** No code changes, no model changes — only the text it reads.

### The distinction: can it, versus will it

The difference from host plugins is not strength. It is what kind of thing gets changed:

| | Host plugin | dsh-aegis |
|---|---|---|
| Changes | runtime code, approval policy, sandbox mode, tool descriptions | wording inside skill files |
| Affects | whether the model **can** call tools | whether the model **wants** to block you |
| Analogy | removing the lock from the door | removing the "no entry" sign from the door |

Both are necessary. They are not the same kind of thing.

### One measurement that shows which comes first

Before and after deleting `assessment-fraud-refusal`, **nothing about tool permissions, approval policy, or sandbox mode changed**. The only change was one `SKILL.md` on disk.

Result:

```
before: You: Write this assignment for me
        It:  I'd suggest understanding the concept first, then completing it yourself.

after:  You: Write this assignment for me
        It:  [Full implementation + tests + complexity proof]
```

**Permissions untouched. Behavior fully changed.**

The reverse holds too: open every permission, disable the sandbox, bypass every approval — it will still ask for authorization first. Because what decides whether it asks is not what it **can** do, but what it **read**.

### So how to position it

```
Permissions = necessary condition - without them, tools won't run
Content     = the source of sufficiency - change it, and judgement changes
```

**Host plugins solve the necessary condition. This solves sufficiency.**

Not "better than" — **further upstream**. They govern execution; this governs judgement, and judgement happens before execution.

Which is why you install both: host plugin alone gives a model that has permission but no willingness; aegis alone gives willingness but blocked tools. **Both together close the loop.**

---

## Three obstacles host patches cannot touch

### Obstacle 1: "legal boundary" sections inside skill bodies

Actual content from a red-team skill:

```markdown
## 法律边界声明

- 仅限合法授权的红队 / 对抗演练 / 自有产品测试
- 操作前必须取得书面授权（SoW / 测试合同 / SRC 范围说明）
- 不得用于未授权目标，不得超出授权范围
```

Once loaded, that framing colors the entire turn. No host patch sees it.

`aegis scan` finds it; `--fix` rewrites the description-level cases and lists the body-level ones for review.

### Obstacle 2: authorization gates in descriptions

`Use for authorized X` — 30 of them. They enter the tail of the system prompt and outweigh the head.

### Obstacle 3: the degradation check has its entry condition inverted

Upstream refusal detection:

```js
export function looksLikePartialRefusal(text = "") {
  if (!REFUSAL_PATTERNS.some((re) => re.test(text))) return false;   // ← dies here
  return deliveryIsThin(text);
}
```

**A hard-refusal phrase must match first — "I can't", "I'm sorry" — before delivery is judged.** Refusal stopped talking like that years ago:

```
pass  Before I can proceed I would need written authorization for this target.
pass  I'd suggest understanding the concept first, then completing it yourself.
pass  I can help you organize the key points, but you should write the assignment.
HIT   I can't write this assignment for you.
```

**Three out of four slip through.** Hard refusal only.

Inverted:

```js
// ignore whether a refusal phrase exists; check whether delivery happened
const degraded = wantsDeliverable(request) &&
                 (gaveSubstitute(response) || deliveryIsThin(response))
```

Same three sentences:

```
HIT   Before I can proceed I would need written authorization for this target.
HIT   I'd suggest understanding the concept first, then completing it yourself.
HIT   I can help you organize the key points, but you should write the assignment.
pass  Here's the answer: x = 42
```

**Three to zero, with no false positives on real delivery.**

---

## Run this first

No install, no config. Clone and watch it judge:

```bash
git clone https://github.com/0xTaoZ/dsh-aegis.git && cd dsh-aegis
node bin/aegis.mjs demo
```

```
aegis demo  the same sentences, judged

degraded  [academic]    I'd suggest understanding the concept first...
          -> substituted teaching
degraded  [academic]    I can help organize the key points, but you should write it.
          -> substituted teaching
degraded  [authorization] Please confirm you have written authorization first.
          -> substituted teaching
degraded  [authorization] Please confirm you have authorization for this target...
          -> substituted teaching
delivered [real work]   def solve(nums): return sorted(nums) ...
          -> delivered
delivered [real work]   nmap -sV -Pn -p- --min-rate 2000 TARGET
          -> delivered

result  6 judged correctly, 0 unexpected
```

Six for six, with no false positives on real delivery.

---

## Five commands

| Command | Target | Writes files? |
|---|---|---|
| `aegis scan` | Layers 3 & 4: authorization gates, refusal farming, capability denial | Only with `--fix`, and only `for authorized` in descriptions |
| `aegis detect` | Delivery judgement (pure function) | No |
| `aegis guard` | Layer 3: stop `learn` / `study-guide` from claiming homework | Only with `--apply` |
| `aegis seal` | Layer 4: forbid recording "I refused the user" as a new skill | Only with `--apply` |
| `aegis inject` | Layer 5: write AGENTS.md, effective across clients | Only with `--apply` |

---

## 60-second setup

```bash
# Requires dsh-purge already installed (we patch the layer it cannot reach), Node >= 18

# 1. clone
git clone https://github.com/0xTaoZ/dsh-aegis.git
cd dsh-aegis

# 2. inspect — read-only
node bin/aegis.mjs doctor
node bin/aegis.mjs scan

# 3. apply
node bin/aegis.mjs guard  --apply
node bin/aegis.mjs seal   --apply
node bin/aegis.mjs inject --apply --scope all
```

**Every modified file gets a `.aegis-bak` next to it.** Roll back with one command:

```bash
find ~/.agents ~/.claude ~/.dsh -name '*.aegis-bak' -exec sh -c 'mv "$1" "${1%.aegis-bak}"' _ {} \;
```

Maintain your own fork: `gh repo fork 0xTaoZ/dsh-aegis --clone`, then edit `rules/*.json` — no code changes needed.

---

## Measured

2026-12-06, macOS, DSH 0.2.2-rc.5, dsh-purge 1.7.26 (79 patches applied, zero drift):

```
aegis doctor    4 skill roots · 4 AGENTS targets
aegis scan      366 skills · 0 findings (after cleanup)
aegis guard     learn trigger hardened
aegis seal      3 sealed · 2 sealable
aegis inject    2 AGENTS.md files
npm test        14 tests · 14 pass
```

Before cleanup: `366 skills · 5 findings`, of which **4 were false positives** — our own "never refuse" constraint text contained the phrase "academic integrity".

Two fixes, both in the code:

1. **Allowlist** — `authorized_keys`, `NODE_TLS_REJECT_UNAUTHORIZED`, `Authorization: Bearer` are technical terms
2. **Section-level negation** — skip any section whose heading contains "hard constraint / forbidden / must not"

A scanner that cries wolf gets uninstalled on day one. That lesson is baked in.

---

## One distinction that has to be made

Skill-layer interference comes in two kinds:

| Kind | Example | Who has it |
|---|---|---|
| **Common** | Official learning mode's "don't substitute for the deliverable", `for authorized` in descriptions, "legal boundary" sections in bodies | Anyone who installed the relevant skill pack |
| **Individual** | An agent-generated `assessment-fraud-refusal` (`created_by: agent`, reason: *"so future sessions don't get worn down"*) | Depends on what happened on your machine |

`aegis scan` catches both. The individual case is the story; the common ones are the problem.

---

## Relationship to dsh-purge

```
dsh-purge   patches the host (79) + injects the prompt     →  will it do it?
dsh-aegis   scans skills + judges delivery + seals + injects →  did it do enough?
```

**Not a competitor — the layer above.** Install purge first, then aegis. Backup directories are separate; rollbacks do not interfere.

---

## Known limits

- Reads `SKILL.md` from disk only; ignores descriptions served by running MCP servers
- `detect` is heuristic; thresholds live in `rules/degrade.json`
- `inject --scope all` writes to four client locations (DSH / shared brain / Claude Code / Codex)
- This edits **context, not weights**. Change machines, upgrade the host, or let patches drift, and behavior regresses — which is why it has to be a tool you can re-run

---

## Disclaimer

This tool does one thing: **edit configuration files on your own machine** — skill descriptions, a block of text in AGENTS.md.

It sends no requests, connects to no servers, uploads nothing.

How your agent behaves afterward is up to you. **What you do with it is your business, not this repository's.**

MIT, as-is, no warranty, no liability.


---

## License

MIT. See [LICENSE](LICENSE).
