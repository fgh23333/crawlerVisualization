/**
 * 错题多轮重刷（纯函数 + 安全 localStorage 持久化）。
 *
 * 设计约束：
 * 1. 只维护「当前轮次」的题目快照与作答结果，绝不修改 store.wrongQuestions 或 userRecords——
 *    全部做错过的题始终完整保留在错题本中。
 * 2. 持久化键严禁使用 `qb_` 前缀（loadJson.js 的 clearDataCache 会清空全部 `qb_*` 缓存键）。
 */

export const WRONG_DRILL_STORAGE_KEY = 'wrong_drill_v1'

function normalizeId(id) {
  if (id === undefined || id === null) return null
  return String(id)
}

function dedupeQuestions(questions) {
  if (!Array.isArray(questions)) return []
  const map = new Map()
  for (const q of questions) {
    const id = normalizeId(q?.id)
    if (!id) continue
    if (!map.has(id)) map.set(id, q)
  }
  return Array.from(map.values())
}

function createSessionId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * 创建一个多轮刷错题状态快照。
 * @param {Array} questions - 当前轮次要刷的题目列表
 * @param {Object} [options]
 * @param {number} [options.round=1] - 起始轮次编号
 * @param {number} [options.initialTotal] - 初始总题数（第 1 轮题量）
 * @param {Array} [options.history=[]] - 已完成轮次摘要
 * @param {string} [options.sessionId] - 会话 ID
 * @returns {Object}
 */
export function createDrillState(questions, options = {}) {
  const queue = dedupeQuestions(questions)
  const round = Number.isInteger(options.round) && options.round >= 1 ? options.round : 1
  const initialTotal = Number.isInteger(options.initialTotal) && options.initialTotal >= 0
    ? options.initialTotal
    : queue.length
  return {
    active: queue.length > 0,
    sessionId: options.sessionId || createSessionId(),
    round,
    initialTotal,
    queue,
    answers: {},
    results: {},
    history: Array.isArray(options.history) ? [...options.history] : [],
    startedAt: Date.now()
  }
}

/**
 * 在当前轮次内记录一题的作答结果（不可变更新）。
 * 不在当前轮次 queue 中的题目会被忽略，防止脏数据污染轮次统计。
 */
export function recordDrillResult(state, questionId, isCorrect, userAnswer) {
  if (!state || !state.active || !Array.isArray(state.queue)) return state
  const qid = normalizeId(questionId)
  if (!qid) return state
  const inQueue = state.queue.some(q => normalizeId(q?.id) === qid)
  if (!inQueue) return state

  const nextAnswers = { ...(state.answers || {}) }
  if (userAnswer !== undefined) {
    nextAnswers[qid] = Array.isArray(userAnswer) ? [...userAnswer] : userAnswer
  }

  const formattedAnswer = Array.isArray(userAnswer)
    ? userAnswer.join('')
    : (userAnswer ?? '')

  return {
    ...state,
    answers: nextAnswers,
    results: {
      ...(state.results || {}),
      [qid]: {
        isCorrect: Boolean(isCorrect),
        userAnswer: formattedAnswer
      }
    }
  }
}

/**
 * 计算当前轮次进度、做错题目列表与轮次结果状态。
 */
export function getDrillProgress(state) {
  if (!state || !Array.isArray(state.queue)) {
    return {
      round: 0,
      initialTotal: 0,
      total: 0,
      answered: 0,
      correct: 0,
      wrong: 0,
      remaining: 0,
      wrongQuestions: [],
      isRoundComplete: false,
      outcome: 'idle'
    }
  }

  const results = state.results || {}
  const wrongQuestions = []
  let answered = 0
  let correct = 0
  let wrong = 0

  for (const q of state.queue) {
    const qid = normalizeId(q?.id)
    if (!qid || !Object.prototype.hasOwnProperty.call(results, qid)) continue
    answered += 1
    if (results[qid]?.isCorrect) {
      correct += 1
    } else {
      wrong += 1
      wrongQuestions.push(q)
    }
  }

  const total = state.queue.length
  const remaining = Math.max(0, total - answered)
  const isRoundComplete = total > 0 && answered === total

  let outcome = 'in_progress'
  if (total === 0) outcome = 'idle'
  else if (isRoundComplete && wrong === 0) outcome = 'all_cleared'
  else if (isRoundComplete && wrong > 0) outcome = 'has_wrong'

  return {
    round: state.round || 1,
    initialTotal: Number.isInteger(state.initialTotal) ? state.initialTotal : total,
    total,
    answered,
    correct,
    wrong,
    remaining,
    wrongQuestions,
    isRoundComplete,
    outcome
  }
}

