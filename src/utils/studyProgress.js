/**
 * 做题记录与断点续刷工具（纯函数 + 安全 localStorage 封装）。
 *
 * 注意：所有持久化键严禁以 `qb_` 开头——`src/utils/loadJson.js` 的 clearDataCache()
 * 会在 R2 version.json 更新时清空全部 `qb_*` 缓存键。
 */

export const RECENT_STUDIES_KEY = 'study_recent_v1'
export const MAX_RECENT_STUDIES = 8
export const SESSION_SCHEMA_VERSION = 2
export const CQ_SESSION_KEY = 'session_cq_v1'

export const SUBJECT_NAMES = {
  Marx: '马克思主义基本原理',
  XiIntro: '习近平新时代中国特色社会主义思想概论',
  CMH: '中国近现代史纲要',
  Political: '思想道德与法治',
  MaoIntro: '毛泽东思想和中国特色社会主义理论体系概论',
  CCPH: '中国共产党历史',
  ORH: '改革开放史',
  SDH: '社会主义发展史',
  NCH: '新中国史',
}

export const TYPE_NAMES = {
  subject: '总题库',
  rightWrong: '判断题',
  singleChoice: '单选题',
  multipleChoice: '多选题',
  fillingBlank: '填空题',
}

function isPlainObject(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val))
}

function isMultipleChoiceQuestion(question) {
  if (!question || typeof question !== 'object') return false
  if (question.type === 'multipleChoice') return true
  return Array.isArray(question.option) &&
    question.option.length > 2 &&
    String(question.answer || '').trim().length > 1
}

function normalizeAnswerValue(val, question) {
  if (Array.isArray(val)) return [...val]
  if (typeof val === 'string') {
    if (isMultipleChoiceQuestion(question)) {
      const trimmed = val.trim()
      return trimmed ? trimmed.split('') : []
    }
    return val
  }
  return val
}

function isNumericKey(key) {
  return /^\d+$/.test(String(key))
}

// ── 安全 localStorage 封装 ──────────────────────────────────────────

export function readStorageJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed === undefined ? fallback : parsed
  } catch {
    return fallback
  }
}

export function writeStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // QuotaExceededError 或浏览器禁用存储：静默降级，不打断刷题
    return false
  }
}

