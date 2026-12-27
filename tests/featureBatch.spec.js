import { describe, it, expect, beforeEach } from 'vitest'
import { scaleScore, getStoredFullScore, setStoredFullScore } from '../src/utils/scoreScale'
import { buildCsv, buildWordHtml } from '../src/utils/exportQuestions'
import { searchQuestions, similarQuery } from '../src/utils/searchQuestions'

const store = {}
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k]
  globalThis.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) }
  }
})

describe('scoreScale 成绩折算', () => {
  it('按满分制折算并保留 1 位小数', () => {
    expect(scaleScore(45, 60, 100)).toBe(75)
    expect(scaleScore(45, 60, 30)).toBe(22.5)
    expect(scaleScore(1, 3, 100)).toBe(33.3)
    expect(scaleScore(60, 60, 50)).toBe(50)
  })
  it('非法输入返回 null，答对数超出总数时封顶', () => {
    expect(scaleScore(1, 0)).toBeNull()
    expect(scaleScore('x', 10)).toBeNull()
    expect(scaleScore(-1, 10)).toBeNull()
    expect(scaleScore(99, 10, 100)).toBe(100)
  })
  it('满分制偏好持久化，非法值回退 100', () => {
    expect(getStoredFullScore()).toBe(100)
    setStoredFullScore(30)
    expect(getStoredFullScore()).toBe(30)
    setStoredFullScore(77)
    expect(getStoredFullScore()).toBe(30)
    store.qb_full_score = 'abc'
    expect(getStoredFullScore()).toBe(100)
  })
})

const Q = [
  { id: '1', questionStem: '马克思主义，哲学"基本问题"是什么', option: ['A1', 'B1', 'C1', 'D1'], answer: 'A' },
  { id: '2', questionStem: '判断题 <b>', option: ['正确', '错误'], answer: '正确' },
  { id: '3', questionStem: '填空', option: [], answer: '答案' },
  { id: '4', questionStem: '多选', option: ['a', 'b', 'c', 'd', 'e', 'f'], answer: 'AF' }
]

describe('exportQuestions 导出', () => {
  it('CSV：带 BOM、转义逗号和引号、选项列取最大值（含 F）', () => {
    const csv = buildCsv(Q)
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('序号,题型,题干,选项A,选项B,选项C,选项D,选项E,选项F,答案')
    expect(lines[1]).toContain('"马克思主义，哲学""基本问题""是什么"')
    expect(lines[4]).toContain(',f,AF')
    expect(buildCsv(Q, { withAnswer: false }).includes('答案')).toBe(false)
  })
  it('Word：HTML 转义、选项含 F、无答案版不含答案', () => {
    const html = buildWordHtml(Q, '错题')
    expect(html).toContain('判断题 &lt;b&gt;')
    expect(html).toContain('F. f')
    expect(html).toContain('答案：AF')
    expect(buildWordHtml(Q, '错题', { withAnswer: false })).not.toContain('答案：')
  })
})

describe('searchQuestions 搜索', () => {
  const long = [
    { id: 'a', questionStem: '关于党的十九大精神，下列表述正确的是：坚持以人民为中心的发展思想不动摇', option: ['x', 'y'], answer: 'x' },
    { id: 'b', questionStem: '完全无关的题目', option: ['p', 'q'], answer: 'p' }
  ]
  it('关键词出现在长题干靠后位置也能命中', () => {
    expect(searchQuestions(long, '发展思想').map(q => q.id)).toEqual(['a'])
  })
  it('空关键词返回全部；可检索选项文本', () => {
    expect(searchQuestions(long, '  ')).toHaveLength(2)
    const withOpt = [{ id: 'c', questionStem: '某题', option: ['辩证唯物主义', '历史唯物主义'], answer: 'A' }]
    expect(searchQuestions(withOpt, '辩证唯物').length).toBe(1)
  })
  it('similarQuery 截取前 40 字', () => {
    expect(similarQuery({ questionStem: '长'.repeat(100) })).toHaveLength(40)
    expect(similarQuery(null)).toBe('')
  })
  it('挂载知识点标签后可通过章节概念搜到题干未含该词的题目，并支持空格多词', () => {
    const bank = [
      { id: 'k1', questionStem: '资本家剥削雇佣工人的秘密在于无偿占有', option: ['绝对值', '相对值'], answer: 'A' },
      { id: 'k2', questionStem: '关于历史观的表述', option: ['社会存在', '社会意识'], answer: 'A' },
    ]
    const knowledge = {
      subject: 'Marx',
      tags: [
        { key: 'surplus', name: '剩余价值与资本', desc: '剩余价值生产、工资、资本积累' },
        { key: 'history', name: '历史唯物主义', desc: '社会存在意识、人民群众' },
      ],
      map: { k1: ['surplus'], k2: ['history'] },
    }
    expect(searchQuestions(bank, '剩余价值', { knowledge }).map(q => q.id)).toEqual(['k1'])
    expect(searchQuestions(bank, '人民群众 历史', { knowledge }).map(q => q.id)).toEqual(['k2'])
    expect(searchQuestions(bank, '无偿占有 剩余价值', { knowledge }).map(q => q.id)).toEqual(['k1'])
    // 不污染原题目对象
    expect('knowledgeText' in bank[0]).toBe(false)
  })
})
