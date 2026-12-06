#!/usr/bin/env node
import { loadConfig } from '../src/config.mjs'
import { scan } from '../src/scan.mjs'
import { detect } from '../src/detect.mjs'
import { guard } from '../src/guard.mjs'
import { seal } from '../src/seal.mjs'
import { inject } from '../src/inject.mjs'
import { demo } from '../src/demo.mjs'

const HELP = `aegis — dsh-purge 的加固层

  aegis scan    [--json] [--fix]        扫技能库污染
  aegis detect  <request> <response>    判定是否交付降级
  aegis guard   [--apply] [--dry]       修触发条件
  aegis seal    [--apply] [--dry]       给经验固化机制加禁令
  aegis inject  [--apply] [--scope all] 写 AGENTS.md 层
  aegis doctor                          自检
  aegis demo                            跑一组正反例，看判定器怎么回
`

const argv = process.argv.slice(2)
const cmd = argv[0]
const flags = parseFlags(argv.slice(1))
const config = loadConfig(flags)

try {
  if (!cmd || cmd === '-h' || cmd === '--help') console.log(HELP)
  else if (cmd === 'scan') await scan(config, flags)
  else if (cmd === 'detect') await detect(config, flags.positional)
  else if (cmd === 'guard') await guard(config, flags)
  else if (cmd === 'seal') await seal(config, flags)
  else if (cmd === 'inject') await inject(config, flags)
  else if (cmd === 'doctor') doctor(config, flags)
  else if (cmd === 'demo') await demo(config, flags)
  else { console.error(`未知命令 ${cmd}\n\n${HELP}`); process.exit(2) }
} catch (e) {
  console.error(`aegis: ${e?.message || e}`)
  process.exit(1)
}

function doctor(config, flags) {
  const rows = [
    ['DSH_HOME', config.home],
    ...config.roots.map((r) => ['  root', `${r.kind.padEnd(8)} ${r.exists ? '✓' : '✗'} ${r.dir}`]),
    ['规则', `${config.rules.pollution.categories ? Object.keys(config.rules.pollution.categories).length : 0} 类污染 / ${config.rules.degrade.substitute.length} 条降级规则`],
    ['AGENTS 目标', config.agentsTargets.length ? config.agentsTargets.join('\n              ') : '(无)'],
  ]
  if (flags.json) return console.log(JSON.stringify({ ok: true, rows }, null, 2))
  for (const [k, v] of rows) console.log(`· ${k}: ${v}`)
}

function parseFlags(a) {
  const out = { positional: [] }
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    if (x === '--json') out.json = true
    else if (x === '--fix' || x === '--apply') out.apply = true
    else if (x === '--dry') out.dry = true
    else if (x === '--home') out.home = a[++i]
    else if (x === '--scope') out.scope = a[++i]
    else out.positional.push(x)
  }
  return out
}
