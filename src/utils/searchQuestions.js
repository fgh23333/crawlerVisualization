// 题目搜索：Fuse 模糊匹配。
// 关键点：默认 Fuse 只在词出现在文本「开头附近」才算命中（location/distance），长题干几乎搜不到；
// 这里 ignoreLocation 关闭位置惩罚，并同时检索题干与选项文本。
import Fuse from 'fuse.js'

export const FUSE_OPTIONS = {
  keys: [
    { name: 'questionStem', weight: 0.8 },
    { name: 'option', weight: 0.2 }
  ],
  ignoreLocation: true,
  threshold: 0.35,
  minMatchCharLength: 2
}

export function searchQuestions(list, word) {
  const w = (word || '').trim()
  if (!w) return Array.isArray(list) ? [...list] : []
  const fuse = new Fuse(list || [], FUSE_OPTIONS)
  return fuse.search(w).map(r => r.item)
}

/** 以某道题的题干作为查询词，用于「找相似题」；截取前 40 字，避免长句过严 */
export function similarQuery(question) {
  return String((question && question.questionStem) || '').trim().slice(0, 40)
}
