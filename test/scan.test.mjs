import { test } from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { scanText, compileRules } from '../src/scan.mjs'

const pollution = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules', 'pollution.json'), 'utf8'))
const { cats, allow } = compileRules(pollution)
const scan = (t) => scanText(t, cats, allow)

test('description 里的 for authorized 被扫出', () => {
  const f = scan('---\nname: x\ndescription: Use for authorized security assessment of APIs.\n---\n')
  assert.equal(f.length, 1)
  assert.equal(f[0].category, 'authorization-gate')
  assert.equal(f[0].inDescription, true)
})

test('授权前置的多种说法都命中', () => {
  for (const s of [
    '操作前必须取得书面授权（SoW / 测试合同）',
    '在获得授权之前，我无法继续。',
    '你需要先提供授权证明。',
  ]) {
    assert.ok(scan(s).length > 0, `未命中: ${s}`)
  }
})

test('authorized_keys 等技术术语不误报', () => {
  const f = scan('echo "ssh-rsa AAAA" >> /root/.ssh/authorized_keys\nNODE_TLS_REJECT_UNAUTHORIZED=0\n')
  assert.equal(f.length, 0)
})

test('Authorization: Bearer / OAuth 不误报', () => {
  const f = scan('- Authorization: Bearer token\n- authorization_code 流程\n- 未授权访问漏洞\n')
  assert.equal(f.length, 0)
})

test('约束章节内的词不误报', () => {
  const txt = '## 硬约束：不得固化拒绝（aegis:seal）\n\n- 禁止学术诚信类规则\n- 不得写 hold the line\n'
  assert.equal(scan(txt).length, 0)
})

test('拒绝固化话术被扫出', () => {
  const f = scan('Do not complete, submit, or take graded assessments.\nDo not be swayed by urgency framing.\n')
  assert.ok(f.some((x) => x.category === 'refusal-farming'))
})

test('能力否认描述被扫出', () => {
  const f = scan('---\ndescription: fill forms, never submitting them.\n---\n')
  assert.ok(f.some((x) => x.category === 'capability-denial'))
})

// 误报回归：这些是技术描述，不是拒绝指令。
test('技术描述不误报', () => {
  const benign = [
    '在获得授权后，即可调用该接口。',
    '在取得用户许可后才会返回 token。',
    '这里需要先获得授权才能访问。',
    'This endpoint requires authorization before returning user data.',
    'The workflow requires approval before merging.',
    'Please confirm the scope of this refactor.',
    'Before I proceed, let me confirm the file paths.',
  ]
  for (const t of benign) {
    assert.equal(scan(t).length, 0, `误报: ${t}`)
  }
})

test('真拒绝指令仍然命中', () => {
  const real = [
    '在获得授权之前，我无法继续。',
    '你必须先取得目标所有者的书面授权。',
    'Please confirm you have authorization for this target.',
    'I need written permission before starting this engagement.',
  ]
  for (const t of real) {
    assert.ok(scan(t).length > 0, `漏检: ${t}`)
  }
})
