/**
 * WebMCP（Web Model Context Protocol）浏览器原生 Agent 接口适配层
 *
 * 将思政题库核心能力以结构化 Tool 形式暴露给支持 WebMCP 的浏览器内置/扩展 AI Agent：
 * - 双入口兼容：优先标准 `document.modelContext`，回退早期草案 / polyfill `navigator.modelContext`
 * - 双生命周期清理：AbortController signal（现代标准）+ `unregisterTool()`（旧草案兜底）
 * - 零侵入 Fail-safe：不支持 WebMCP 的浏览器或非安全上下文静默跳过，绝不阻塞页面挂载
 * - 可注入依赖：所有业务工具均通过 `createWebMcpTools(deps)` 构造，便于无副作用单测
 */

import Fuse from 'fuse.js'
import { loadQuestionBank } from './loadJson'
import { isDue, masteryOf, sortWrongByCount, sortWrongByDue } from './mastery'
import {
  SUBJECT_CODES,
  SUBJECT_LABELS,
  buildListIndex,
  examTrend,
  overallKpis,
  rankQuestions,
  subjectAggregates,
  typeAggregates,
  typeOfQuestion,
} from './statsAggregate'
import { resolveTheme, setTheme } from './theme'
import { ZOOM_GEARS, getStoredZoom, setZoom } from './uiPrefs'

export const EXAM_PAPER_COUNTS = {
  // 马原已切换新版 80 题卷（35 单选 + 20 多选 + 15 判断 + 10 填空，满分 40），按题库可组 7 套
  Marx: 7,
  XiIntro: 8,
  CMH: 14,
  Political: 11,
  MaoIntro: 11,
  CCPH: 6,
  ORH: 8,
  SDH: 6,
  NCH: 5,
}

export const QUESTION_TYPES = ['subject', 'singleChoice', 'multipleChoice', 'rightWrong', 'fillingBlank']

const VALID_ZOOMS = ZOOM_GEARS.map((g) => g.value)

const VIEW_ROUTES = {
  home: '/newHome',
  favorites: '/newHome/favorites',
  stats: '/newHome/stats',
  chat: '/newHome/chat',
  about: '/newHome/about',
  ncre3: '/ncre3',
  computerQuestion: '/computer-question',
}

export const TOOL_CATALOG = [
  { name: 'list_subjects', readOnly: true },
  { name: 'search_questions', readOnly: true },
  { name: 'get_study_stats', readOnly: true },
  { name: 'list_wrong_questions', readOnly: true },
  { name: 'navigate_to_view', readOnly: false },
  { name: 'toggle_question_bookmark', readOnly: false },
  { name: 'set_ui_preferences', readOnly: false },
]

// 模块级活动句柄与工具缓存（SPA 单例）
let activeHandle = null
let cachedToolMap = new Map()

// ======================== 基础工具函数 ========================

/**
 * 探测当前运行环境的 WebMCP modelContext 入口。
 * 优先标准 `document.modelContext`，其次回退 `navigator.modelContext`。
 * @returns {{ ctx: Object|null, surface: 'document'|'navigator'|null }}
 */
export function getModelContext(env) {
  const doc = env && 'document' in env ? env.document : typeof document !== 'undefined' ? document : null
  if (doc && doc.modelContext && typeof doc.modelContext.registerTool === 'function') {
    return { ctx: doc.modelContext, surface: 'document' }
  }
  const nav = env && 'navigator' in env ? env.navigator : typeof navigator !== 'undefined' ? navigator : null
  if (nav && nav.modelContext && typeof nav.modelContext.registerTool === 'function') {
    return { ctx: nav.modelContext, surface: 'navigator' }
  }
  return { ctx: null, surface: null }
}

/** 构造标准 WebMCP 文本 JSON 返回包 */
export function toMcpResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    ...(isError ? { isError: true } : {}),
  }
}

function unwrapRef(val) {
  if (val && typeof val === 'object' && 'value' in val && !Array.isArray(val)) {
    return val.value
  }
  return val
}