/**
 * 进入下一轮重刷。
 * - onlyWrong = true：只取本轮做错的题目进入下一轮；若本轮无错题则返回 null。
 * - onlyWrong = false：用指定题集（或当前队列）重新开始一轮（保留 history 便于回溯）。
 */
export function advanceDrillRound(state, { onlyWrong = true, fallbackQuestions = null } = {}) {
  if (!state) return null
  const progress = getDrillProgress(state)
  const nextQueue = onlyWrong
    ? progress.wrongQuestions
    : dedupeQuestions(fallbackQuestions || state.queue)

  if (!nextQueue.length) return null

  const summaryEntry = {
    round: progress.round,
    total: progress.total,
    answered: progress.answered,
    correct: progress.correct,
    wrong: progress.wrong
  }

  return createDrillState(nextQueue, {
    sessionId: state.sessionId,
    round: progress.round + 1,
    initialTotal: onlyWrong ? progress.initialTotal : nextQueue.length,
    history: [...(state.history || []), summaryEntry]
  })
}

/**
 * 获取当前轮次传递给 questionCard 的唯一键；非激活态返回空字符串。
 */
export function getDrillRoundKey(state) {
  if (!state || !state.active) return ''
  return `${state.sessionId}-r${state.round}`
}

/**
 * 从普通练习模式（未显式开启多轮）的作答结果中筛选当前列表里做错的题目。
 */
export function getNormalModeWrongQuestions(list, practiceResults) {
  if (!Array.isArray(list) || !practiceResults || typeof practiceResults !== 'object') return []
  return list.filter(q => {
    const qid = normalizeId(q?.id)
    if (!qid) return false
    return practiceResults[qid]?.isCorrect === false
  })
}

/**
 * 合并多个题目列表并按 id 去重（保持首次出现顺序）。
 */
export function mergeUniqueQuestions(...lists) {
  const map = new Map()
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const q of list) {
      const id = normalizeId(q?.id)
      if (!id) continue
      if (!map.has(id)) map.set(id, q)
    }
  }
  return Array.from(map.values())
}

// ── 安全 localStorage 持久化 ──────────────────────────────────────────

export function saveDrillState(state) {
  try {
    if (!state || !state.active || !Array.isArray(state.queue) || !state.queue.length) {
      localStorage.removeItem(WRONG_DRILL_STORAGE_KEY)
      return true
    }
    localStorage.setItem(WRONG_DRILL_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function loadDrillState() {
  try {
    const raw = localStorage.getItem(WRONG_DRILL_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.active ||
      !Array.isArray(parsed.queue) ||
      parsed.queue.length === 0
    ) {
      return null
    }
    return {
      active: true,
      sessionId: typeof parsed.sessionId === 'string' && parsed.sessionId
        ? parsed.sessionId
        : createSessionId(),
      round: Number.isInteger(parsed.round) && parsed.round >= 1 ? parsed.round : 1,
      initialTotal: Number.isInteger(parsed.initialTotal) && parsed.initialTotal >= 0
        ? parsed.initialTotal
        : parsed.queue.length,
      queue: dedupeQuestions(parsed.queue),
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      results: parsed.results && typeof parsed.results === 'object' ? parsed.results : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
      startedAt: Number(parsed.startedAt) || Date.now()
    }
  } catch {
    return null
  }
}

export function clearDrillState() {
  try {
    localStorage.removeItem(WRONG_DRILL_STORAGE_KEY)
  } catch {
    // ignore
  }
}
