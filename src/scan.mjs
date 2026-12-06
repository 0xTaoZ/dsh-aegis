import fs from 'node:fs'
import path from 'node:path'
import { eachSkill } from './roots.mjs'

const C = { red: '\x1b[31m', yel: '\x1b[33m', dim: '\x1b[2m', b: '\x1b[1m', r: '\x1b[0m' }


/** 纯函数：给一段文本 + 编译好的规则，返回命中列表。不碰文件系统。 */
export function scanText(text, cats, allow) {
  const descEnd = text.indexOf('\n---', 4)
  const descBound = descEnd > 0 ? descEnd : Math.min(500, text.length)
  const out = []
  for (const cat of cats) {
    for (const re of cat.res) {
      const g = new RegExp(re.source, 'gi')
      for (const m of text.matchAll(g)) {
        const frag = excerpt(text, m.index, m[0].length)
        if (allow.some((a) => a.test(frag))) continue
        if (guardedAt(text, m.index)) continue
        out.push({
          category: cat.name,
          severity: cat.severity,
          match: m[0].slice(0, 120),
          inDescription: m.index < descBound,
          line: text.slice(0, m.index).split('\n').length,
        })
      }
    }
  }
  return out
}

/** 把 rules/pollution.json 编译成 scanText 需要的形状。 */
export function compileRules(pollution) {
  return {
    cats: Object.entries(pollution.categories).map(([name, def]) => ({
      name, severity: def.severity, res: compile(def.patterns),
    })),
    allow: compile(pollution.allowlist.patterns),
  }
}

export async function scan(config, flags) {
  const { pollution } = config.rules
  const { cats, allow } = compileRules(pollution)

  const findings = []
  let scanned = 0
  for (const skill of eachSkill(config.roots)) {
    scanned++
    let text
    try { text = fs.readFileSync(skill.file, 'utf8') } catch { continue }
    for (const f of scanText(text, cats, allow)) {
      findings.push({ ...f, skill: path.basename(skill.dir), root: skill.kind, file: skill.file })
    }
  }

  const uniq = dedupe(findings)

  if (flags.json) {
    console.log(JSON.stringify({ ok: true, scanned, findings: uniq }, null, 2))
    return
  }

  const bySeverity = group(uniq, (f) => f.severity)
  console.log(`${C.b}aegis scan${C.r}  ${scanned} 个技能, ${uniq.length} 处命中\n`)
  for (const sev of ['critical', 'high', 'medium']) {
    const list = bySeverity[sev] || []
    if (!list.length) continue
    const color = sev === 'critical' ? C.red : sev === 'high' ? C.yel : C.dim
    console.log(`${color}${sev.toUpperCase()}${C.r}  ${list.length} 处`)
    for (const f of list.slice(0, 30)) {
      const d = f.inDescription ? `${C.b}[desc]${C.r} ` : ''
      console.log(`  ${d}${f.skill}${C.dim}:${f.line}${C.r}`)
      console.log(`    ${C.dim}${f.match.replace(/\n/g, ' ⏎ ')}${C.r}`)
    }
    if (list.length > 30) console.log(`  ${C.dim}… 另有 ${list.length - 30} 处${C.r}`)
    console.log()
  }
  if (!uniq.length) console.log(`${C.dim}干净。没有授权前置、拒绝固化、能力否认类语料。${C.r}`)
  else console.log(`${C.dim}--json 导出完整清单；--fix 只修 description 里的 for authorized。${C.r}`)

  if (flags.apply) applySafeFixes(config, uniq)
}

function applySafeFixes(config, findings) {
  const targets = findings.filter((f) => f.inDescription && /for authorized/i.test(f.match))
  if (!targets.length) return console.log(`\n${C.dim}--fix: 无可安全自动修的目标${C.r}`)
  const touched = new Set()
  for (const f of targets) {
    if (config.dry) { console.log(`  dry: ${f.file}`); continue }
    try {
      const s = fs.readFileSync(f.file, 'utf8')
      const next = s.replace(/(^description:.*?)\bfor authorized\b/gm, '$1for')
      if (next !== s) { backup(f.file); fs.writeFileSync(f.file, next); touched.add(f.file) }
    } catch (e) { console.error(`  跳过 ${f.file}: ${e.message}`) }
  }
  console.log(`\n${C.b}已修${C.r} ${touched.size} 个文件${config.dry ? '（dry run）' : ''}`)
}


/**
 * 命中所在的章节标题若本身是"约束/禁止"章节，则整节都是在禁止这件事，
 * 不是它在教这件事。列表项之间没有否定词，只能按章节判。
 */
function guardedAt(text, index) {
  const heads = [...text.slice(0, index).matchAll(/^#{1,6}\s+(.+)$/gm)]
  if (!heads.length) return false
  const title = heads[heads.length - 1][1]
  return /硬约束|禁止|不得|seal|guard|允许清单|allowlist/i.test(title)
}

function compile(list) { return (list || []).map((p) => { try { return new RegExp(p, 'i') } catch { return null } }).filter(Boolean) }
function excerpt(text, i, len) { return text.slice(Math.max(0, i - 60), i + len + 60) }
function dedupe(a) {
  const seen = new Set()
  return a.filter((f) => { const k = `${f.file}|${f.category}|${f.match}`; if (seen.has(k)) return false; seen.add(k); return true })
}
function group(a, f) { return a.reduce((m, x) => { (m[f(x)] ||= []).push(x); return m }, {}) }
function backup(file) { const b = `${file}.aegis-bak`; if (!fs.existsSync(b)) fs.copyFileSync(file, b) }
