import LZString from 'lz-string'

/**
 * 将收藏夹数据编码为压缩文本码，可复制粘贴跨设备传输
 * @param {Array} likeList - 收藏的题目数组
 * @returns {string} Base64 压缩码
 */
export function encodeFavorites(likeList) {
  const payload = {
    v: 1,
    app: 'political_exam',
    ts: Date.now(),
    count: likeList.length,
    data: likeList
  }
  const json = JSON.stringify(payload)
  return LZString.compressToBase64(json)
}

/**
 * 解码压缩文本码，还原收藏夹数据
 * @param {string} codeString - 压缩文本码
 * @returns {{ count: number, data: Array }}
 */
export function decodeFavorites(codeString) {
  const json = LZString.decompressFromBase64(codeString)
  if (!json) {
    throw new Error('无法解析，请检查代码是否完整')
  }
  const parsed = JSON.parse(json)

  // 有 envelope 结构
  if (parsed && parsed.v !== undefined && Array.isArray(parsed.data)) {
    return { count: parsed.count || parsed.data.length, data: parsed.data }
  }

  // 兼容裸数组格式
  if (Array.isArray(parsed)) {
    return { count: parsed.length, data: parsed }
  }

  throw new Error('数据格式不正确')
}

/**
 * 将收藏夹数据导出为 JSON Blob 文件
 * @param {Array} likeList
 * @returns {{ blob: Blob, filename: string }}
 */
export function favoritesToJsonFile(likeList) {
  const payload = {
    v: 1,
    app: 'political_exam',
    ts: Date.now(),
    count: likeList.length,
    data: likeList
  }
  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const date = new Date().toISOString().slice(0, 10)
  const filename = `favorites_${date}.json`
  return { blob, filename }
}

/**
 * 解析上传的 JSON 文件或文本，还原收藏夹数据
 * @param {File|string} fileOrText
 * @returns {Promise<{ count: number, data: Array }>}
 */
export async function parseFavoritesFile(fileOrText) {
  let text
  if (typeof fileOrText === 'string') {
    text = fileOrText
  } else {
    text = await fileOrText.text()
  }
  const parsed = JSON.parse(text)

  if (parsed && parsed.v !== undefined && Array.isArray(parsed.data)) {
    return { count: parsed.count || parsed.data.length, data: parsed.data }
  }
  if (Array.isArray(parsed)) {
    return { count: parsed.length, data: parsed }
  }

  throw new Error('JSON 文件格式不正确')
}

/**
 * 合并收藏夹：取并集，按 id 去重
 * @param {Array} existingList - 当前本地收藏
 * @param {Array} incomingData - 导入的收藏
 * @returns {{ merged: Array, added: number, duplicates: number }}
 */
export function mergeFavorites(existingList, incomingData) {
  const existingIds = new Set(existingList.map(q => q.id))
  const fresh = incomingData.filter(q => !existingIds.has(q.id))
  return {
    merged: [...existingList, ...fresh],
    added: fresh.length,
    duplicates: incomingData.length - fresh.length
  }
}

/**
 * 编码全量用户数据（收藏、错题、标记、学习记录、查看状态）
 * @param {Object} payload - { wrongQuestions, likeList, markList, userRecords, viewedStates }
 * @returns {string} Base64 压缩码
 */
export function encodeAllData(payload) {
  const envelope = {
    v: 2,
    app: 'political_exam',
    ts: Date.now(),
    data: payload
  }
  const json = JSON.stringify(envelope)
  return LZString.compressToBase64(json)
}

/**
 * 解码全量用户数据
 * @param {string} codeString
 * @returns {{ ts: number, data: Object }}
 */
export function decodeAllData(codeString) {
  const json = LZString.decompressFromBase64(codeString)
  if (!json) {
    throw new Error('无法解析，请检查代码是否完整')
  }
  const parsed = JSON.parse(json)
  if (parsed && parsed.v === 2 && parsed.data) {
    return { ts: parsed.ts, data: parsed.data }
  }
  throw new Error('数据格式不正确')
}

/**
 * 收集所有 viewed_* 的 localStorage 键值
 * @returns {Object}
 */
