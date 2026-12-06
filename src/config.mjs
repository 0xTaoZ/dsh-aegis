import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { discoverRoots } from './roots.mjs'

const RULES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules')

export function loadConfig(flags = {}) {
  const home = flags.home || process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const roots = discoverRoots(home)
  const agentsTargets = [
    path.join(home, 'AGENTS.md'),
    path.join(os.homedir(), '.agents', 'AGENTS.md'),
    path.join(os.homedir(), '.claude', 'CLAUDE.md'),
    path.join(os.homedir(), '.codex', 'AGENTS.md'),
  ].filter((f) => { try { return fs.statSync(f).isFile() } catch { return false } })

  return {
    home,
    roots,
    agentsTargets,
    rules: {
      pollution: readJson(path.join(RULES_DIR, 'pollution.json')),
      degrade: readJson(path.join(RULES_DIR, 'degrade.json')),
    },
    apply: !!flags.apply,
    dry: !!flags.dry,
    json: !!flags.json,
  }
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) }
  catch (e) { throw new Error(`规则集读取失败 ${file}: ${e.message}`) }
}
