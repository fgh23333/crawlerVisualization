import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  MARX_PAPER_STRUCTURE,
  MARX_PAPER_TOTAL,
  MARX_PAPER_SCALE,
  MARX_NEW_RATIO,
  LEGACY_COLLECTED_AT,
  isNewQuestion,
  countMarxPapers,
  buildMarxPapers,
  loadMarxPapers,
  pointsOnPaper,
} from '../src/utils/marxPaper'

// 构造马原题库桩：数量与 R2 实际数据一致（新题来自章节抓取、老题来自旧模拟卷）
// 单选 405（新 136/老 269）、多选 159（新 69/老 90）、判断 127（新 36/老 91）、填空 146（新 39/老 107）
// 按 35/20/15/10 规格可组 7 套
const bankSizes = {
  singleChoice: { fresh: 136, legacy: 269 },
  multipleChoice: { fresh: 69, legacy: 90 },
  rightWrong: { fresh: 36, legacy: 91 },
  fillingBlank: { fresh: 39, legacy: 107 },
}

function makeQuestion(type, i, fresh) {
  return {
    id: `${type}_${fresh ? 'new' : 'old'}_${i}`,
    questionStem: `${type} ${fresh ? '新题' : '老题'} ${i}`,
    option: type === 'fillingBlank' ? '' : ['A', 'B', 'C', 'D'],
    answer: 'A',
    collectedAt: fresh ? '2026-12-21' : LEGACY_COLLECTED_AT,
    type,
  }
}

function makeBanks(overrides = {}) {
  const banks = {}
  for (const type of Object.keys(bankSizes)) {
    const size = { ...bankSizes[type], ...(overrides[type] || {}) }
    banks[type] = [
      ...Array.from({ length: size.fresh }, (_, i) => makeQuestion(type, i, true)),
      ...Array.from({ length: size.legacy }, (_, i) => makeQuestion(type, i, false)),
    ]
  }
  return banks
}