export function removeStorageKey(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

// ── 会话键生成（严禁 qb_ 前缀）───────────────────────────────────────

export function getSizhengSessionKey(path, lesson, type) {
  if (path === '/newHome/favorites') return 'session_favorites'
  if (lesson && type) return `session_${lesson}_${type}`
  return null
}

export function getNcre3SessionKey(categoryParam) {
  if (!categoryParam) return null
  return `session_ncre3_${categoryParam}`
}

// ── 练习作答状态归一化与旧索引键迁移 ─────────────────────────────────

/**
 * 将会话里的 practiceAnswers / practiceResults 统一归一化为以 `String(question.id)` 为键。
 * - schemaVersion >= 2：保留现有 ID 键对象，并从 practiceResults.userAnswer 回填缺失的 practiceAnswers。
 * - 旧版（无 schemaVersion）：把数字下标键按 `list[idx].id` 迁移为 ID 键，同时回填 practiceAnswers。
 */
export function normalizePracticeState(session, list = []) {
  const practiceAnswers = {}
  const practiceResults = {}
  if (!isPlainObject(session)) {
    return { practiceAnswers, practiceResults }
  }

  const questionById = new Map()
  if (Array.isArray(list)) {
    for (const q of list) {
      if (q && q.id !== undefined && q.id !== null) {
        questionById.set(String(q.id), q)
      }
    }
  }

  const rawAnswers = isPlainObject(session.practiceAnswers) ? session.practiceAnswers : {}
  const rawResults = isPlainObject(session.practiceResults) ? session.practiceResults : {}
  const isV2 = Number(session.schemaVersion) >= 2

  const resolveKey = (rawKey) => {
    if (isV2) return String(rawKey)
    if (!isNumericKey(rawKey)) return String(rawKey)
    const idx = Number(rawKey)
    const q = Array.isArray(list) ? list[idx] : null
    if (!q || q.id === undefined || q.id === null) return null
    return String(q.id)
  }

  for (const [rawKey, val] of Object.entries(rawAnswers)) {
    const qid = resolveKey(rawKey)
    if (!qid || val === undefined || val === null) continue
    practiceAnswers[qid] = Array.isArray(val) ? [...val] : val
  }

  for (const [rawKey, res] of Object.entries(rawResults)) {
    const qid = resolveKey(rawKey)
    if (!qid || !isPlainObject(res)) continue
    practiceResults[qid] = {
      isCorrect: Boolean(res.isCorrect),
      userAnswer: Array.isArray(res.userAnswer)
        ? res.userAnswer.join('')
        : (res.userAnswer ?? ''),
    }
  }

  // 若旧版/异常会话只有 practiceResults 而缺 practiceAnswers，则自动回填供单选/多选/填空控件恢复勾选态
  for (const [qid, res] of Object.entries(practiceResults)) {
    if (practiceAnswers[qid] === undefined && res.userAnswer !== undefined && res.userAnswer !== null) {
      practiceAnswers[qid] = normalizeAnswerValue(res.userAnswer, questionById.get(qid))
    }
  }

  return { practiceAnswers, practiceResults }
}

// ── 刷题状态判断、筛选与锚点定位 ─────────────────────────────────────

export function isQuestionDone(question, userRecords = {}, practiceResults = {}) {
  if (!question || question.id === undefined || question.id === null) return false
  const qid = String(question.id)
  return Boolean((userRecords?.[question.id]?.attempted > 0) || practiceResults?.[qid])
}

export function isQuestionWrong(question, userRecords = {}, practiceResults = {}) {
  if (!question || question.id === undefined || question.id === null) return false
  const qid = String(question.id)
  return Boolean(
    (userRecords?.[question.id]?.errorCount > 0) ||
    practiceResults?.[qid]?.isCorrect === false
  )
}

export function filterByProgress(list, progressFilter, userRecords = {}, practiceResults = {}) {
  if (!Array.isArray(list)) return []
  if (!progressFilter || progressFilter === 'all') return [...list]
  if (progressFilter === 'unseen') {
    return list.filter(q => !isQuestionDone(q, userRecords, practiceResults))
  }
  if (progressFilter === 'done') {
    return list.filter(q => isQuestionDone(q, userRecords, practiceResults))
  }
  if (progressFilter === 'wrong') {
    return list.filter(q => isQuestionWrong(q, userRecords, practiceResults))
  }
  return [...list]
}

export function findFirstUnansweredIndex(list, userRecords = {}, practiceResults = {}) {
  if (!Array.isArray(list) || !list.length) return -1
  return list.findIndex(q => !isQuestionDone(q, userRecords, practiceResults))
}

export function countDoneInList(list, userRecords = {}, practiceResults = {}) {
  if (!Array.isArray(list) || !list.length) return { done: 0, total: 0 }
  let done = 0
  for (const q of list) {
    if (isQuestionDone(q, userRecords, practiceResults)) done += 1
  }
  return { done, total: list.length }
}

/**
 * 优先按 anchorId 精确定位（抗增删题/排序变动），找不到时回退到 1-based anchorSeq 并夹紧边界。
 */
export function resolveAnchorIndex(list, anchorId, anchorSeq) {
  if (!Array.isArray(list) || !list.length) return -1
  if (anchorId !== null && anchorId !== undefined && anchorId !== '') {
    const targetId = String(anchorId)
    const idx = list.findIndex(q => q && q.id !== undefined && String(q.id) === targetId)
    if (idx !== -1) return idx
  }
  if (Number.isInteger(anchorSeq) && anchorSeq >= 1) {
    return Math.min(list.length - 1, Math.max(0, anchorSeq - 1))
  }
  return -1
}

// ── 最近做题记录（study_recent_v1）───────────────────────────────────

function isValidFootprint(entry) {
  return Boolean(
    isPlainObject(entry) &&
    typeof entry.route === 'string' && entry.route.trim() !== '' &&
    typeof entry.title === 'string' && entry.title.trim() !== ''
  )
}

export function loadRecentStudies(kind = null) {
  const raw = readStorageJson(RECENT_STUDIES_KEY, [])
  if (!Array.isArray(raw)) return []
  const list = raw
    .filter(isValidFootprint)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
  return kind ? list.filter(item => item.kind === kind) : list
}

export function recordStudyFootprint(entry) {
  if (!isValidFootprint(entry)) return false
  const existing = loadRecentStudies()
  const idx = existing.findIndex(item => item.route === entry.route)
  const merged = idx >= 0
    ? { ...existing[idx], ...entry }
    : { ...entry }
  merged.updatedAt = Number(entry.updatedAt) > 0 ? Number(entry.updatedAt) : Date.now()

  const next = idx >= 0
    ? existing.map((item, i) => (i === idx ? merged : item))
    : [merged, ...existing]

  next.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
  return writeStorageJson(RECENT_STUDIES_KEY, next.slice(0, MAX_RECENT_STUDIES))
}

export function removeStudyFootprint(route) {
  if (!route) return false
  const next = loadRecentStudies().filter(item => item.route !== route)
  return writeStorageJson(RECENT_STUDIES_KEY, next)
}

export function clearRecentStudies(kind = null) {
  if (!kind) {
    removeStorageKey(RECENT_STUDIES_KEY)
    return true
  }
  const next = loadRecentStudies().filter(item => item.kind !== kind)
  return writeStorageJson(RECENT_STUDIES_KEY, next)
}

export function formatRelativeTime(ts, now = Date.now()) {
  const num = Number(ts)
  if (!Number.isFinite(num) || num <= 0) return ''
  const diffMs = Math.max(0, now - num)
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return '刚刚'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} 分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} 小时前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 2) return '昨天'
  return `${diffDay} 天前`
}

