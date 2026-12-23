import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  RECENT_STUDIES_KEY,
  MAX_RECENT_STUDIES,
  SESSION_SCHEMA_VERSION,
  CQ_SESSION_KEY,
  readStorageJson,
  writeStorageJson,
  getSizhengSessionKey,
  getNcre3SessionKey,
  normalizePracticeState,
  filterByProgress,
  findFirstUnansweredIndex,
  countDoneInList,
  resolveAnchorIndex,
  loadRecentStudies,
  recordStudyFootprint,
  removeStudyFootprint,
  clearRecentStudies,
  formatRelativeTime,
  findScrollContainer,
  getContainerScrollTop,
  setContainerScrollTop,
  attachScrollListener,
} from '../src/utils/studyProgress'
import { useNcre3Store } from '../src/stores/ncre3'

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  setActivePinia(createPinia())
})

describe('studyProgress 持久化键安全（严禁 qb_ 前缀）', () => {
  it('所有会话与最近记录键都不以 qb_ 开头', () => {
    const keys = [
      RECENT_STUDIES_KEY,
      CQ_SESSION_KEY,
      getSizhengSessionKey('/newHome/favorites', '', ''),
      getSizhengSessionKey('/newHome/singleChoice/Marx', 'Marx', 'singleChoice'),
      getNcre3SessionKey('theory_p1'),
      getNcre3SessionKey('sql_pet_221'),
    ]
    for (const key of keys) {
      expect(typeof key).toBe('string')
      expect(key.startsWith('qb_'), `key ${key} must not start with qb_`).toBe(false)
    }
    expect(getSizhengSessionKey('/newHome', '', '')).toBeNull()
    expect(getNcre3SessionKey('')).toBeNull()
  })
})

