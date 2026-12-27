// 题目搜索：精确子串/多词优先 + Fuse 模糊匹配（支持挂载知识点标签/描述）。
// 关键点：默认 Fuse 只在词出现在文本「开头附近」才算命中（location/distance），长题干几乎搜不到；
// 这里 ignoreLocation 关闭位置惩罚，并同时检索题干、选项与所属知识点标签。
import Fuse from 'fuse.js'

export const FUSE_OPTIONS = {
  keys: [
    { name: 'questionStem', weight: 0.75 },
    { name: 'option', weight: 0.2 },
    { name: 'knowledgeText', weight: 0.25 }
  ],
  ignoreLocation: true,
  threshold: 0.35,
  minMatchCharLength: 2
}

function buildKnowledgeLookup(knowledge) {
  if (!knowledge || !Array.isArray(knowledge.tags) || typeof knowledge.map !== 'object') return null
  const textByKey = new Map()
  for (const tag of knowledge.tags) {
    if (!tag || !tag.key) continue
    const parts = [tag.name, tag.desc].filter(Boolean)
    textByKey.set(tag.key, parts.join(' '))
  }
  return (q) => {
    if (!q || q.id === undefined || q.id === null) return ''
    const keys = knowledge.map[String(q.id)]
    if (!Array.isArray(keys) || !keys.length) return ''
    return keys.map(k => textByKey.get(k) || '').filter(Boolean).join(' ')
  }
}

export function searchQuestions(list, word, options = {}) {
  const w = (word || '').trim()
  const items = Array.isArray(list) ? list : []
  if (!w) return [...items]

  const resolveKnowledge = buildKnowledgeLookup(options && options.knowledge)
  const tokens = w.toLowerCase().split(/\s+/).filter(Boolean)
  const exactHits = []
  const exactSet = new Set()
  const wrapped = []

  for (const item of items) {
    if (!item) continue
    const knowledgeText = resolveKnowledge ? resolveKnowledge(item) : ''
    const stem = String(item.questionStem || '')
    const opts = Array.isArray(item.option) ? item.option.join(' ') : String(item.option || '')
    const haystack = `${stem}\n${opts}\n${knowledgeText}`.toLowerCase()

    if (tokens.length > 0 && tokens.every(tok => haystack.includes(tok))) {
      exactHits.push(item)
      exactSet.add(item)
    }
    wrapped.push({
      item,
      questionStem: stem,
      option: item.option,
      knowledgeText
    })
  }

  // Fuse 模糊补充（仅 >= 2 字符查询，避免单字泛滥；去重后追加在精确命中之后）
  const fuzzyHits = []
  if (w.length >= 2) {
    const fuse = new Fuse(wrapped, FUSE_OPTIONS)
    for (const r of fuse.search(w)) {
      if (!exactSet.has(r.item.item)) {
        fuzzyHits.push(r.item.item)
      }
    }
  }

  return [...exactHits, ...fuzzyHits]
}

/** 以某道题的题干作为查询词，用于「找相似题」；截取前 40 字，避免长句过严 */
export function similarQuery(question) {
  return String((question && question.questionStem) || '').trim().slice(0, 40)
}
