import { describe, it, expect, beforeEach } from 'vitest'
import {
  WRONG_DRILL_STORAGE_KEY,
  createDrillState,
  recordDrillResult,
  getDrillProgress,
  advanceDrillRound,
  getDrillRoundKey,
  getNormalModeWrongQuestions,
  mergeUniqueQuestions,
  saveDrillState,
  loadDrillState,
  clearDrillState
} from '../src/utils/wrongRoundDrill'

const makeQ = (id, extra = {}) => ({
  id: String(id),
  questionStem: `题目 ${id}`,
  option: ['选项A', '选项B', '选项C', '选项D'],
  answer: 'A',
  abbreviationSubject: 'Marx',
  ...extra
})

describe('wrongRoundDrill 多轮刷错题核心流程', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('持久化键绝不使用 qb_ 前缀（防热更新 clearDataCache 误删）', () => {
    expect(WRONG_DRILL_STORAGE_KEY.startsWith('qb_')).toBe(false)
  })

  it('createDrillState 按 id 去重并初始化轮次快照，不修改原数组', () => {
    const original = [makeQ('1'), makeQ('2'), makeQ('1'), makeQ('3')]
    const snapshot = [...original]
    const state = createDrillState(original)

    expect(state.active).toBe(true)
    expect(state.round).toBe(1)
    expect(state.initialTotal).toBe(3)
    expect(state.queue.map(q => q.id)).toEqual(['1', '2', '3'])
    expect(state.answers).toEqual({})
    expect(state.results).toEqual({})
    expect(original).toEqual(snapshot)
  })

  it('空题集创建时 active 为 false，getDrillRoundKey 返回空串', () => {
    const state = createDrillState([])
    expect(state.active).toBe(false)
    expect(getDrillRoundKey(state)).toBe('')
    expect(getDrillProgress(state).outcome).toBe('idle')
  })

  it('完整三轮闭环：第1轮错2题 → 第2轮仅刷这2题错1题 → 第3轮全对通关，原错题本始终未变', () => {
    const wrongBook = [makeQ('1'), makeQ('2'), makeQ('3'), makeQ('4')]

    // 第 1 轮：1对、2错、3对、4错
    let state = createDrillState(wrongBook)
    state = recordDrillResult(state, '1', true, 'A')
    state = recordDrillResult(state, '2', false, 'B')
    state = recordDrillResult(state, '3', true, 'A')
    state = recordDrillResult(state, '4', false, 'C')

    let prog = getDrillProgress(state)
    expect(prog.round).toBe(1)
    expect(prog.total).toBe(4)
    expect(prog.answered).toBe(4)
    expect(prog.correct).toBe(2)
    expect(prog.wrong).toBe(2)
    expect(prog.isRoundComplete).toBe(true)
    expect(prog.outcome).toBe('has_wrong')
    expect(prog.wrongQuestions.map(q => q.id)).toEqual(['2', '4'])

    const r1Key = getDrillRoundKey(state)
    // 进入第 2 轮：只包含第 1 轮做错的 2 和 4
    state = advanceDrillRound(state, { onlyWrong: true })
    expect(state.round).toBe(2)
    expect(state.initialTotal).toBe(4)
    expect(state.queue.map(q => q.id)).toEqual(['2', '4'])
    expect(state.results).toEqual({})
    expect(state.answers).toEqual({})
    expect(state.history).toEqual([
      { round: 1, total: 4, answered: 4, correct: 2, wrong: 2 }
    ])
    expect(getDrillRoundKey(state)).not.toBe(r1Key)

    // 第 2 轮：2对、4错
    state = recordDrillResult(state, '2', true, 'A')
    state = recordDrillResult(state, '4', false, 'D')
    prog = getDrillProgress(state)
    expect(prog.outcome).toBe('has_wrong')
    expect(prog.wrongQuestions.map(q => q.id)).toEqual(['4'])

    // 进入第 3 轮：只包含第 2 轮做错的 4
    state = advanceDrillRound(state, { onlyWrong: true })
    expect(state.round).toBe(3)
    expect(state.queue.map(q => q.id)).toEqual(['4'])
    expect(state.history).toHaveLength(2)

    // 第 3 轮：4答对，全部通关
    state = recordDrillResult(state, '4', true, 'A')
    prog = getDrillProgress(state)
    expect(prog.outcome).toBe('all_cleared')
    expect(prog.wrongQuestions).toEqual([])
    expect(advanceDrillRound(state, { onlyWrong: true })).toBeNull()

    // 关键不变量：原错题本 4 道题全部完整保留
    expect(wrongBook.map(q => q.id)).toEqual(['1', '2', '3', '4'])
  })

  it('忽略不在当前轮次队列中的作答记录，防止污染统计', () => {
    let state = createDrillState([makeQ('1'), makeQ('2')])
    state = recordDrillResult(state, '999', false, 'B')
    const prog = getDrillProgress(state)
    expect(prog.answered).toBe(0)
    expect(prog.wrong).toBe(0)
    expect(Object.keys(state.results)).toEqual([])
  })

  it('支持在未完成全部题目时提前进入下一轮（仅重刷当前已做错的题）', () => {
    let state = createDrillState([makeQ('1'), makeQ('2'), makeQ('3'), makeQ('4')])
    state = recordDrillResult(state, '1', true, 'A')
    state = recordDrillResult(state, '2', false, 'B')

    let prog = getDrillProgress(state)
    expect(prog.outcome).toBe('in_progress')
    expect(prog.remaining).toBe(2)

    const next = advanceDrillRound(state, { onlyWrong: true })
    expect(next.round).toBe(2)
    expect(next.queue.map(q => q.id)).toEqual(['2'])
  })

  it('getNormalModeWrongQuestions 只返回当前列表中作答为错的题', () => {
    const list = [makeQ('1'), makeQ('2'), makeQ('3')]
    const results = {
      '1': { isCorrect: true, userAnswer: 'A' },
      '2': { isCorrect: false, userAnswer: 'B' },
      '99': { isCorrect: false, userAnswer: 'C' }
    }
    expect(getNormalModeWrongQuestions(list, results).map(q => q.id)).toEqual(['2'])
  })

  it('mergeUniqueQuestions 合并收藏、错题、标记并按 id 去重', () => {
    const likes = [makeQ('1'), makeQ('2')]
    const wrongs = [makeQ('2'), makeQ('3')]
    const marks = [makeQ('3'), makeQ('4'), makeQ('1')]
    expect(mergeUniqueQuestions(likes, wrongs, marks).map(q => q.id)).toEqual(['1', '2', '3', '4'])
  })

  it('localStorage 存取与损坏数据容错', () => {
    let state = createDrillState([makeQ('1'), makeQ('2')])
    state = recordDrillResult(state, '1', false, 'B')
    expect(saveDrillState(state)).toBe(true)

    const loaded = loadDrillState()
    expect(loaded.round).toBe(1)
    expect(loaded.queue.map(q => q.id)).toEqual(['1', '2'])
    expect(loaded.results['1'].isCorrect).toBe(false)

    clearDrillState()
    expect(loadDrillState()).toBeNull()

    localStorage.setItem(WRONG_DRILL_STORAGE_KEY, '{broken json')
    expect(loadDrillState()).toBeNull()
  })
})
