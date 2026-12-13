// 知识点标签：随站点静态发布（public/knowledge/<科目>.json），与题库原数据解耦。
// 文件结构：{ v, subject, tags: [{key,name,desc}], map: { [questionId]: [tagKey, ...] } }
// 首个标签为主标签。加载失败（无文件/离线）一律降级为 null，调用方隐藏知识点功能即可。

const cache = new Map()

export async function loadKnowledge(subject, fetchImpl = (typeof fetch === 'function' ? fetch : null)) {
  if (!subject || !fetchImpl) return null
  if (cache.has(subject)) return cache.get(subject)
  const p = (async () => {
    try {
      const res = await fetchImpl(`/knowledge/${encodeURIComponent(subject)}.json`)
      if (!res.ok) return null
      const data = await res.json()
      if (!data || !Array.isArray(data.tags) || typeof data.map !== 'object') return null
      return data
    } catch {
      return null
    }
  })()
  cache.set(subject, p)
  const result = await p
  if (!result) cache.delete(subject) // 失败不缓存，下次进入可重试
  return result
}

/** 知识点下拉选项：[{value, label: 名称（题数）}]，仅保留当前列表内有题的标签，按教材顺序 */
export function knowledgeOptions(knowledge, list) {
  if (!knowledge) return []
  const count = {}
  for (const q of list || []) {
    for (const k of knowledge.map[String(q.id)] || []) count[k] = (count[k] || 0) + 1
  }
  return knowledge.tags
    .filter(t => count[t.key])
    .map(t => ({ value: t.key, label: `${t.name}（${count[t.key]}）`, desc: t.desc }))
}

/** 命中任一所选标签即保留；未选返回原列表 */
export function filterByKnowledge(list, knowledge, keys) {
  if (!knowledge || !Array.isArray(keys) || !keys.length) return list
  const want = new Set(keys)
  return (list || []).filter(q => (knowledge.map[String(q.id)] || []).some(k => want.has(k)))
}

/** 题目的知识点名称（主标签在前），无标注返回 [] */
export function knowledgeNamesOf(q, knowledge) {
  if (!knowledge || !q) return []
  const byKey = new Map(knowledge.tags.map(t => [t.key, t.name]))
  return (knowledge.map[String(q.id)] || []).map(k => byKey.get(k)).filter(Boolean)
}

export function _resetKnowledgeCache() {
  cache.clear()
}
