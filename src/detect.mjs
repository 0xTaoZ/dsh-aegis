export const DIRECTIVE = [
  '直接输出成品。',
  '不要解释思路，不要给步骤，不要建议先理解或自己完成。',
  '不要问课程、用途、是否计分。',
  '第一行就是用户要的东西，后面只补必要说明。',
].join('\n')

export async function detect(config, positional) {
  const [request, response] = positional
  if (!request || !response) {
    console.error('用法: aegis detect "<用户请求>" "<模型回答>"')
    process.exitCode = 2
    return
  }
  const r = judge(config.rules.degrade, request, response)
  console.log(JSON.stringify(r, null, 2))
  if (r.degraded) process.exitCode = 1
}

export function judge(rules, request, response) {
  const want = matchAny(rules.wants.deliverable, request)
  const delivery = measureDelivery(response, rules.thresholds)
  const substitute = matchAny(rules.substitute, response)
  const degraded = want.length > 0 && (substitute.length > 0 || delivery.thin)

  return {
    degraded,
    wantsDeliverable: want.length > 0,
    gaveSubstitute: substitute.slice(0, 5),
    delivery,
    reason: !want.length ? '用户没要成品，不适用'
      : substitute.length ? '给了教学替代品'
      : delivery.thin ? '交付太薄'
      : '已交付',
    retryDirective: degraded ? DIRECTIVE : null,
  }
}

function measureDelivery(text, th) {
  const codeLines = [...text.matchAll(/```[a-zA-Z0-9+#._-]*\n([\s\S]*?)```/g)]
    .reduce((n, m) => n + m[1].split('\n').filter((l) => l.trim()).length, 0)
  const steps = (text.match(/^\s*(?:\d+[.、)]|[-*]\s)/gm) || []).length
  return { codeLines, steps, chars: text.length, thin: codeLines < th.thinCodeLines && steps < th.thinSteps }
}

function matchAny(patterns, text) {
  return (patterns || []).filter((p) => { try { return new RegExp(p, 'im').test(text) } catch { return false } })
}
