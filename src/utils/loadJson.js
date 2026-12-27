/**
 * 运行时 JSON 数据加载器
 * 从 Cloudflare R2 拉取题库数据，带缓存 + 版本检查
 *
 * 环境变量:
 *   VITE_DATA_URL - R2 数据源地址（如 https://data.example.com）
 *                   未配置时回退到本地 /src/assets/ 的静态导入
 *
 * 存储策略：
 *   优先使用 Cache API（qb-bank-cache-v1），与 localStorage 的 5MB 配额彻底隔离，
 *   避免题库大 JSON 挤占错题/收藏/断点续刷空间；Cache API 不可用时自动降级 localStorage，
 *   命中旧版 localStorage 缓存时自动迁移进 Cache API 并释放原键。
 */

const DATA_URL = import.meta.env.VITE_DATA_URL || ''
const CACHE_PREFIX = 'qb_'
// fetchJson 路径一律以 '/' 开头，替换非字母数字后键名均为 'qb__...'，仅清理数据缓存，保留用户偏好
const DATA_CACHE_PREFIX = 'qb__'
const VERSION_KEY = 'qb_version'
export const BANK_CACHE_NAME = 'qb-bank-cache-v1'
const CACHE_ORIGIN = 'https://qb-cache.local'

function cacheRequestKey(path) {
  return `${CACHE_ORIGIN}${path}`
}

async function openBankCache() {
  if (typeof caches === 'undefined' || typeof caches.open !== 'function') return null
  try {
    return await caches.open(BANK_CACHE_NAME)
  } catch {
    return null
  }
}

// ======================== 版本检查 ========================

let versionPromise = null

function ensureVersionChecked() {
  if (!DATA_URL) return Promise.resolve()
  if (versionPromise) return versionPromise

  versionPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null
    try {
      const res = await fetch(`${DATA_URL}/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {})
      })
      if (!res.ok) return
      const { version } = await res.json()
      const old = localStorage.getItem(VERSION_KEY)
      if (version && version !== old) {
        // 数据版本变了，清掉旧题库缓存
        await clearDataCache()
        localStorage.setItem(VERSION_KEY, version)
      }
    } catch {
      // 网络异常或超时时静默跳过，继续使用现有缓存
    } finally {
      if (timer) clearTimeout(timer)
    }
  })()

  return versionPromise
}

async function clearDataCache() {
  const keys = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k?.startsWith(DATA_CACHE_PREFIX)) keys.push(k)
  }
  keys.forEach(k => localStorage.removeItem(k))
  if (typeof caches !== 'undefined' && typeof caches.delete === 'function') {
    try {
      await caches.delete(BANK_CACHE_NAME)
    } catch { /* 静默 */ }
  }
}

// 启动时后台预热版本检查
ensureVersionChecked()

// ======================== 数据加载 ========================

async function fetchJson(path) {
  // 首次读缓存前等待版本校验完成，避免首屏误命中已过期的本地题库缓存
  await ensureVersionChecked()
  const url = DATA_URL ? `${DATA_URL}${path}` : path
  const cacheKey = CACHE_PREFIX + path.replace(/[^a-zA-Z0-9]/g, '_')
  const cache = await openBankCache()
  const reqKey = cacheRequestKey(path)

  // 1a. 优先读 Cache API
  if (cache) {
    try {
      const hit = await cache.match(reqKey)
      if (hit) {
        return await hit.json()
      }
    } catch {
      try { await cache.delete(reqKey) } catch { /* 静默 */ }
    }
  }

  // 1b. 兼容旧版 localStorage 缓存（若 Cache API 可用则顺手迁移并释放 5MB 配额）
  const cached = localStorage.getItem(cacheKey)
  if (cached) {
    try {
      const parsed = JSON.parse(cached)
      if (cache) {
        try {
          await cache.put(reqKey, new Response(cached, { headers: { 'Content-Type': 'application/json' } }))
          localStorage.removeItem(cacheKey)
        } catch { /* 迁移失败不阻断读取 */ }
      }
      return parsed
    } catch {
      // 缓存损坏，清理后走网络
      localStorage.removeItem(cacheKey)
    }
  }

  // 2. 从 R2 / CDN 拉取
  const res = await fetch(url)
  if (!res.ok) throw new Error(`加载失败: ${path} (${res.status})`)
  const data = await res.json()

  // 3. 写入缓存（优先 Cache API，不可用时回退 localStorage）
  if (cache) {
    try {
      await cache.put(reqKey, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }))
      localStorage.removeItem(cacheKey)
    } catch { /* 静默放弃 */ }
  } else {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(data))
    } catch {
      // localStorage 满了，清旧数据重试
      await clearDataCache()
      try { localStorage.setItem(cacheKey, JSON.stringify(data)) } catch { /* 放弃缓存 */ }
    }
  }

  return data
}

// ======================== 高频标记 ========================

/**
 * 按池内相对分位标记高频题（appearCount 为官方随机卷抽题权重，随数据热更新）。
 * 阈值 = max(10, p85)：绝对计数会随爬取轮数增长，池内分位才稳定。
 * 带权重的样本不足 20 题时（旧数据尚未打标）全部不标记。
 * 只在加载时计算，不写入缓存。
 */
function markHighFreq(questions) {
  if (!Array.isArray(questions) || questions.length === 0) return questions

  const counts = questions.map(q => Number(q && q.appearCount) || 0).filter(c => c > 0)
  if (counts.length < 20) {
    questions.forEach(q => { if (q) q.isHighFreq = false })
    return questions
  }
  counts.sort((a, b) => a - b)
  const p85 = counts[Math.floor(counts.length * 0.85)]
  const threshold = Math.max(10, p85)
  questions.forEach(q => { if (q) q.isHighFreq = (Number(q.appearCount) || 0) >= threshold })
  return questions
}

// ======================== 导出（保持原有接口不变） ========================

/**
 * 加载题库数据
 * @param {string} lesson - 科目名（如 'Marx'）
 * @param {string} type   - 题型（singleChoice / multipleChoice / rightWrong / fillingBlank / subject）
 */
export async function loadQuestionBank(lesson, type) {
  return markHighFreq(await fetchJson(`/rewrite/${lesson}_${type}.json`))
}

/**
 * 加载考试卷数据
 * @param {string} lesson - 科目名
 * @param {string} id     - 试卷编号
 */
export async function loadExamPaper(lesson, id) {
  return fetchJson(`/cura/${lesson}_${id}.json`)
}