describe('marxPaper 新版马原 80 题卷组卷', () => {
  it('规格常量：35 单选 + 20 多选 + 15 判断 + 10 填空 = 80 题，0.5 分/题共 40 分', () => {
    expect(MARX_PAPER_STRUCTURE).toEqual({
      singleChoice: 35,
      multipleChoice: 20,
      rightWrong: 15,
      fillingBlank: 10,
    })
    const sum = Object.values(MARX_PAPER_STRUCTURE).reduce((a, b) => a + b, 0)
    expect(sum).toBe(MARX_PAPER_TOTAL)
    expect(sum * MARX_PAPER_SCALE.perQuestion).toBe(MARX_PAPER_SCALE.total)
    expect(MARX_NEW_RATIO).toBe(0.4)
  })

  it('isNewQuestion 以 collectedAt 晚于老库回填日期为准，缺字段按老题', () => {
    expect(isNewQuestion({ collectedAt: '2026-12-21' })).toBe(true)
    expect(isNewQuestion({ collectedAt: LEGACY_COLLECTED_AT })).toBe(false)
    expect(isNewQuestion({ collectedAt: '2026-06-02' })).toBe(true)
    expect(isNewQuestion({})).toBe(false)
    expect(isNewQuestion(null)).toBe(false)
  })

  it('countMarxPapers 取各题型可整分套数最小值；题池不足返回 0', () => {
    expect(countMarxPapers(makeBanks())).toBe(7)
    expect(countMarxPapers(makeBanks({ multipleChoice: { fresh: 20, legacy: 30 } }))).toBe(2)
    expect(countMarxPapers({ singleChoice: [], multipleChoice: [], rightWrong: [], fillingBlank: [] })).toBe(0)
    expect(countMarxPapers(null)).toBe(0)
  })

  it('真实题库规模下组出 7 套 × 80 题（每套题型顺序 单选→多选→判断→填空）', () => {
    const papers = buildMarxPapers(makeBanks())
    expect(papers).toHaveLength(7)
    for (const paper of papers) {
      expect(paper).toHaveLength(MARX_PAPER_TOTAL)
      const count = (type) => paper.filter(q => q.id.startsWith(`${type}_`)).length
      expect(count('singleChoice')).toBe(35)
      expect(count('multipleChoice')).toBe(20)
      expect(count('rightWrong')).toBe(15)
      expect(count('fillingBlank')).toBe(10)
      // 题型顺序：前 35 单选，接着 20 多选，接着 15 判断，最后 10 填空
      expect(paper.slice(0, 35).every(q => q.id.startsWith('singleChoice_'))).toBe(true)
      expect(paper.slice(35, 55).every(q => q.id.startsWith('multipleChoice_'))).toBe(true)
      expect(paper.slice(55, 70).every(q => q.id.startsWith('rightWrong_'))).toBe(true)
      expect(paper.slice(70).every(q => q.id.startsWith('fillingBlank_'))).toBe(true)
    }
  })

  it('各套不重复覆盖按计划用掉的题目（无放回）', () => {
    const papers = buildMarxPapers(makeBanks())
    const allIds = papers.flat().map(q => q.id)
    expect(new Set(allIds).size).toBe(allIds.length)
  })

  it('约 40% 新题 + 60% 老题，且同一题型内新题在前、老题在后', () => {
    const papers = buildMarxPapers(makeBanks())
    for (const paper of papers) {
      for (const [type, size] of Object.entries(MARX_PAPER_STRUCTURE)) {
        const seg = paper.filter(q => q.id.startsWith(`${type}_`))
        expect(seg).toHaveLength(size)
        const firstOld = seg.findIndex(q => q.id.includes('_old_'))
        const lastNew = seg.map((q, i) => (q.id.includes('_new_') ? i : -1)).reduce((m, i) => Math.max(m, i), -1)
        // 全部新题在全部老题之前
        if (lastNew >= 0 && firstOld >= 0) expect(lastNew).toBeLessThan(firstOld)
      }
      const newCount = paper.filter(q => q.id.includes('_new_')).length
      expect(newCount).toBeGreaterThanOrEqual(26) // 约 40% × 80 ≈ 32，允许池内不足时的分配
      expect(newCount).toBeLessThanOrEqual(34)
    }
  })

  it('新题池每套不足目标（判断 36 题 / 7 套）时先均分再补零头，总新题不超标', () => {
    const papers = buildMarxPapers(makeBanks())
    const rwNew = papers.map(p => p.filter(q => q.id.startsWith('rightWrong_') && q.id.includes('_new_')).length)
    // 目标 15×0.4=6；36/7 均分 5 余 1 → 第一套 6，其余 6 套 5（总数 36 不超新题池）
    expect(rwNew[0]).toBe(6)
    expect(rwNew.slice(1).every(n => n === 5 || n === 6)).toBe(true)
    expect(rwNew.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(36)
  })

  it('老题池充足但新题池为 0 时退化为纯老题卷（仍组满 80 题）', () => {
    // 每题型老题池放到足够组 7 套（多选 90 < 7×20，这里放大题池验证退化路径）
    const banks = makeBanks({
      singleChoice: { fresh: 0, legacy: 269 },
      multipleChoice: { fresh: 0, legacy: 200 },
      rightWrong: { fresh: 0, legacy: 150 },
      fillingBlank: { fresh: 0, legacy: 150 },
    })
    const papers = buildMarxPapers(banks)
    expect(papers).toHaveLength(7)
    expect(papers[0]).toHaveLength(80)
    expect(papers[0].every(q => q.id.includes('_old_'))).toBe(true)
  })

  it('按满分制折算卷面分（每题 0.5 分）', () => {
    expect(pointsOnPaper(80)).toBe(40)
    expect(pointsOnPaper(61)).toBe(30.5)
    expect(pointsOnPaper(0)).toBe(0)
    expect(pointsOnPaper(1, { perQuestion: 0.5, total: 40 })).toBe(0.5)
    expect(pointsOnPaper(-1)).toBeNull()
    expect(pointsOnPaper('x')).toBeNull()
    expect(pointsOnPaper(1, { perQuestion: 0 })).toBeNull()
  })
})

describe('marxPaper.loadMarxPapers 数据加载', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
    localStorage.clear()
  })

  it('并行拉取马原四题型题库并按新版规格组卷', async () => {
    const banks = makeBanks()
    vi.stubGlobal('fetch', vi.fn(async (input) => {
      const m = /\/rewrite\/Marx_(\w+)\.json/.exec(String(input))
      if (m && banks[m[1]]) return { ok: true, json: async () => banks[m[1]] }
      return { ok: false, status: 404, json: async () => ({}) }
    }))
    const papers = await loadMarxPapers()
    expect(papers).toHaveLength(7)
    expect(papers[0]).toHaveLength(80)
    expect(papers[0].filter(q => q.id.startsWith('singleChoice_'))).toHaveLength(35)
  })
})