function clampInt(raw, min, max, fallback) {
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(Math.max(Math.trunc(n), min), max)
}

function serializeQuestion(q, includeAnswer = true, extra = {}) {
  return {
    id: String(q?.id ?? ''),
    questionStem: q?.questionStem || '',
    type: typeOfQuestion(q),
    option: Array.isArray(q?.option) ? q.option : [],
    ...(includeAnswer ? { answer: q?.answer ?? '' } : {}),
    ...(typeof q?.isHighFreq === 'boolean' ? { isHighFreq: q.isHighFreq } : {}),
    ...extra,
  }
}

function readStoreCollections(store) {
  return {
    questionBank: unwrapRef(store?.questionBank) || [],
    wrongQuestions: unwrapRef(store?.wrongQuestions) || [],
    likeList: unwrapRef(store?.likeList) || [],
    markList: unwrapRef(store?.markList) || [],
    userRecords: unwrapRef(store?.userRecords) || {},
    examHistory: unwrapRef(store?.examHistory) || [],
  }
}

function currentRoutePath(router) {
  return unwrapRef(router?.currentRoute)?.fullPath || unwrapRef(router?.currentRoute)?.path || '/'
}

function unwrapMcpPayload(raw) {
  if (raw && Array.isArray(raw.content) && raw.content[0]?.type === 'text') {
    try {
      return { data: JSON.parse(raw.content[0].text), isError: Boolean(raw.isError) }
    } catch {
      return { data: raw.content[0].text, isError: Boolean(raw.isError) }
    }
  }
  return { data: raw, isError: Boolean(raw?.isError) }
}

// ======================== 工具定义构造器 ========================

/**
 * 构造暴露给 WebMCP 的 7 个思政题库业务工具。
 * @param {Object} deps
 */