// ── 滚动容器探测与定位辅助（兼容 .el-main 内滚与视口滚动）──────────────

export function findScrollContainer(rootEl) {
  if (typeof document === 'undefined') return null
  if (rootEl && typeof rootEl.closest === 'function') {
    const elMain = rootEl.closest('.el-main')
    if (elMain) return elMain
  }
  let parent = rootEl?.parentElement || null
  while (parent && parent !== document.body && parent !== document.documentElement) {
    try {
      const style = window.getComputedStyle(parent)
      if (/(auto|scroll)/.test(style.overflowY || '')) return parent
    } catch {
      // ignore
    }
    parent = parent.parentElement
  }
  return document.scrollingElement || document.documentElement
}

export function isElementScrollContainer(container) {
  if (typeof document === 'undefined') return false
  return Boolean(
    container &&
    container !== document.documentElement &&
    container !== document.body
  )
}

export function getContainerScrollTop(container) {
  if (isElementScrollContainer(container)) {
    return Number(container.scrollTop) || 0
  }
  if (typeof window === 'undefined') return 0
  return Number(window.scrollY || window.pageYOffset || document.documentElement?.scrollTop || 0)
}

export function setContainerScrollTop(container, top, behavior = 'auto') {
  const safeTop = Math.max(0, Number(top) || 0)
  if (isElementScrollContainer(container)) {
    if (typeof container.scrollTo === 'function') {
      try {
        container.scrollTo({ top: safeTop, behavior })
      } catch {
        container.scrollTop = safeTop
      }
    } else {
      container.scrollTop = safeTop
    }
    return
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    try {
      window.scrollTo({ top: safeTop, behavior })
    } catch {
      window.scrollTo(0, safeTop)
    }
  }
}

export function attachScrollListener(container, handler) {
  if (!handler || typeof window === 'undefined') return () => {}
  const target = isElementScrollContainer(container) ? container : window
  const options = { passive: true }
  target.addEventListener('scroll', handler, options)
  return () => target.removeEventListener('scroll', handler, options)
}

export function getTopVisibleIndex(count, idPrefix, container) {
  if (!count || count <= 0 || typeof document === 'undefined') return -1
  if (getContainerScrollTop(container) <= 10) return 0
  const containerTop = isElementScrollContainer(container) && typeof container.getBoundingClientRect === 'function'
    ? container.getBoundingClientRect().top
    : 0
  const offset = containerTop + 20
  for (let i = 0; i < count; i++) {
    const el = document.getElementById(idPrefix + i)
    if (!el || typeof el.getBoundingClientRect !== 'function') continue
    if (el.getBoundingClientRect().bottom > offset) return i
  }
  return count - 1
}