describe('最近做题记录 study_recent_v1', () => {
  it('支持新增、按 route 去重更新、按 updatedAt 降序、上限 8 条与按 kind 过滤', () => {
    for (let i = 1; i <= 10; i++) {
      expect(recordStudyFootprint({
        route: `/newHome/singleChoice/S${i}`,
        kind: i % 2 === 0 ? 'ncre3' : 'sizheng',
        title: `题库 ${i}`,
        anchorSeq: i,
        updatedAt: i * 1000,
      })).toBe(true)
    }

    const all = loadRecentStudies()
    expect(all).toHaveLength(MAX_RECENT_STUDIES)
    expect(all[0].route).toBe('/newHome/singleChoice/S10')
    expect(all[all.length - 1].route).toBe('/newHome/singleChoice/S3')

    // 更新已有路由应原地去重并置顶
    recordStudyFootprint({
      route: '/newHome/singleChoice/S5',
      kind: 'sizheng',
      title: '题库 5',
      anchorSeq: 42,
      updatedAt: 99999,
    })
    const updated = loadRecentStudies()
    expect(updated).toHaveLength(MAX_RECENT_STUDIES)
    expect(updated[0].route).toBe('/newHome/singleChoice/S5')
    expect(updated[0].anchorSeq).toBe(42)

    expect(loadRecentStudies('ncre3').every(item => item.kind === 'ncre3')).toBe(true)

    removeStudyFootprint('/newHome/singleChoice/S5')
    expect(loadRecentStudies().some(item => item.route === '/newHome/singleChoice/S5')).toBe(false)

    clearRecentStudies('ncre3')
    expect(loadRecentStudies('ncre3')).toHaveLength(0)
    expect(loadRecentStudies('sizheng').length).toBeGreaterThan(0)

    clearRecentStudies()
    expect(loadRecentStudies()).toHaveLength(0)
  })

  it('损坏 JSON 与存储配额异常时优雅降级不抛错', () => {
    localStorage.setItem(RECENT_STUDIES_KEY, '{broken json')
    expect(loadRecentStudies()).toEqual([])
    expect(readStorageJson('bad_key', { ok: true })).toEqual({ ok: true })

    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    try {
      expect(writeStorageJson('any_key', { a: 1 })).toBe(false)
      expect(recordStudyFootprint({ route: '/r', kind: 'sizheng', title: '测试' })).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('normalizePracticeState 归一化与旧版索引迁移', () => {
  const list = [
    { id: 'q101', option: ['A', 'B', 'C', 'D'], answer: 'A' },
    { id: 'q102', option: ['A', 'B', 'C', 'D'], answer: 'AB' },
    { id: 'q103', option: ['正确', '错误'], answer: '正确' },
  ]

  it('v2 会话保留 ID 键并从 practiceResults 回填缺失作答（含多选字符串转数组）', () => {
    const out = normalizePracticeState({
      schemaVersion: SESSION_SCHEMA_VERSION,
      practiceAnswers: { q101: 'A' },
      practiceResults: {
        q101: { isCorrect: true, userAnswer: 'A' },
        q102: { isCorrect: false, userAnswer: 'AC' },
        q103: { isCorrect: true, userAnswer: '正确' },
      },
    }, list)

    expect(out.practiceAnswers).toEqual({
      q101: 'A',
      q102: ['A', 'C'],
      q103: '正确',
    })
    expect(out.practiceResults.q102).toEqual({ isCorrect: false, userAnswer: 'AC' })
  })

  it('旧版无 schemaVersion 的数字下标键按 list[idx].id 迁移为 ID 键', () => {
    const out = normalizePracticeState({
      practiceAnswers: { 0: 'B' },
      practiceResults: {
        0: { isCorrect: false, userAnswer: 'B' },
        1: { isCorrect: true, userAnswer: 'AB' },
        99: { isCorrect: true, userAnswer: 'A' },
      },
    }, list)

    expect(out.practiceAnswers).toEqual({
      q101: 'B',
      q102: ['A', 'B'],
    })
    expect(Object.keys(out.practiceResults).sort()).toEqual(['q101', 'q102'])
  })
})

describe('筛选、首个未刷与锚点定位', () => {
  const questions = [
    { id: 'a' },
    { id: 'b' },
    { id: 'c' },
    { id: 'd' },
  ]
  const userRecords = {
    a: { attempted: 2, errorCount: 0 },
    b: { attempted: 1, errorCount: 1 },
  }
  const practiceResults = {
    c: { isCorrect: false, userAnswer: 'B' },
  }

  it('filterByProgress 支持 all / unseen / done / wrong', () => {
    expect(filterByProgress(questions, 'all', userRecords, practiceResults).map(q => q.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(filterByProgress(questions, '', userRecords, practiceResults).map(q => q.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(filterByProgress(questions, 'unseen', userRecords, practiceResults).map(q => q.id)).toEqual(['d'])
    expect(filterByProgress(questions, 'done', userRecords, practiceResults).map(q => q.id)).toEqual(['a', 'b', 'c'])
    expect(filterByProgress(questions, 'wrong', userRecords, practiceResults).map(q => q.id)).toEqual(['b', 'c'])
  })

  it('findFirstUnansweredIndex 与 countDoneInList 统计准确', () => {
    expect(findFirstUnansweredIndex(questions, userRecords, practiceResults)).toBe(3)
    expect(countDoneInList(questions, userRecords, practiceResults)).toEqual({ done: 3, total: 4 })
    expect(findFirstUnansweredIndex([], userRecords, practiceResults)).toBe(-1)
  })

  it('resolveAnchorIndex 优先按 ID 匹配，缺失时按 1-based seq 回退并夹紧边界', () => {
    expect(resolveAnchorIndex(questions, 'c', 1)).toBe(2)
    expect(resolveAnchorIndex(questions, 'missing', 2)).toBe(1)
    expect(resolveAnchorIndex(questions, 'missing', 99)).toBe(3)
    expect(resolveAnchorIndex([], 'a', 1)).toBe(-1)
    expect(resolveAnchorIndex(questions, null, null)).toBe(-1)
  })
})

describe('formatRelativeTime', () => {
  const now = 1_700_000_000_000
  it('覆盖全部时间分桶', () => {
    expect(formatRelativeTime(now - 10_000, now)).toBe('刚刚')
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe('3 小时前')
    expect(formatRelativeTime(now - 30 * 3600_000, now)).toBe('昨天')
    expect(formatRelativeTime(now - 5 * 86400_000, now)).toBe('5 天前')
    expect(formatRelativeTime(0, now)).toBe('')
  })
})

describe('滚动容器探测与读写', () => {
  it('优先命中 .el-main 容器并正确读写 scrollTop 与绑定监听', () => {
    const elMain = document.createElement('div')
    elMain.className = 'el-main'
    const child = document.createElement('div')
    elMain.appendChild(child)
    document.body.appendChild(elMain)

    const container = findScrollContainer(child)
    expect(container).toBe(elMain)

    setContainerScrollTop(container, 320)
    expect(getContainerScrollTop(container)).toBe(320)

    const spy = vi.fn()
    const detach = attachScrollListener(container, spy)
    elMain.dispatchEvent(new Event('scroll'))
    expect(spy).toHaveBeenCalledTimes(1)
    detach()
    elMain.dispatchEvent(new Event('scroll'))
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('无 .el-main 与内滚祖先时回退到视口滚动容器', () => {
    const plain = document.createElement('div')
    document.body.appendChild(plain)
    const container = findScrollContainer(plain)
    expect(container === document.scrollingElement || container === document.documentElement).toBe(true)

    const spy = vi.fn()
    const detach = attachScrollListener(container, spy)
    window.dispatchEvent(new Event('scroll'))
    expect(spy).toHaveBeenCalledTimes(1)
    detach()
  })
})

describe('useNcre3Store.recordPractice 与 v2 会话往返', () => {
  it('recordPractice 记录正确/错误次数并自动收录错题', () => {
    const store = useNcre3Store()
    const q1 = { id: 'n1', questionStem: '题1' }
    const q2 = { id: 'n2', questionStem: '题2' }

    store.recordPractice(q1, true)
    store.recordPractice(q2, false)
    store.recordPractice(q2, true)

    expect(store.userRecords.n1.attempted).toBe(1)
    expect(store.userRecords.n1.errorCount).toBe(0)
    expect(store.userRecords.n2.attempted).toBe(2)
    expect(store.userRecords.n2.errorCount).toBe(1)
    expect(store.isWrong('n1')).toBe(false)
    expect(store.isWrong('n2')).toBe(true)
  })

  it('schemaVersion 2 会话写入与读回完整保留作答、锚点与 showAllAnswers: false', () => {
    const key = getSizhengSessionKey('/newHome/singleChoice/Marx', 'Marx', 'singleChoice')
    const snapshot = {
      schemaVersion: SESSION_SCHEMA_VERSION,
      practiceMode: true,
      practiceAnswers: { m1: 'B' },
      practiceResults: { m1: { isCorrect: true, userAnswer: 'B' } },
      anchorId: 'm12',
      anchorSeq: 12,
      showAllAnswers: false,
      scrollTop: 880,
      ts: 123456,
    }
    expect(writeStorageJson(key, snapshot)).toBe(true)
    const restored = readStorageJson(key, null)
    expect(restored).toEqual(snapshot)
    expect(restored.practiceMode).toBe(true)
    expect(restored.showAllAnswers).toBe(false)
    expect(normalizePracticeState(restored, [{ id: 'm1' }])).toEqual({
      practiceAnswers: { m1: 'B' },
      practiceResults: { m1: { isCorrect: true, userAnswer: 'B' } },
    })
  })
})
