/**
 * 马原（Marx）新版练习卷组卷规格（issue #33）：
 * 学校练习系统的马原模拟卷已从旧版 60 题调整为 80 题：
 * 35 单选 + 20 多选 + 15 判断 + 10 填空，每题 0.5 分，满分 40 分。
 * 卷面大致 40% 新题 + 60% 老题，且同一题型内新题排在前面、老题排在后面。
 *
 * 数据侧：R2 的 cura/Marx_N.json 仍由爬虫仓库按旧 60 题规格生成，
 * 因此前端直接从马原题库（rewrite/Marx_<type>.json）按上述结构与新老配比即时组卷。
 */

// 新版马原卷各题型题量
export const MARX_PAPER_STRUCTURE = {
    singleChoice: 35,
    multipleChoice: 20,
    rightWrong: 15,
    fillingBlank: 10,
}
export const MARX_PAPER_TYPES = ['singleChoice', 'multipleChoice', 'rightWrong', 'fillingBlank']
export const MARX_PAPER_TOTAL = 80
// 每题分值 / 卷面满分
export const MARX_PAPER_SCALE = { perQuestion: 0.5, total: 40 }
// 新题占比（约 40% 新题 + 60% 老题）
export const MARX_NEW_RATIO = 0.4

// 老题库（2026-06-01 R2 快照回填）的统一首收日期；晚于该日期收录的题视为新题
export const LEGACY_COLLECTED_AT = '2026-06-01'

/**
 * 判定一道题是否为新题：collectedAt（首次收录日期）晚于老题库回填基准日期。
 * 缺少 collectedAt 的旧数据按老题处理。
 */
export function isNewQuestion(question) {
    const collectedAt = question && question.collectedAt
    return typeof collectedAt === 'string' && collectedAt !== '' && collectedAt > LEGACY_COLLECTED_AT
}

/**
 * 当前题库能组出多少套新版马原卷：
 * 取各题型池内（可整分）套数的最小值。
 */
export function countMarxPapers(banks) {
    const splits = MARX_PAPER_TYPES.map(type => {
        const pool = banks && Array.isArray(banks[type]) ? banks[type] : []
        return Math.floor(pool.length / MARX_PAPER_STRUCTURE[type])
    })
    return Math.min(...splits)
}

/**
 * 分配每套卷某题型的新题数量：
 * 目标为 round(题量 × 40%)（35→14、20→8、15→6、10→4）。
 * 新题池不够每套都达标时，先退到池内平均可得的整数下限，
 * 剩余零头再按套依次 +1 补到目标上限（例如判断新题 36 题 / 7 套 → 每套 5 题、首套 6 题）。
 */
function allocateNewCounts(count, freshSize, numPapers, ratio) {
    const target = Math.min(count, Math.round(count * ratio))
    const base = Math.min(target, Math.floor(freshSize / numPapers))
    const counts = new Array(numPapers).fill(base)
    let remaining = freshSize - base * numPapers
    if (base < target && remaining > 0) {
        for (let i = 0; i < numPapers && remaining > 0; i++) {
            const room = target - counts[i]
            if (room <= 0) continue
            const add = Math.min(room, remaining)
            counts[i] += add
            remaining -= add
        }
    }
    return counts
}

/**
 * 按新版规格组出全部马原顺序练习卷（纯函数，便于单测）。
 * @param {object} banks { singleChoice, multipleChoice, rightWrong, fillingBlank } 题池
 * @returns {Array<Array<object>>} 每套 80 题：单选 → 多选 → 判断 → 填空，题型内新题在前、老题在后
 */
export function buildMarxPapers(banks) {
    const numPapers = countMarxPapers(banks)
    if (!Number.isFinite(numPapers) || numPapers <= 0) return []

    const segmentsByType = {}
    for (const type of MARX_PAPER_TYPES) {
        const pool = Array.isArray(banks[type]) ? banks[type] : []
        const fresh = pool.filter(isNewQuestion)
        const legacy = pool.filter(q => !isNewQuestion(q))
        const count = MARX_PAPER_STRUCTURE[type]
        const newCounts = allocateNewCounts(count, fresh.length, numPapers, MARX_NEW_RATIO)

        const freshCursor = { i: 0 }
        const legacyCursor = { i: 0 }
        const takeFresh = (n) => {
            const s = fresh.slice(freshCursor.i, freshCursor.i + n)
            freshCursor.i += s.length
            return s
        }
        const takeLegacy = (n) => {
            const s = legacy.slice(legacyCursor.i, legacyCursor.i + n)
            legacyCursor.i += s.length
            return s
        }

        const segments = []
        for (let i = 0; i < numPapers; i++) {
            const freshSlice = takeFresh(newCounts[i])
            const legacySlice = takeLegacy(count - freshSlice.length)
            const segment = [...freshSlice, ...legacySlice]
            // 老题池不足时的兜底：继续依次从老题 / 新题剩余池补齐
            if (segment.length < count) segment.push(...takeLegacy(count - segment.length))
            if (segment.length < count) segment.push(...takeFresh(count - segment.length))
            segments.push(segment)
        }
        segmentsByType[type] = segments
    }

    const papers = []
    for (let i = 0; i < numPapers; i++) {
        const paper = []
        for (const type of MARX_PAPER_TYPES) paper.push(...segmentsByType[type][i])
        papers.push(paper)
    }
    return papers
}

/**
 * 拉取马原四题型题库并组卷（顺序练习用）。
 * 题目来自 loadQuestionBank 缓存链路，不额外请求 cura 目录。
 */
export async function loadMarxPapers() {
    const { loadQuestionBank } = await import('./loadJson')
    const results = await Promise.all(
        MARX_PAPER_TYPES.map(type => loadQuestionBank('Marx', type))
    )
    const banks = {}
    MARX_PAPER_TYPES.forEach((type, idx) => { banks[type] = results[idx] || [] })
    return buildMarxPapers(banks)
}

/**
 * 试卷按分制计分（正确题数 × 每题分值，保留 1 位小数）。
 */
export function pointsOnPaper(correct, scale = MARX_PAPER_SCALE) {
    const c = Number(correct)
    const per = Number(scale && scale.perQuestion)
    if (!Number.isFinite(c) || !Number.isFinite(per) || c < 0 || per <= 0) return null
    return Math.round(c * per * 10) / 10
}