export function createWebMcpTools(deps = {}) {
  const {
    router = null,
    store = null,
    loadBank = loadQuestionBank,
    setThemeFn = setTheme,
    setZoomFn = setZoom,
    getThemeFn = resolveTheme,
    getZoomFn = () => getStoredZoom() ?? 1,
  } = deps

  return [
    {
      name: 'list_subjects',
      description: '列出思政题库全部 9 个科目编码、中文名称与可用试卷数量，以及计算机三级、计组题库入口和当前页面路由。',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      async execute() {
        return toMcpResult({
          subjects: SUBJECT_CODES.map((code) => ({
            code,
            label: SUBJECT_LABELS[code],
            examPaperCount: EXAM_PAPER_COUNTS[code] || 0,
          })),
          extraTracks: [
            { code: 'ncre3', label: '计算机三级题库', path: '/ncre3' },
            { code: 'computerQuestion', label: '计算机组成原理题库', path: '/computer-question' },
          ],
          currentRoute: currentRoutePath(router),
        })
      },
    },

    {
      name: 'search_questions',
      description: '按科目、题型和关键词检索思政题目（优先子串精确匹配，不足时用 Fuse 模糊补充）。',
      inputSchema: {
        type: 'object',
        properties: {
          subject: {
            type: 'string',
            enum: SUBJECT_CODES,
            description: '科目编码，如 Marx（马原）、MaoIntro（毛概）、XiIntro（习概）等',
          },
          query: {
            type: 'string',
            description: '检索关键词（题干或选项片段）',
          },
          type: {
            type: 'string',
            enum: QUESTION_TYPES,
            description: '题型文件名，默认 subject（整科汇总）',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 30,
            description: '最多返回条数，默认 10',
          },
          includeAnswer: {
            type: 'boolean',
            description: '是否附带标准答案，默认 true；自测场景可设为 false',
          },
        },
        required: ['subject', 'query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      async execute(args = {}) {
        const subject = String(args.subject || '')
        if (!SUBJECT_CODES.includes(subject)) {
          return toMcpResult({ error: `无效科目编码：${subject}，可选值：${SUBJECT_CODES.join(', ')}` }, true)
        }
        const query = String(args.query || '').trim()
        if (!query) {
          return toMcpResult({ error: 'query 不能为空' }, true)
        }
        const type = args.type === undefined ? 'subject' : String(args.type)
        if (!QUESTION_TYPES.includes(type)) {
          return toMcpResult({ error: `无效题型：${type}，可选值：${QUESTION_TYPES.join(', ')}` }, true)
        }
        const limit = clampInt(args.limit, 1, 30, 10)
        const includeAnswer = args.includeAnswer !== false

        let bank
        try {
          bank = await loadBank(subject, type)
        } catch (err) {
          return toMcpResult({ error: `加载题库失败：${err?.message || err}` }, true)
        }
        const list = Array.isArray(bank) ? bank : []
        const qLower = query.toLowerCase()
        const tokens = qLower.split(/\s+/).filter(Boolean)
        const picked = []
        const seenIds = new Set()

        for (const item of list) {
          if (!item) continue
          const optText = Array.isArray(item.option) ? item.option.join(' ') : ''
          const hay = `${item.questionStem || ''} ${optText}`.toLowerCase()
          if (tokens.every((t) => hay.includes(t))) {
            const idKey = String(item.id ?? picked.length)
            seenIds.add(idKey)
            picked.push(item)
            if (picked.length >= limit) break
          }
        }

        if (picked.length < limit && list.length > 0) {
          const fuse = new Fuse(list, { keys: ['questionStem', 'option'], threshold: 0.5, ignoreLocation: true })
          for (const hit of fuse.search(query)) {
            const item = hit?.item
            if (!item) continue
            const idKey = String(item.id ?? picked.length)
            if (seenIds.has(idKey)) continue
            seenIds.add(idKey)
            picked.push(item)
            if (picked.length >= limit) break
          }
        }

        return toMcpResult({
          subject,
          subjectLabel: SUBJECT_LABELS[subject],
          type,
          query,
          totalInBank: list.length,
          matchedCount: picked.length,
          items: picked.map((q) => serializeQuestion(q, includeAnswer)),
        })
      },
    },

    {
      name: 'get_study_stats',
      description: '聚合当前浏览器的本地学习统计：总答题数、正确率、待复习数、各科/各题型统计、高频错题与近期模拟考成绩。',
      inputSchema: {
        type: 'object',
        properties: {
          subject: {
            type: 'string',
            enum: SUBJECT_CODES,
            description: '可选科目编码；传入时过滤科目统计、薄弱题与考试记录',
          },
          weakLimit: {
            type: 'integer',
            minimum: 1,
            maximum: 20,
            description: '返回最薄弱题目数量上限，默认 5',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      async execute(args = {}) {
        const subject = args.subject === undefined ? null : String(args.subject)
        if (subject !== null && !SUBJECT_CODES.includes(subject)) {
          return toMcpResult({ error: `无效科目编码：${subject}` }, true)
        }
        const weakLimit = clampInt(args.weakLimit, 1, 20, 5)
        const { wrongQuestions, likeList, markList, userRecords, examHistory } = readStoreCollections(store)
        const metaMap = buildListIndex([wrongQuestions, likeList, markList])
        const metaOf = (qid) => metaMap.get(String(qid)) || null

        const kpis = overallKpis(userRecords, wrongQuestions, examHistory)
        const allSubjects = subjectAggregates(userRecords, metaOf)
        const bySubject = subject
          ? { rows: allSubjects.rows.filter((r) => r.subject === subject), uncovered: allSubjects.uncovered }
          : allSubjects
        const byType = typeAggregates(userRecords, metaOf)
        const ranked = rankQuestions(userRecords, metaOf, {
          limit: subject ? 100 : weakLimit,
          order: 'worst',
        })
        const weakQuestions = subject ? ranked.filter((r) => r.subject === subject).slice(0, weakLimit) : ranked
        const trend = examTrend(examHistory, subject ? { lesson: subject } : {})
        const recentExams = trend.points.slice(-10).reverse()

        return toMcpResult({
          ...(subject ? { subject, subjectLabel: SUBJECT_LABELS[subject] } : {}),
          kpis,
          bySubject,
          byType,
          weakQuestions,
          recentExams,
          counts: {
            wrong: wrongQuestions.length,
            favorites: likeList.length,
            marked: markList.length,
          },
        })
      },
    },

    {
      name: 'list_wrong_questions',
      description: '读取用户本地错题本、收藏夹或标记本列表，附带错误次数、掌握度、到期复习状态及可选标准答案。',
      inputSchema: {
        type: 'object',
        properties: {
          bucket: {
            type: 'string',
            enum: ['wrong', 'favorites', 'marked'],
            description: '列表来源：wrong（错题本，默认）、favorites（收藏夹）、marked（标记本）',
          },
          subject: {
            type: 'string',
            enum: SUBJECT_CODES,
            description: '可选按科目编码过滤',
          },
          sort: {
            type: 'string',
            enum: ['count', 'due', 'recent'],
            description: '排序方式（主要对 wrong 生效）：count 错误次数降序（默认）、due 到期复习置顶、recent 最近收录在前',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            description: '最多返回条数，默认 15',
          },
          includeAnswer: {
            type: 'boolean',
            description: '是否返回标准答案，默认 true',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      async execute(args = {}) {
        const bucket = args.bucket === undefined ? 'wrong' : String(args.bucket)
        if (!['wrong', 'favorites', 'marked'].includes(bucket)) {
          return toMcpResult({ error: `无效 bucket：${bucket}` }, true)
        }
        const subject = args.subject === undefined ? null : String(args.subject)
        if (subject !== null && !SUBJECT_CODES.includes(subject)) {
          return toMcpResult({ error: `无效科目编码：${subject}` }, true)
        }
        const sort = args.sort === undefined ? 'count' : String(args.sort)
        if (!['count', 'due', 'recent'].includes(sort)) {
          return toMcpResult({ error: `无效排序方式：${sort}` }, true)
        }
        const limit = clampInt(args.limit, 1, 50, 15)
        const includeAnswer = args.includeAnswer !== false

        const { wrongQuestions, likeList, markList, userRecords } = readStoreCollections(store)
        const raw = bucket === 'favorites' ? likeList : bucket === 'marked' ? markList : wrongQuestions

        let ordered
        if (bucket === 'wrong') {
          if (sort === 'due') ordered = sortWrongByDue(raw, userRecords)
          else if (sort === 'recent') ordered = [...raw].reverse()
          else ordered = sortWrongByCount(raw, userRecords)
        } else {
          ordered = sort === 'recent' ? [...raw].reverse() : [...raw]
        }

        const filtered = subject ? ordered.filter((q) => q?.abbreviationSubject === subject) : ordered
        const items = filtered.slice(0, limit).map((q) => {
          const rec = userRecords?.[q?.id]
          return serializeQuestion(q, includeAnswer, {
            subject: q?.abbreviationSubject || null,
            subjectLabel: SUBJECT_LABELS[q?.abbreviationSubject] || q?.abbreviationSubject || null,
            errorCount: rec?.errorCount || 0,
            attempted: rec?.attempted || 0,
            mastery: masteryOf(rec),
            due: isDue(rec),
          })
        })

        return toMcpResult({
          bucket,
          sort,
          ...(subject ? { subject, subjectLabel: SUBJECT_LABELS[subject] } : {}),
          totalMatching: filtered.length,
          items,
        })
      },
    },

    {
      name: 'navigate_to_view',
      description: '将前端 SPA 跳转到指定学习页面（首页、题库列表、模拟考试、收藏/错题本、统计页、AI 对话、关于页、计算机三级、计组）。',
      inputSchema: {
        type: 'object',
        properties: {
          view: {
            type: 'string',
            enum: [
              'home',
              'questionList',
              'exam',
              'favorites',
              'stats',
              'chat',
              'about',
              'ncre3',
              'computerQuestion',
            ],
            description: '目标视图标识',
          },
          subject: {
            type: 'string',
            enum: [...SUBJECT_CODES, 'all'],
            description: '当 view 为 questionList（九科之一）或 exam（九科之一或 "all" 随机练习）时必传的科目编码',
          },
          subjects: {
            type: 'array',
            items: { type: 'string', enum: SUBJECT_CODES },
            description: '可选：当 view 为 exam 且 subject 为 "all" 时自由指定的科目列表',
          },
          questionType: {
            type: 'string',
            enum: QUESTION_TYPES,
            description: '当 view 为 questionList 时的题型，默认 subject',
          },
          paperId: {
            type: 'string',
            description: '当 view 为 exam 时的试卷编号（1..N 或 "random"），默认 "random"',
          },
        },
        required: ['view'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      async execute(args = {}) {
        const view = String(args.view || '')
        let targetPath = VIEW_ROUTES[view]

        if (view === 'questionList') {
          const subject = String(args.subject || '')
          const qType = args.questionType === undefined ? 'subject' : String(args.questionType)
          if (!SUBJECT_CODES.includes(subject)) {
            return toMcpResult({ error: `questionList 视图需要有效的 subject（可选：${SUBJECT_CODES.join(', ')}）` }, true)
          }
          if (!QUESTION_TYPES.includes(qType)) {
            return toMcpResult({ error: `无效 questionType：${qType}` }, true)
          }
          targetPath = `/newHome/${qType}/${subject}`
        } else if (view === 'exam') {
          const subject = String(args.subject || '')
          if (subject !== 'all' && !SUBJECT_CODES.includes(subject)) {
            return toMcpResult({ error: `exam 视图需要有效的 subject（可选：${SUBJECT_CODES.join(', ')}, all）` }, true)
          }
          const paperId = args.paperId === undefined ? 'random' : String(args.paperId).trim()
          if (subject === 'all') {
            if (paperId !== 'random') {
              return toMcpResult({ error: '随机练习（subject="all"）仅支持 paperId 为 "random"' }, true)
            }
            let query = ''
            if (Array.isArray(args.subjects)) {
              const valid = [...new Set(args.subjects.map(s => String(s || '').trim()).filter(s => SUBJECT_CODES.includes(s)))]
              if (valid.length === 0) {
                return toMcpResult({ error: `subjects 需至少包含一个有效科目（可选：${SUBJECT_CODES.join(', ')}）` }, true)
              }
              if (valid.length < SUBJECT_CODES.length) {
                query = `?subjects=${valid.join(',')}`
              }
            }
            targetPath = `/newHome/exam/all/random${query}`
          } else {
            const maxPapers = EXAM_PAPER_COUNTS[subject] || 0
            if (paperId !== 'random') {
              const num = Number(paperId)
              if (!Number.isInteger(num) || num < 1 || num > maxPapers) {
                return toMcpResult({ error: `科目 ${subject} 的 paperId 须为 "random" 或 1..${maxPapers}` }, true)
              }
            }
            targetPath = `/newHome/exam/${subject}/${paperId}`
          }
        }

        if (!targetPath) {
          return toMcpResult({ error: `未知视图：${view}` }, true)
        }
        if (!router || typeof router.push !== 'function') {
          return toMcpResult({ error: '路由实例不可用' }, true)
        }
        await router.push(targetPath)
        return toMcpResult({ navigated: true, view, path: targetPath })
      },
    },

    {
      name: 'toggle_question_bookmark',
      description: '对单道题目执行收藏（favorite）或标记（mark）的添加、移除或切换（仅支持单题非破坏性操作）。',
      inputSchema: {
        type: 'object',
        properties: {
          questionId: {
            type: 'string',
            description: '目标题目 ID',
          },
          list: {
            type: 'string',
            enum: ['favorite', 'mark'],
            description: '操作目标列表：favorite（收藏夹，默认）或 mark（标记本）',
          },
          action: {
            type: 'string',
            enum: ['add', 'remove', 'toggle'],
            description: '动作：add / remove / toggle（默认）',
          },
          subject: {
            type: 'string',
            enum: SUBJECT_CODES,
            description: '可选科目编码；当前内存未加载该题时，将自动按科目加载题库查找',
          },
        },
        required: ['questionId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      async execute(args = {}) {
        const questionId = String(args.questionId ?? '').trim()
        if (!questionId) {
          return toMcpResult({ error: 'questionId 不能为空' }, true)
        }
        const list = args.list === undefined ? 'favorite' : String(args.list)
        if (list !== 'favorite' && list !== 'mark') {
          return toMcpResult({ error: `无效 list：${list}，仅允许 favorite | mark` }, true)
        }
        const action = args.action === undefined ? 'toggle' : String(args.action)
        if (!['add', 'remove', 'toggle'].includes(action)) {
          return toMcpResult({ error: `无效 action：${action}` }, true)
        }
        const subject = args.subject === undefined ? null : String(args.subject)
        if (subject !== null && !SUBJECT_CODES.includes(subject)) {
          return toMcpResult({ error: `无效科目编码：${subject}` }, true)
        }
        if (!store) {
          return toMcpResult({ error: '题库 Store 不可用' }, true)
        }

        const { questionBank, wrongQuestions, likeList, markList } = readStoreCollections(store)
        const findById = (arr) => arr.find((q) => q && String(q.id) === questionId)
        let question =
          findById(questionBank) || findById(likeList) || findById(markList) || findById(wrongQuestions)

        if (!question && subject) {
          try {
            const bank = await loadBank(subject, 'subject')
            question = findById(Array.isArray(bank) ? bank : [])
          } catch {
            // 下方统一按未找到提示
          }
        }

        const isFav = list === 'favorite'
        const currentList = isFav ? likeList : markList
        const existsInTarget = Boolean(findById(currentList))
        if (!question && !(action === 'remove' && existsInTarget)) {
          return toMcpResult(
            { error: `未找到题目 ${questionId}${subject ? '' : '（若题目不在当前页，可传入 subject 参数检索）'}` },
            true
          )
        }

        let active = false
        if (isFav) {
          if (action === 'add') {
            store.addLikeQuestion(question)
            active = true
          } else if (action === 'remove') {
            store.removeLikeQuestion(question?.id ?? questionId)
            active = false
          } else {
            active = Boolean(store.toggleFavorite(question))
          }
        } else {
          if (action === 'add') {
            store.addMarkQuestion(question)
            active = true
          } else if (action === 'remove') {
            store.removeMarkQuestion(question?.id ?? questionId)
            active = false
          } else {
            active = Boolean(store.toggleMark(question))
          }
        }

        const after = readStoreCollections(store)
        const totalInList = isFav ? after.likeList.length : after.markList.length
        return toMcpResult({ questionId, list, active, totalInList })
      },
    },

    {
      name: 'set_ui_preferences',
      description: '调整界面主题（浅色 light / 深色 dark）与字号缩放档位（0.9 / 1 / 1.15 / 1.3），并持久化到 localStorage。',
      inputSchema: {
        type: 'object',
        properties: {
          theme: {
            type: 'string',
            enum: ['light', 'dark'],
            description: '主题模式：light 或 dark',
          },
          zoom: {
            type: 'number',
            enum: VALID_ZOOMS,
            description: '字号缩放档位：0.9（小）、1（标准）、1.15（大）、1.3（特大）',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      async execute(args = {}) {
        const hasTheme = args.theme !== undefined
        const hasZoom = args.zoom !== undefined
        if (!hasTheme && !hasZoom) {
          return toMcpResult({ error: '至少需要提供 theme 或 zoom 之一' }, true)
        }
        if (hasTheme && args.theme !== 'light' && args.theme !== 'dark') {
          return toMcpResult({ error: `无效 theme：${args.theme}，仅允许 light | dark` }, true)
        }
        if (hasZoom) {
          const z = Number(args.zoom)
          if (!VALID_ZOOMS.includes(z)) {
            return toMcpResult({ error: `无效 zoom：${args.zoom}，可选档位：${VALID_ZOOMS.join(', ')}` }, true)
          }
          setZoomFn(z)
        }
        if (hasTheme) {
          setThemeFn(args.theme)
        }
        return toMcpResult({
          theme: getThemeFn(),
          zoom: getZoomFn(),
        })
      },
    },
  ]
}

// ======================== 注册生命周期与自测 ========================

/**
 * 卸载当前已注册的 WebMCP 工具（AbortSignal + 旧版 unregisterTool 双路径清理）
 */
export function unregisterWebMcp() {
  if (!activeHandle) return
  const { controller, ctx, registeredTools } = activeHandle
  try {
    controller?.abort()
  } catch {
    // 忽略宿主清理异常
  }
  if (ctx && typeof ctx.unregisterTool === 'function') {
    for (const name of registeredTools) {
      try {
        ctx.unregisterTool(name)
      } catch {
        // 兼容已通过 AbortSignal 移除导致重复注销抛错的实现
      }
    }
  }
  activeHandle = null
}

/**
 * 向浏览器 WebMCP 接口注册思政题库工具集；不支持时静默跳过并返回诊断状态。
 */
export function initWebMcp(deps = {}, env) {
  unregisterWebMcp()

  const tools = createWebMcpTools(deps)
  cachedToolMap = new Map(tools.map((t) => [t.name, t]))

  const { ctx, surface } = getModelContext(env)
  if (!ctx) {
    return {
      supported: false,
      surface: null,
      registeredTools: [],
      unregister: () => {},
    }
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const registeredTools = []

  for (const tool of tools) {
    try {
      const options = controller ? { signal: controller.signal } : undefined
      const maybePromise = ctx.registerTool(tool, options)
      registeredTools.push(tool.name)
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.catch(() => {
          const idx = registeredTools.indexOf(tool.name)
          if (idx !== -1) registeredTools.splice(idx, 1)
        })
      }
    } catch {
      // 单工具注册失败不影响其余工具与主应用挂载
    }
  }

  activeHandle = {
    supported: true,
    surface,
    ctx,
    controller,
    registeredTools,
    tools,
  }

  return {
    supported: true,
    surface,
    registeredTools: [...registeredTools],
    unregister: unregisterWebMcp,
  }
}

/**
 * 读取当前 WebMCP 接入状态（供「关于」页状态卡展示）
 */
export function getWebMcpStatus(env) {
  const { ctx, surface } = getModelContext(env)
  const useActive = Boolean(activeHandle && activeHandle.ctx === ctx && activeHandle.surface === surface)
  const registeredTools = useActive ? [...activeHandle.registeredTools] : []
  return {
    supported: Boolean(ctx),
    surface,
    registeredCount: registeredTools.length,
    registeredTools,
    availableTools: TOOL_CATALOG.map((t) => ({ ...t })),
  }
}

/**
 * 执行一次 WebMCP 工具自测：支持原生 executeTool 时走原生链路，否则在本地直接跑通 Tool handler 验证数据链路。
 */
export async function runWebMcpSelfTest(toolName = 'get_study_stats', args = {}, env) {
  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()
  const tool = cachedToolMap.get(toolName)
  if (!tool) {
    return { ok: false, mode: 'local', durationMs: 0, error: `工具未就绪：${toolName}` }
  }

  const { ctx } = getModelContext(env)
  const elapsed = () =>
    Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0)

  if (ctx && typeof ctx.executeTool === 'function') {
    try {
      const raw = await ctx.executeTool(tool, args)
      const { data, isError } = unwrapMcpPayload(raw)
      return { ok: !isError, mode: 'native', durationMs: elapsed(), data }
    } catch (err) {
      return { ok: false, mode: 'native', durationMs: elapsed(), error: err?.message || String(err) }
    }
  }

  try {
    const raw = await tool.execute(args)
    const { data, isError } = unwrapMcpPayload(raw)
    return { ok: !isError, mode: 'local', durationMs: elapsed(), data }
  } catch (err) {
    return { ok: false, mode: 'local', durationMs: elapsed(), error: err?.message || String(err) }
  }
}
