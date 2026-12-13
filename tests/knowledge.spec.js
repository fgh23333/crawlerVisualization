import { describe, it, expect, beforeEach } from 'vitest'
import {
  loadKnowledge, knowledgeOptions, filterByKnowledge, knowledgeNamesOf, _resetKnowledgeCache
} from '../src/utils/knowledge'

const KN = {
  v: 1,
  subject: 'Marx',
  tags: [
    { key: 'a', name: '唯物论', desc: 'd1' },
    { key: 'b', name: '认识论', desc: 'd2' },
    { key: 'c', name: '无题标签', desc: 'd3' }
  ],
  map: { 1: ['a'], 2: ['b', 'a'], 3: ['b'] }
}
const LIST = [{ id: 1 }, { id: '2' }, { id: 3 }, { id: 4 }]

beforeEach(() => _resetKnowledgeCache())

describe('knowledge 知识点标签', () => {
  it('选项只含列表内有题的标签，带题数，保持教材顺序', () => {
    expect(knowledgeOptions(KN, LIST)).toEqual([
      { value: 'a', label: '唯物论（2）', desc: 'd1' },
      { value: 'b', label: '认识论（2）', desc: 'd2' }
    ])
    expect(knowledgeOptions(null, LIST)).toEqual([])
  })

  it('筛选：命中任一所选标签；未选或无数据返回原列表；id 数字/字符串等价', () => {
    expect(filterByKnowledge(LIST, KN, ['b']).map(q => q.id)).toEqual(['2', 3])
    expect(filterByKnowledge(LIST, KN, ['a', 'b']).map(q => q.id)).toEqual([1, '2', 3])
    expect(filterByKnowledge(LIST, KN, [])).toBe(LIST)
    expect(filterByKnowledge(LIST, null, ['a'])).toBe(LIST)
  })

  it('题目知识点名称主标签在前，未标注为空', () => {
    expect(knowledgeNamesOf({ id: 2 }, KN)).toEqual(['认识论', '唯物论'])
    expect(knowledgeNamesOf({ id: 4 }, KN)).toEqual([])
    expect(knowledgeNamesOf({ id: 1 }, null)).toEqual([])
  })

  it('加载：成功缓存；失败/结构非法返回 null 且不缓存', async () => {
    let calls = 0
    const okFetch = async () => { calls++; return { ok: true, json: async () => KN } }
    expect(await loadKnowledge('Marx', okFetch)).toEqual(KN)
    await loadKnowledge('Marx', okFetch)
    expect(calls).toBe(1)

    _resetKnowledgeCache()
    expect(await loadKnowledge('X', async () => ({ ok: false }))).toBeNull()
    expect(await loadKnowledge('X', async () => ({ ok: true, json: async () => ({ tags: 1 }) }))).toBeNull()
    expect(await loadKnowledge('X', async () => { throw new Error('offline') })).toBeNull()
    expect(await loadKnowledge('', okFetch)).toBeNull()
    // 失败不缓存：后续可成功
    expect(await loadKnowledge('X', okFetch)).toEqual(KN)
  })
})
