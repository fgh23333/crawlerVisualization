/**
 * 显示偏好 —— 字号档位（问卷 #180：平板/小屏「字太小，按钮也太小」）。
 *
 * 方案：body 级 CSS zoom 等比缩放。站点样式为 px 体系，逐个改 rem 不现实；
 * zoom 挂在 body 上时 Element Plus teleport 到 body 的弹层（下拉/弹窗/消息）
 * 一并被缩放，视觉一致。档位持久化在 qb_zoom，未设置 = 标准 1。
 */
export const ZOOM_KEY = 'qb_zoom'

export const ZOOM_GEARS = [
  { label: '小', value: 0.9 },
  { label: '标准', value: 1 },
  { label: '大', value: 1.15 },
  { label: '特大', value: 1.3 }
]

const VALID = new Set(ZOOM_GEARS.map(g => String(g.value)))

/** 读取持久化档位；未设置/非法值返回 null（视为标准） */
export function getStoredZoom() {
  try {
    const v = localStorage.getItem(ZOOM_KEY)
    return VALID.has(v) ? Number(v) : null
  } catch (e) {
    return null
  }
}

/** 只应用不落盘；非档位值一律按 1 处理，1 时清掉内联样式还给 CSS */
export function applyZoom(value) {
  const v = VALID.has(String(value)) ? Number(value) : 1
  if (typeof document !== 'undefined' && document.body) {
    document.body.style.zoom = v === 1 ? '' : String(v)
    // CSS zoom 不缩放 vh/dvh（仍按真实视口算），挂一个档位变量
    // 供布局层 calc(100dvh / var(--app-zoom, 1)) 抵消，避免留白/被裁
    document.documentElement.style.setProperty('--app-zoom', String(v))
  }
  return v
}

/** 应用 + 持久化（设置入口用） */
export function setZoom(value) {
  const v = applyZoom(value)
  try {
    localStorage.setItem(ZOOM_KEY, String(v))
  } catch (e) { /* 隐私模式等存不进时静默，仅本次生效 */ }
  return v
}

/** 启动初始化：有存档用存档，否则标准 */
export function initZoom() {
  return applyZoom(getStoredZoom() ?? 1)
}

export const DEFAULT_SHOW_ANSWER_KEY = 'defaultShowAnswer'

/** 读取「默认展开答案」全局开关（兼容历史 JSON 布尔值字符串） */
export function getDefaultShowAnswer() {
  try {
    return JSON.parse(localStorage.getItem(DEFAULT_SHOW_ANSWER_KEY) || 'false') === true
  } catch (e) {
    return false
  }
}

/** 写入「默认展开答案」全局开关并广播变更事件供当前题库列表即时同步 */
export function setDefaultShowAnswer(val) {
  const next = Boolean(val)
  try {
    localStorage.setItem(DEFAULT_SHOW_ANSWER_KEY, JSON.stringify(next))
  } catch (e) { /* 隐私模式等存不进时静默 */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qb:default-show-answer-change', { detail: next }))
  }
  return next
}

export const EXAM_SINGLE_VIEW_KEY = 'qb_exam_single_view'

/** 读取模拟考试 / 随机练习「逐题」单题视图偏好（默认关闭） */
export function getExamSingleView() {
  try {
    return localStorage.getItem(EXAM_SINGLE_VIEW_KEY) === '1'
  } catch (e) {
    return false
  }
}

/** 写入模拟考试 / 随机练习「逐题」单题视图偏好 */
export function setExamSingleView(val) {
  const next = Boolean(val)
  try {
    localStorage.setItem(EXAM_SINGLE_VIEW_KEY, next ? '1' : '0')
  } catch (e) { /* 隐私模式等存不进时静默 */ }
  return next
}

/** 将题号下标安全夹紧到 [0, total - 1]（空列表或非法输入回落 0） */
export function clampQuestionIndex(index, total) {
  const len = Number.isFinite(total) ? Math.floor(total) : 0
  if (len <= 0) return 0
  const n = Number.isFinite(index) ? Math.trunc(index) : 0
  return Math.min(Math.max(n, 0), len - 1)
}
