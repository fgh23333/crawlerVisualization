// 成绩折算：把「答对题数 / 总题数」按所选满分制折算（如 30 / 50 / 100 分制）。
// 偏好持久化到 localStorage（qb_full_score），未设置时默认 100 分。

export const FULL_SCORE_OPTIONS = [100, 50, 30]
export const DEFAULT_FULL_SCORE = 100
const KEY = 'qb_full_score'

export function getStoredFullScore() {
  try {
    const n = Number(localStorage.getItem(KEY))
    return FULL_SCORE_OPTIONS.includes(n) ? n : DEFAULT_FULL_SCORE
  } catch {
    return DEFAULT_FULL_SCORE
  }
}

export function setStoredFullScore(n) {
  if (!FULL_SCORE_OPTIONS.includes(n)) return
  try { localStorage.setItem(KEY, String(n)) } catch { /* 存储不可用时仅本会话生效 */ }
}

/** 折算分，保留 1 位小数（整数则不带小数）；total 非法返回 null */
export function scaleScore(correct, total, fullScore = DEFAULT_FULL_SCORE) {
  const c = Number(correct)
  const t = Number(total)
  if (!Number.isFinite(c) || !Number.isFinite(t) || t <= 0 || c < 0) return null
  const v = Math.round((Math.min(c, t) / t) * fullScore * 10) / 10
  return v
}