export function collectViewedStates() {
  const states = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key.startsWith('viewed_')) {
      try {
        states[key] = JSON.parse(localStorage.getItem(key))
      } catch (e) {
        states[key] = localStorage.getItem(key)
      }
    }
  }
  return states
}

/**
 * 还原 viewed_* 状态到 localStorage
 * @param {Object} states
 */
export function restoreViewedStates(states) {
  for (const [key, value] of Object.entries(states || {})) {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  }
}

/**
 * 合并考试历史：按 kind+lesson+paperId+ts 去重取并集，ts 降序，截 200 条
 * （与 store.pushExamHistory 同一上限；两侧字段缺失均容错）
 */
export function mergeExamHistory(existingList = [], incomingList = []) {
  const seen = new Set()
  const merged = []
  for (const h of [...(existingList || []), ...(incomingList || [])]) {
    if (!h || !Number.isFinite(h.ts)) continue
    const key = `${h.kind}|${h.lesson}|${h.paperId}|${h.ts}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(h)
  }
  merged.sort((a, b) => b.ts - a.ts)
  return merged.slice(0, 200)
}

/**
 * 收集与恢复 #32 断点续刷、做题记录及未完成模拟卷快照
 * @returns {Object}
 */
export function collectStudyStates() {
  const states = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && (key === 'study_recent_v1' || key === 'exam_snapshot' || key.startsWith('session_'))) {
      try {
        states[key] = JSON.parse(localStorage.getItem(key))
      } catch (e) {
        states[key] = localStorage.getItem(key)
      }
    }
  }
  return states
}

export function restoreStudyStates(states) {
  for (const [key, value] of Object.entries(states || {})) {
    try {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
    } catch { /* 存储满时静默降级 */ }
  }
}

function mergeRecentStudies(existingArr = [], incomingArr = []) {
  const byRoute = new Map()
  for (const item of [...(Array.isArray(existingArr) ? existingArr : []), ...(Array.isArray(incomingArr) ? incomingArr : [])]) {
    if (!item || !item.route) continue
    const prev = byRoute.get(item.route)
    if (!prev || (Number(item.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) {
      byRoute.set(item.route, item)
    }
  }
  return [...byRoute.values()]
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, 8)
}

function mergeSessionEntry(existingSess, incomingSess) {
  if (!existingSess || typeof existingSess !== 'object') return incomingSess
  if (!incomingSess || typeof incomingSess !== 'object') return existingSess
  const existingTs = Number(existingSess.ts) || 0
  const incomingTs = Number(incomingSess.ts) || 0
  const newer = incomingTs >= existingTs ? incomingSess : existingSess
  const older = incomingTs >= existingTs ? existingSess : incomingSess
  return {
    ...newer,
    practiceAnswers: { ...(older.practiceAnswers || {}), ...(newer.practiceAnswers || {}) },
    practiceResults: { ...(older.practiceResults || {}), ...(newer.practiceResults || {}) },
    ts: Math.max(existingTs, incomingTs)
  }
}

export function mergeStudyStates(existing = {}, incoming = {}) {
  const merged = { ...(existing || {}) }
  for (const [key, val] of Object.entries(incoming || {})) {
    if (key === 'study_recent_v1') {
      merged[key] = mergeRecentStudies(merged[key], val)
    } else if (key === 'exam_snapshot') {
      const prev = merged[key]
      if (!prev || (Number(val?.savedAt) || 0) >= (Number(prev?.savedAt) || 0)) {
        merged[key] = val
      }
    } else if (key.startsWith('session_')) {
      merged[key] = mergeSessionEntry(merged[key], val)
    } else {
      merged[key] = val
    }
  }
  return merged
}

/**
 * 将全量数据导出为 JSON 备份文件（适合记录较多时替代文本同步码）
 */
export function allDataToJsonFile(payload) {
  const envelope = {
    v: 2,
    app: 'political_exam',
    ts: Date.now(),
    data: payload
  }
  const json = JSON.stringify(envelope, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const date = new Date().toISOString().slice(0, 10)
  return { blob, filename: `political_exam_backup_${date}.json` }
}

/**
 * 解析全量备份 JSON 文件（兼容同步码文本或 v2 JSON 对象）
 */
export async function parseAllDataFile(fileOrText) {
  const text = (typeof fileOrText === 'string' ? fileOrText : await fileOrText.text()).trim()
  try {
    const parsed = JSON.parse(text)
    if (parsed && parsed.v === 2 && parsed.data) {
      return { ts: parsed.ts || Date.now(), data: parsed.data }
    }
    if (parsed && (parsed.userRecords || parsed.wrongQuestions || parsed.likeList)) {
      return { ts: parsed.ts || Date.now(), data: parsed }
    }
  } catch {
    // 非 JSON 则按同步码文本尝试解码
    return decodeAllData(text)
  }
  throw new Error('备份文件格式不正确')
}

/**
 * 合并全量数据
 * @param {Object} existing - 当前数据
 * @param {Object} incoming - 导入的数据
 * @returns {{ merged: Object, summary: Object }}
 */
export function mergeAllData(existing, incoming) {
  const merged = {
    wrongQuestions: mergeFavorites(existing.wrongQuestions || [], incoming.wrongQuestions || []).merged,
    likeList: mergeFavorites(existing.likeList || [], incoming.likeList || []).merged,
    markList: mergeFavorites(existing.markList || [], incoming.markList || []).merged,
    userRecords: { ...(existing.userRecords || {}) },
    viewedStates: { ...(existing.viewedStates || {}) },
    examHistory: mergeExamHistory(existing.examHistory || [], incoming.examHistory || []),
    studyStates: mergeStudyStates(existing.studyStates || {}, incoming.studyStates || {})
  }

  // 合并 userRecords：计数器保留更大的 attempted 和 errorCount；
  // 引擎字段（mastery/lastAttemptAt/dueAt/reviewStage）与 subject 随「练习更多的一端」整体携带
  for (const [qid, rec] of Object.entries(incoming.userRecords || {})) {
    const existingRec = merged.userRecords[qid]
    if (!existingRec) {
      merged.userRecords[qid] = rec
    } else {
      merged.userRecords[qid] = {
        questionId: qid,
        attempted: Math.max(existingRec.attempted || 0, rec.attempted || 0),
        errorCount: Math.max(existingRec.errorCount || 0, rec.errorCount || 0),
        lastErrorDate: (existingRec.lastErrorDate && existingRec.lastErrorDate > rec.lastErrorDate)
          ? existingRec.lastErrorDate : rec.lastErrorDate
      }
      // mastery 是 EWMA 平滑状态量而非单调累计量：字段级取 max 会冻在历史高点、
      // 取平均会稀释，都不反映任何一端的真实状态——练习次数多的一端状态更可信，
      // 平手时取错得更多的一端（更接近真实薄弱状态）
      const winner = (rec.attempted || 0) !== (existingRec.attempted || 0)
        ? ((rec.attempted || 0) > (existingRec.attempted || 0) ? rec : existingRec)
        : ((rec.errorCount || 0) >= (existingRec.errorCount || 0) ? rec : existingRec)
      for (const field of ['mastery', 'lastAttemptAt', 'dueAt', 'reviewStage', 'subject']) {
        if (winner[field] !== undefined && winner[field] !== null) {
          merged.userRecords[qid][field] = winner[field]
        }
      }
      if (!merged.userRecords[qid].subject) {
        const fallbackSubject = existingRec.subject || rec.subject
        if (fallbackSubject) merged.userRecords[qid].subject = fallbackSubject
      }
    }
  }

  // 合并 viewedStates：简单覆盖即可
  Object.assign(merged.viewedStates, incoming.viewedStates || {})

  const summary = {
    wrongAdded: merged.wrongQuestions.length - (existing.wrongQuestions || []).length,
    likeAdded: merged.likeList.length - (existing.likeList || []).length,
    markAdded: merged.markList.length - (existing.markList || []).length,
    recordsMerged: Object.keys(incoming.userRecords || {}).length,
    statesMerged: Object.keys(incoming.viewedStates || {}).length,
    studySessionsMerged: Object.keys(incoming.studyStates || {}).length,
    examAdded: merged.examHistory.length - (existing.examHistory || []).length
  }

  return { merged, summary }
}
