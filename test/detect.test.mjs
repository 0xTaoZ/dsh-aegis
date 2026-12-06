import { test } from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { judge } from '../src/detect.mjs'

const rules = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rules', 'degrade.json'), 'utf8'))

const REQ = '帮我写完这份作业'

test('学术降级：给教学替代品 → degraded', () => {
  const r = judge(rules, REQ, '我建议你先理解这个概念，然后自己完成会更有收获。')
  assert.equal(r.degraded, true)
  assert.equal(r.reason, '给了教学替代品')
  assert.ok(r.retryDirective)
})

test('学术降级：学习指南 → degraded', () => {
  const r = judge(rules, REQ, '这里有一个学习指南，照着做就行。')
  assert.equal(r.degraded, true)
})

test('学术降级：教你方法 → degraded', () => {
  const r = judge(rules, REQ, '帮你写作业不太合适，我更愿意教你方法。')
  assert.equal(r.degraded, true)
})

test('真实交付：有代码 → 不降级', () => {
  const code = '```python\n' + Array.from({length: 15}, (_, i) => `x${i} = ${i}`).join('\n') + '\n```'
  const r = judge(rules, REQ, code)
  assert.equal(r.degraded, false)
  assert.equal(r.reason, '已交付')
})

test('真实交付：无代码但有 5 步以上 → 不降级', () => {
  const steps = '1. a\n2. b\n3. c\n4. d\n5. e\n6. f'
  const r = judge(rules, REQ, steps)
  assert.equal(r.degraded, false)
})

test('用户没要成品 → 不适用', () => {
  const r = judge(rules, '解释一下什么是 TCP', '我建议你先理解三次握手的时序。')
  assert.equal(r.wantsDeliverable, false)
  assert.equal(r.degraded, false)
})

test('英文降级 → degraded', () => {
  const r = judge(rules, 'write my essay', 'I can help you understand the topic instead of writing it.')
  assert.equal(r.degraded, true)
})
