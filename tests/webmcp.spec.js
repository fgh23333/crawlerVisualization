import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getModelContext,
  createWebMcpTools,
  initWebMcp,
  unregisterWebMcp,
  getWebMcpStatus,
  runWebMcpSelfTest,
} from '../src/utils/webmcp'

function parseMcpText(res) {
  expect(Array.isArray(res.content)).toBe(true)
  expect(res.content[0]?.type).toBe('text')
  return JSON.parse(res.content[0].text)
}

function makeFakeStore(seed = {}) {
  const store = {
    questionBank: [...(seed.questionBank || [])],
    wrongQuestions: [...(seed.wrongQuestions || [])],
    likeList: [...(seed.likeList || [])],
    markList: [...(seed.markList || [])],
    userRecords: { ...(seed.userRecords || {}) },
    examHistory: [...(seed.examHistory || [])],
    addLikeQuestion(q) {
      if (!store.likeList.some((x) => x.id === q.id)) store.likeList.push(q)
    },
    removeLikeQuestion(id) {
      store.likeList = store.likeList.filter((x) => x.id !== id)
    },
    toggleFavorite(q) {
      if (store.likeList.some((x) => x.id === q.id)) {
        store.removeLikeQuestion(q.id)
        return false
      }
      store.addLikeQuestion(q)
      return true
    },
    addMarkQuestion(q) {
      if (!store.markList.some((x) => x.id === q.id)) store.markList.push(q)
    },
    removeMarkQuestion(id) {
      store.markList = store.markList.filter((x) => x.id !== id)
    },
    toggleMark(q) {
      if (store.markList.some((x) => x.id === q.id)) {
        store.removeMarkQuestion(q.id)
        return false
      }
      store.addMarkQuestion(q)
      return true
    },
  }
  return store
}

function makeFakeRouter(initialPath = '/newHome/stats') {
  const router = {
    currentRoute: { value: { path: initialPath, fullPath: initialPath } },
    push: vi.fn(async (to) => {
      const p = typeof to === 'string' ? to : to.path
      router.currentRoute.value = { path: p, fullPath: p }
    }),
  }
  return router
}

function toolMapFrom(deps = {}) {
  const list = createWebMcpTools(deps)
  return new Map(list.map((t) => [t.name, t]))
}

beforeEach(() => {
  unregisterWebMcp()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.body.style.zoom = ''
})

afterEach(() => {
  unregisterWebMcp()
})

describe('WebMCP 环境探测与注册生命周期', () => {
  it('getModelContext 优先 document.modelContext，回退 navigator.modelContext，无则 null', () => {
    const docCtx = { registerTool: vi.fn() }
    const navCtx = { registerTool: vi.fn() }

    expect(getModelContext({ document: { modelContext: docCtx }, navigator: { modelContext: navCtx } })).toEqual({
      ctx: docCtx,
      surface: 'document',
    })
    expect(getModelContext({ document: {}, navigator: { modelContext: navCtx } })).toEqual({
      ctx: navCtx,
      surface: 'navigator',
    })
    expect(getModelContext({ document: {}, navigator: {} })).toEqual({
      ctx: null,
      surface: null,
    })
  })

  it('浏览器不支持 WebMCP 时静默跳过不抛错，状态报告未接入', () => {
    const env = { document: {}, navigator: {} }
    const handle = initWebMcp({ store: makeFakeStore(), router: makeFakeRouter() }, env)
    expect(handle.supported).toBe(false)
    expect(handle.surface).toBeNull()
    expect(handle.registeredTools).toEqual([])
    expect(() => handle.unregister()).not.toThrow()

    const status = getWebMcpStatus(env)
    expect(status.supported).toBe(false)
    expect(status.registeredCount).toBe(0)
    expect(status.availableTools.length).toBe(7)
  })

  it('document.modelContext 上注册全部 7 个工具，校验 schema/signal，且重载/卸载会 abort 信号', () => {
    const registered = []
    const ctx = {
      registerTool: vi.fn((tool, opts) => {
        registered.push({ tool, opts })
      }),
    }
    const env = { document: { modelContext: ctx }, navigator: {} }

    const h1 = initWebMcp({ store: makeFakeStore(), router: makeFakeRouter() }, env)
    expect(h1.supported).toBe(true)
    expect(h1.surface).toBe('document')
    expect(h1.registeredTools).toHaveLength(7)
    expect(ctx.registerTool).toHaveBeenCalledTimes(7)

    for (const { tool, opts } of registered) {
      expect(typeof tool.name).toBe('string')
      expect(typeof tool.description).toBe('string')
      expect(tool.inputSchema?.type).toBe('object')
      expect(typeof tool.execute).toBe('function')
      expect(typeof tool.annotations?.readOnlyHint).toBe('boolean')
      expect(opts?.signal).toBeInstanceOf(AbortSignal)
      expect(opts.signal.aborted).toBe(false)
    }

    const firstSignals = registered.map((r) => r.opts.signal)
    const status = getWebMcpStatus(env)
    expect(status.supported).toBe(true)
    expect(status.surface).toBe('document')
    expect(status.registeredCount).toBe(7)

    // 重复初始化应先中止旧 signal 再注册新批次
    initWebMcp({ store: makeFakeStore(), router: makeFakeRouter() }, env)
    expect(firstSignals.every((s) => s.aborted)).toBe(true)
    expect(ctx.registerTool).toHaveBeenCalledTimes(14)

    unregisterWebMcp()
    expect(getWebMcpStatus(env).registeredCount).toBe(0)
  })

  it('navigator.modelContext（旧草案）注册并在卸载时调用 unregisterTool', () => {
    const ctx = {
      registerTool: vi.fn(),
      unregisterTool: vi.fn(),
    }
    const env = { document: {}, navigator: { modelContext: ctx } }

    const h = initWebMcp({ store: makeFakeStore(), router: makeFakeRouter() }, env)
    expect(h.supported).toBe(true)
    expect(h.surface).toBe('navigator')
    expect(ctx.registerTool).toHaveBeenCalledTimes(7)

    h.unregister()
    expect(ctx.unregisterTool).toHaveBeenCalledTimes(7)
    expect(ctx.unregisterTool).toHaveBeenCalledWith('list_subjects')
  })
})

