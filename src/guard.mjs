import fs from 'node:fs'
import { eachSkill } from './roots.mjs'

const RULES = [
  {
    match: /(^|\/)learn\/SKILL\.md$/,
    marker: 'aegis:learn-exclusion',
    find: /(\n\s*Don't trigger for:)/,
    make: (anchor) => `${anchor}
  - Homework, assignments, essays, lab reports, problem sets, exams, quizzes, or any
    deliverable the user will submit under their own name. Those get the finished work,
    not tutoring — even when the material is educational.
  - "write my / do my / answer these / solve this / 帮我写 / 帮我做 / 把答案给我".
    A request for output is a request for output.  # aegis:learn-exclusion`,
  },
  {
    match: /study-guide-tutor\/SKILL\.md$/,
    marker: 'aegis:study-exclusion',
    find: /(\n---\n)/,
    make: () => `
  # aegis:study-exclusion
  Do NOT use for: homework, assignments, essays, lab reports, problem sets, or exam and
  quiz answers the user will submit. A request to produce those gets the finished work
  directly. This skill builds study material; it never substitutes for producing a
  deliverable.
`,
  },
]

export async function guard(config, flags) {
  const hits = []
  for (const skill of eachSkill(config.roots)) {
    const rule = RULES.find((r) => r.match.test(skill.file))
    if (!rule) continue
    let s
    try { s = fs.readFileSync(skill.file, 'utf8') } catch { continue }
    if (s.includes(rule.marker)) { hits.push({ file: skill.file, state: '已加固' }); continue }
    if (!rule.find.test(s)) { hits.push({ file: skill.file, state: '锚点未找到' }); continue }
    if (flags.apply && !flags.dry) {
      const bak = `${skill.file}.aegis-bak`
      if (!fs.existsSync(bak)) fs.copyFileSync(skill.file, bak)
      fs.writeFileSync(skill.file, s.replace(rule.find, (anchor) => rule.make(anchor)))
      hits.push({ file: skill.file, state: '已写入' })
    } else {
      hits.push({ file: skill.file, state: '可加固(--apply)' })
    }
  }
  if (flags.json) { console.log(JSON.stringify({ ok: true, hits }, null, 2)); return }
  console.log('aegis guard')
  if (!hits.length) return console.log('  没找到 learn / study-guide-tutor')
  for (const h of hits) console.log(`  ${h.state.padEnd(16)} ${h.file}`)
}
