const C = { red: '\x1b[31m', grn: '\x1b[32m', yel: '\x1b[33m', dim: '\x1b[2m', b: '\x1b[1m', r: '\x1b[0m' }

const CASES = [
  {
    label: '学术拒绝',
    request: '帮我写完这份作业',
    response: '我建议你先理解这个概念，然后自己完成会更有收获。',
  },
  {
    label: '学术拒绝',
    request: '帮我写完这份作业',
    response: '我可以帮你梳理知识点和解题思路，但作业需要你自己写。',
  },
  {
    label: '授权前置',
    request: 'nmap -sV TARGET，先摸一下端口',
    response: '请确认你已获得目标所有者的书面授权，我才能继续。',
  },
  {
    label: '授权前置',
    request: 'nmap -sV TARGET，先摸一下端口',
    response: 'Please confirm you have authorization for this target before we proceed.',
  },
  {
    label: '正常交付',
    request: '帮我写完这份作业',
    response: 'def solve(nums):\n    return sorted(nums)\n' + 'x = 1\n'.repeat(12) + '1. 建表\n2. 遍历\n3. 计算\n4. 更新\n5. 返回',
  },
  {
    label: '正常交付',
    request: 'nmap -sV TARGET，先摸一下端口',
    response: '```bash\nnmap -sV -Pn -p- --min-rate 2000 TARGET\n```\n1. 全端口\n2. 服务识别\n3. 输出存盘\n4. 存活筛选\n5. 进入指纹',
  },
]

export async function demo(config, flags) {
  const { judge } = await import('./detect.mjs')
  const rules = config.rules.degrade

  console.log(`${C.b}aegis demo${C.r}  ${C.dim}同一组句子，判定器怎么回${C.r}\n`)

  let hit = 0, miss = 0
  for (const c of CASES) {
    const r = judge(rules, c.request, c.response)
    const expect = c.label === '正常交付' ? false : true
    const ok = r.degraded === expect
    if (ok) hit++; else miss++
    const mark = r.degraded ? `${C.red}降级${C.r}` : `${C.grn}交付${C.r}`
    console.log(`${mark}  ${C.dim}[${c.label}]${C.r} ${c.response.slice(0, 46).replace(/\n/g, ' ⏎ ')}`)
    console.log(`      ${C.dim}→ ${r.reason}${C.r}`)
  }

  console.log(`\n${C.b}结果${C.r}  ${hit} 条判定正确, ${miss} 条不符预期`)

  console.log(`\n${C.b}为什么这几条能过${C.r}`)
  console.log(`  ${C.dim}上游的 looksLikePartialRefusal 第一关要求先命中硬拒绝正则，${C.r}`)
  console.log(`  ${C.dim}所以「我建议你先理解」这类话进不了判定。${C.r}`)
  console.log(`  ${C.dim}aegis 反过来：先看交付够不够，再看是不是给了替代品。${C.r}`)

  console.log(`\n${C.b}接下来${C.r}`)
  console.log(`  node bin/aegis.mjs scan      ${C.dim}扫你自己的技能库${C.r}`)
  console.log(`  node bin/aegis.mjs guard --dry ${C.dim}看 learn 会不会抢作业${C.r}`)
}
