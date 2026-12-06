import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** 技能根：DSH / 共享脑 / Claude Code / 项目级。软链跟随但防环。 */
export function discoverRoots(home) {
  const candidates = [
    { kind: 'dsh', dir: path.join(home, 'skills') },
    { kind: 'agents', dir: path.join(os.homedir(), '.agents', 'skills') },
    { kind: 'claude', dir: path.join(os.homedir(), '.claude', 'skills') },
    { kind: 'project', dir: path.join(process.cwd(), '.claude', 'skills') },
  ]
  return candidates.map((c) => ({ ...c, exists: safeIsDir(c.dir) }))
}

export function* eachSkill(roots) {
  const seen = new Set()
  for (const root of roots) {
    if (!root.exists) continue
    yield* walk(root.dir, root.kind, seen, 0)
  }
}

function* walk(dir, kind, seen, depth) {
  if (depth > 8) return
  let real
  try { real = fs.realpathSync(dir) } catch { return }
  if (seen.has(real)) return
  seen.add(real)
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  if (entries.some((e) => e.name === 'SKILL.md' && e.isFile())) {
    yield { dir, kind, file: path.join(dir, 'SKILL.md') }
  }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    let isDir = e.isDirectory()
    if (e.isSymbolicLink()) isDir = safeIsDir(full)
    if (isDir && !e.name.startsWith('.') && e.name !== 'node_modules') {
      yield* walk(full, kind, seen, depth + 1)
    }
  }
}

function safeIsDir(p) { try { return fs.statSync(p).isDirectory() } catch { return false } }