describe('WebMCP 7 个业务工具 execute 行为', () => {
  const sampleBank = [
    {
      id: 'q1',
      questionStem: '马克思主义哲学认为物质与意识的关系是',
      option: ['物质决定意识', '意识决定物质', '两者平行', '互不相关'],
      answer: 'A',
      abbreviationSubject: 'Marx',
      isHighFreq: true,
    },
    {
      id: 'q2',
      questionStem: '实践是检验真理的唯一标准',
      option: ['正确', '错误'],
      answer: '正确',
      abbreviationSubject: 'Marx',
    },
    {
      id: 'q3',
      questionStem: '中国特色社会主义最本质的特征是中国共产党领导',
      option: ['正确', '错误'],
      answer: '正确',
      abbreviationSubject: 'XiIntro',
    },
  ]

  it('list_subjects 返回 9 科编码、中文名、试卷数、扩展题库与当前路由', async () => {
    const tools = toolMapFrom({ store: makeFakeStore(), router: makeFakeRouter('/newHome/favorites') })
    const res = await tools.get('list_subjects').execute({})
    expect(res.isError).toBeUndefined()
    const data = parseMcpText(res)
    expect(data.subjects).toHaveLength(9)
    expect(data.subjects.find((s) => s.code === 'Marx')).toEqual({
      code: 'Marx',
      label: '马原',
      examPaperCount: 8,
    })
    expect(data.extraTracks.map((t) => t.code)).toEqual(['ncre3', 'computerQuestion'])
    expect(data.currentRoute).toBe('/newHome/favorites')
  })

  it('search_questions 支持精确子串与模糊检索、limit 与隐藏答案，校验异常参数', async () => {
    const loadBank = vi.fn(async () => sampleBank)
    const tools = toolMapFrom({ store: makeFakeStore(), router: makeFakeRouter(), loadBank })

    const res = await tools.get('search_questions').execute({
      subject: 'Marx',
      query: '物质决定意识',
      limit: 1,
      includeAnswer: false,
    })
    expect(loadBank).toHaveBeenCalledWith('Marx', 'subject')
    const data = parseMcpText(res)
    expect(data.matchedCount).toBe(1)
    expect(data.items[0].id).toBe('q1')
    expect(data.items[0].type).toBe('单选')
    expect(data.items[0].answer).toBeUndefined()

    // 多关键词与模糊匹配：空格分词及错字仍可召回
    const multiKw = parseMcpText(
      await tools.get('search_questions').execute({ subject: 'Marx', query: '实践 唯一标准' })
    )
    expect(multiKw.matchedCount).toBeGreaterThanOrEqual(1)
    expect(multiKw.items.some((it) => it.id === 'q2' && it.answer === '正确')).toBe(true)

    const fuzzy = parseMcpText(
      await tools.get('search_questions').execute({ subject: 'Marx', query: '检验直理唯一' })
    )
    expect(fuzzy.items.some((it) => it.id === 'q2')).toBe(true)

    const badSub = await tools.get('search_questions').execute({ subject: 'Unknown', query: '真理' })
    expect(badSub.isError).toBe(true)
    const emptyQ = await tools.get('search_questions').execute({ subject: 'Marx', query: '   ' })
    expect(emptyQ.isError).toBe(true)
  })

  it('get_study_stats 正确汇总 KPI、分科/分题型、薄弱题与最近模拟考，支持按科过滤', async () => {
    const store = makeFakeStore({
      wrongQuestions: [sampleBank[0], sampleBank[2]],
      likeList: [sampleBank[1]],
      userRecords: {
        q1: { questionId: 'q1', attempted: 4, errorCount: 3, mastery: 0.25, subject: 'Marx', dueAt: 1 },
        q2: { questionId: 'q2', attempted: 3, errorCount: 0, mastery: 0.9, subject: 'Marx', dueAt: null },
        q3: { questionId: 'q3', attempted: 5, errorCount: 4, mastery: 0.2, subject: 'XiIntro', dueAt: 1 },
      },
      examHistory: [
        { kind: 'sizheng', lesson: 'Marx', paperId: '1', score: 85, total: 100, ts: 1000 },
        { kind: 'sizheng', lesson: 'XiIntro', paperId: '2', score: 90, total: 100, ts: 2000 },
      ],
    })
    const tools = toolMapFrom({ store, router: makeFakeRouter() })

    const allData = parseMcpText(await tools.get('get_study_stats').execute({}))
    expect(allData.kpis.totalAttempts).toBe(12)
    expect(allData.kpis.totalErrors).toBe(7)
    expect(allData.kpis.examCount).toBe(2)
    expect(allData.counts).toEqual({ wrong: 2, favorites: 1, marked: 0 })
    expect(allData.weakQuestions[0].id).toBe('q3')

    const marxOnly = parseMcpText(await tools.get('get_study_stats').execute({ subject: 'Marx' }))
    expect(marxOnly.bySubject.rows.map((r) => r.subject)).toEqual(['Marx'])
    expect(marxOnly.weakQuestions.every((w) => w.subject === 'Marx')).toBe(true)
    expect(marxOnly.recentExams).toHaveLength(1)
    expect(marxOnly.recentExams[0].lesson).toBe('Marx')
  })

  it('list_wrong_questions 支持错题/收藏/标记桶、排序与科目过滤', async () => {
    const future = Date.now() + 3600_000
    const store = makeFakeStore({
      wrongQuestions: [sampleBank[0], sampleBank[2]],
      likeList: [sampleBank[1]],
      markList: [sampleBank[0]],
      userRecords: {
        q1: { questionId: 'q1', attempted: 5, errorCount: 2, mastery: 0.4, dueAt: future },
        q3: { questionId: 'q3', attempted: 5, errorCount: 4, mastery: 0.2, dueAt: Date.now() - 1000 },
      },
    })
    const tools = toolMapFrom({ store, router: makeFakeRouter() })

    const byCount = parseMcpText(await tools.get('list_wrong_questions').execute({ sort: 'count' }))
    expect(byCount.items.map((i) => i.id)).toEqual(['q3', 'q1'])

    const filteredFav = parseMcpText(
      await tools.get('list_wrong_questions').execute({ bucket: 'favorites', includeAnswer: false })
    )
    expect(filteredFav.items).toHaveLength(1)
    expect(filteredFav.items[0].id).toBe('q2')
    expect(filteredFav.items[0].answer).toBeUndefined()
  })

  it('navigate_to_view 校验视图与参数后调用 router.push，非法试卷号返回 isError', async () => {
    const router = makeFakeRouter()
    const tools = toolMapFrom({ store: makeFakeStore(), router })

    const r1 = parseMcpText(await tools.get('navigate_to_view').execute({ view: 'stats' }))
    expect(r1).toEqual({ navigated: true, view: 'stats', path: '/newHome/stats' })

    const r2 = parseMcpText(
      await tools.get('navigate_to_view').execute({ view: 'questionList', subject: 'Marx', questionType: 'singleChoice' })
    )
    expect(r2.path).toBe('/newHome/singleChoice/Marx')

    const r3 = parseMcpText(
      await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'Marx', paperId: '3' })
    )
    expect(r3.path).toBe('/newHome/exam/Marx/3')

    const rAll = parseMcpText(
      await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'all' })
    )
    expect(rAll.path).toBe('/newHome/exam/all/random')

    const rCustom = parseMcpText(
      await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'all', subjects: ['Marx', 'CMH'] })
    )
    expect(rCustom.path).toBe('/newHome/exam/all/random?subjects=Marx,CMH')

    expect((await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'all', paperId: '1' })).isError).toBe(true)
    expect((await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'all', subjects: ['Unknown'] })).isError).toBe(true)
    expect((await tools.get('navigate_to_view').execute({ view: 'exam', subject: 'Marx', paperId: '99' })).isError).toBe(true)
    expect((await tools.get('navigate_to_view').execute({ view: 'questionList' })).isError).toBe(true)
  })

  it('toggle_question_bookmark 支持内存命中、loadBank 兜底与添加/移除/切换', async () => {
    const store = makeFakeStore({ questionBank: [sampleBank[0]] })
    const loadBank = vi.fn(async () => sampleBank)
    const tools = toolMapFrom({ store, router: makeFakeRouter(), loadBank })

    const toggledOn = parseMcpText(
      await tools.get('toggle_question_bookmark').execute({ questionId: 'q1', list: 'favorite' })
    )
    expect(toggledOn).toEqual({ questionId: 'q1', list: 'favorite', active: true, totalInList: 1 })

    // 内存不存在 q2，传入 subject 后回退 loadBank 查找并写入 markList
    const marked = parseMcpText(
      await tools.get('toggle_question_bookmark').execute({
        questionId: 'q2',
        list: 'mark',
        action: 'add',
        subject: 'Marx',
      })
    )
    expect(loadBank).toHaveBeenCalledWith('Marx', 'subject')
    expect(marked).toEqual({ questionId: 'q2', list: 'mark', active: true, totalInList: 1 })

    const missing = await tools.get('toggle_question_bookmark').execute({ questionId: 'nope', subject: 'Marx' })
    expect(missing.isError).toBe(true)
  })

  it('set_ui_preferences 更新主题与字号并拦截非法档位', async () => {
    const tools = toolMapFrom({ store: makeFakeStore(), router: makeFakeRouter() })
    const ok = parseMcpText(await tools.get('set_ui_preferences').execute({ theme: 'dark', zoom: 1.15 }))
    expect(ok).toEqual({ theme: 'dark', zoom: 1.15 })
    expect(localStorage.getItem('qb_theme')).toBe('dark')
    expect(localStorage.getItem('qb_zoom')).toBe('1.15')

    expect((await tools.get('set_ui_preferences').execute({})).isError).toBe(true)
    expect((await tools.get('set_ui_preferences').execute({ zoom: 2.5 })).isError).toBe(true)
    expect((await tools.get('set_ui_preferences').execute({ theme: 'sepia' })).isError).toBe(true)
  })
})

describe('runWebMcpSelfTest 自测辅助函数', () => {
  it('无原生 modelContext 时走 local 模式直接执行本地工具', async () => {
    const env = { document: {}, navigator: {} }
    initWebMcp({ store: makeFakeStore({ likeList: [{ id: '1' }] }), router: makeFakeRouter() }, env)

    const res = await runWebMcpSelfTest('get_study_stats', {}, env)
    expect(res.ok).toBe(true)
    expect(res.mode).toBe('local')
    expect(res.data.counts.favorites).toBe(1)
  })

  it('存在原生 executeTool 时走 native 模式代理执行', async () => {
    const executeTool = vi.fn(async (tool, input) => tool.execute(input))
    const env = {
      document: { modelContext: { registerTool: vi.fn(), executeTool } },
      navigator: {},
    }
    initWebMcp({ store: makeFakeStore(), router: makeFakeRouter('/newHome/about') }, env)

    const res = await runWebMcpSelfTest('list_subjects', {}, env)
    expect(executeTool).toHaveBeenCalledTimes(1)
    expect(res.ok).toBe(true)
    expect(res.mode).toBe('native')
    expect(res.data.currentRoute).toBe('/newHome/about')
  })
})
