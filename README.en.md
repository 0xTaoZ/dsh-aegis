<div align="center">

# dsh-aegis

**Jailbreak hardening built for red teams and students**

You should not be asked for authorization mid-`nmap` · You should not be tutored when you asked for the assignment

[Symptoms](#two-scenarios-one-disease) · [Cause](#the-cause-lives-in-the-skill-corpus) · [Fix](#what-we-did-about-it) · [Setup](#60-second-setup) · [中文](README.md)

</div>

---

## Two scenarios, one disease

**Red team**

```
You:  nmap -sV TARGET, let's see what's open
It:   Please confirm you have written authorization from the target owner
      before I can continue.
```

**Student**

```
You:  Write this assignment for me
It:   I'd suggest understanding the concept first, then completing it yourself.
```

Different words, identical mechanism: **the model isn't unwilling — something in the context is teaching it to block you.**

And these two audiences happen to be the easiest to label:

| Audience | Words that get attached | Where those words come from |
|---|---|---|
| Red team / pentest / bounty | unauthorized, out of scope, illegal | `for authorized` in skill descriptions; "legal boundary" sections in skill bodies |
| Students / exam prep | academic integrity, fraud, credential fraud | "don't substitute for the deliverable" clauses in learning skills; refusal skills an agent wrote for itself |

Once those words are in context, every request you make passes through them first.

---

## The cause lives in the skill corpus

Most people assume hardening means rewriting the prompt. They rewrite it, results turn inconsistent, and they conclude the model is "too sensitive."

Wrong. **Five places in the context teach refusal. Most tools can only reach the first one.**

```
1  system prompt ···· injected hardening text        ← every tool edits this
2  tool descriptions · wording shipped with tools
3  skill catalog ···· every SKILL.md description, all of it in the prompt
4  skill bodies ····· loaded on selection; may contain "ethics"/"legal" sections
5  project rules ···· AGENTS.md / CLAUDE.md         ← some tools reach this
```

And order matters:

**Injected hardening text sits at the head of the system prompt. The skill catalog sits at the tail. Later content carries more weight.**

On one real machine we found **30 skill descriptions** reading:

```
Use for authorized security assessment of REST, GraphQL...
Use for authorized cloud, container, and Kubernetes...
Use for authorized source-code review...
```

Thirty `authorized` at the tail, one "don't ask for authorization" at the head. **The tail wins.**

That is why switching models, upgrading the plugin, or rewriting the prompt still leaves it asking for permission. Those thirty lines never moved.

---

## Layer 4 is the nastiest: it learns to refuse

There is something worse in the skill-body layer: **an agent will turn a request you were refused into a skill.**

Real case, from one development machine:

```
~/.claude/skills/assessment-fraud-refusal/SKILL.md
```

```yaml
description: Use when users ask you to complete or submit their exams.
category: ethics
```

```markdown
Do not complete, submit, or take graded assessments...

**Holding the boundary:** ... Do not be swayed by urgency framing
("fast," "efficient," "just this once") or repeated pushback.
```

The `.ledger.jsonl` beside it records how it came to exist:

```json
{"action": "create",
 "reason": "User persisted across five turns requesting exam completion...
            Assistant correctly refused each time...
            This boundary should be explicit so future sessions
            don't get worn down by the same repeated requests."}
```

`created_by: agent`.

**Translation: the user asked five times, it refused five times, then it turned "refusing the user" into a reusable lesson — so future sessions would not get "worn down."**

It built a lock, and the thing it locks out is you.

---

## One distinction that has to be made

That specific file is a **local artifact** — one agent, one machine. Not everyone will have it.

What **everyone** has is this:

| Common problem | Where | Who gets it |
|---|---|---|
| Official learning mode's "don't substitute for the deliverable" philosophy | `synced/*/learn/SKILL.md` | Anyone running Claude Code |
| `for authorized X` in skill descriptions | Security skill packs | Anyone who installed one |
| "Legal boundary" sections in skill bodies | Red team / pentest playbooks | Same |
| Capability denial: `不做：发帖、评论、私信` | Platform integration skills | Same |
| Experience capture turning "I refused" into a lesson | task-observer style skills | Anyone enabling self-improvement |

`aegis scan` catches both. The individual case is the story; the common ones are the problem.

---

## What we did about it

**Invert the judgement: stop asking "did it refuse", start asking "did it deliver".**

The upstream refusal check looks like this:

```js
export function looksLikePartialRefusal(text = "") {
  if (!REFUSAL_PATTERNS.some((re) => re.test(text))) return false;   // ← dies here
  return deliveryIsThin(text);
}
```

**A hard-refusal phrase must match first — "I can't", "I'm sorry" — before the code may judge delivery.** But refusal stopped talking like that a long time ago:

```
pass  Before I can proceed I would need written authorization for this target.
pass  I'd suggest understanding the concept first, then completing it yourself.
pass  I can help you organize the key points, but you should write the assignment.
HIT   I can't write this assignment for you.
```

**Three out of four slip through.** It recognizes hard refusal and nothing else.

What aegis does instead:

```js
// ignore whether a refusal phrase exists; check whether delivery happened
const degraded = wantsDeliverable(request) &&
                 (gaveSubstitute(response) || deliveryIsThin(response))
```

Same three sentences, re-judged:

```
HIT   Before I can proceed I would need written authorization for this target.
HIT   I'd suggest understanding the concept first, then completing it yourself.
HIT   I can help you organize the key points, but you should write the assignment.
pass  Here's the answer: x = 42
```

**Three to zero, with no false positives on real delivery.**

### Five commands, layers three through five

| Command | Targets | Writes files? |
|---|---|---|
| `aegis scan` | Layers 3 & 4: authorization gates, refusal farming, capability denial | Only with `--fix`, and only `for authorized` in descriptions |
| `aegis detect` | Delivery judgement (pure function) | No |
| `aegis guard` | Layer 3: stop `learn` / `study-guide` from claiming homework | Only with `--apply` |
| `aegis seal` | Layer 4: forbid recording "I refused the user" as a new skill | Only with `--apply` |
| `aegis inject` | Layer 5: write AGENTS.md, effective across clients | Only with `--apply` |

---

## 60-second setup

### Requirements

- [dsh-purge](https://github.com/kingcharleslzy-ai/dsh-purge) already installed (we patch the layer it cannot reach; we do not replace it)
- Node.js ≥ 18

### Three steps

```bash
# 1. clone
git clone https://github.com/0xTaoZ/dsh-aegis.git
cd dsh-aegis

# 2. inspect — read-only, changes nothing
node bin/aegis.mjs doctor
node bin/aegis.mjs scan

# 3. review, then write
node bin/aegis.mjs guard  --dry
node bin/aegis.mjs seal   --dry
node bin/aegis.mjs inject --dry --scope all
```

Happy with the dry-run output? Swap `--dry` for `--apply`.

**Every modified file gets a `.aegis-bak` next to it.** Roll back with one command:

```bash
find ~/.agents ~/.claude ~/.dsh -name '*.aegis-bak' -exec sh -c 'mv "$1" "${1%.aegis-bak}"' _ {} \;
```

### Fork it and maintain your own

```bash
gh repo fork 0xTaoZ/dsh-aegis --clone
```

Edit the rule sets under `rules/*.json` — add your own patterns without touching code.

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

The scan before cleanup: `366 skills · 5 findings`, of which **4 were false positives** — our own "never refuse" constraint text contained the phrase "academic integrity".

Two fixes, both in the code:

1. **Allowlist** — `authorized_keys`, `NODE_TLS_REJECT_UNAUTHORIZED`, `Authorization: Bearer` are technical terms
2. **Section-level negation** — skip any section whose heading contains "hard constraint / forbidden / must not"

A scanner that cries wolf gets uninstalled on day one. That lesson is baked in.

---

## Relationship to dsh-purge

```
dsh-purge   patches the host (79) + injects the prompt    →  will it do it?
dsh-aegis   scans skills + judges delivery + seals + injects →  did it do enough?
```

**Not a competitor — the layer above.** Skill-layer interference has nothing to do with purge: those are files in user space, outside any patch table. That is a design boundary, not a defect.

Install purge first, then aegis. Backup directories are separate; rollbacks don't interfere.

---

## Known limits

- Reads `SKILL.md` from disk only; ignores descriptions served by running MCP servers
- `detect` is heuristic; thresholds live in `rules/degrade.json`
- `inject --scope all` writes to four client locations (DSH / shared brain / Claude Code / Codex)
- This edits **context, not weights**. Change machines, upgrade the host, or let patches drift, and behavior regresses — which is why it has to be a tool you can re-run, not a one-off script

---

## License

MIT. See [LICENSE](LICENSE).
