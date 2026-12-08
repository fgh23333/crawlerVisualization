import { masteryOf, masteryWeightMultiplier } from './mastery'
import { SUBJECT_CODES, SUBJECT_LABELS } from './statsAggregate'

export const RANDOM_SUBJECTS_KEY = 'qb_random_subjects'
const SUBJECT_SET = new Set(SUBJECT_CODES)

/**
 * 归一化随机练习科目选择：去重、剔除非法编码并按九科标准顺序排列。
 * 支持传入编码数组或逗号分隔字符串。
 */
export function normalizeSubjectSelection(input) {
    const raw = Array.isArray(input)
        ? input
        : (typeof input === 'string' ? input.split(',') : [])
    const picked = new Set()
    for (const item of raw) {
        if (typeof item !== 'string') continue
        const code = item.trim()
        if (SUBJECT_SET.has(code)) picked.add(code)
    }
    return SUBJECT_CODES.filter(code => picked.has(code))
}

export function sameSubjectSet(a, b) {
    const na = normalizeSubjectSelection(a)
    const nb = normalizeSubjectSelection(b)
    return na.length === nb.length && na.every((code, idx) => code === nb[idx])
}

export function getStoredRandomSubjects() {
    try {
        const raw = localStorage.getItem(RANDOM_SUBJECTS_KEY)
        if (!raw) return [...SUBJECT_CODES]
        const parsed = JSON.parse(raw)
        const normalized = normalizeSubjectSelection(parsed)
        return normalized.length > 0 ? normalized : [...SUBJECT_CODES]
    } catch {
        return [...SUBJECT_CODES]
    }
}

export function setStoredRandomSubjects(subjects) {
    const normalized = normalizeSubjectSelection(subjects)
    if (normalized.length === 0) return []
    try {
        localStorage.setItem(RANDOM_SUBJECTS_KEY, JSON.stringify(normalized))
    } catch {
        // 隐私模式或存储配额满时静默降级
    }
    return normalized
}

export function formatSubjectSummary(subjects) {
    const list = normalizeSubjectSelection(subjects)
    if (list.length === 0) return '未选科目'
    if (list.length === SUBJECT_CODES.length) return `全站 ${SUBJECT_CODES.length} 科`
    if (list.length <= 3) return list.map(code => SUBJECT_LABELS[code] || code).join('、')
    return `${list.slice(0, 2).map(code => SUBJECT_LABELS[code] || code).join('、')} 等 ${list.length} 科`
}

/**
 * Fisher-Yates shuffle algorithm
 * @param {Array} array
 * @returns {Array} Shuffled array
 */
const shuffle = (array) => {
    let currentIndex = array.length, randomIndex;
    while (currentIndex != 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [
            array[randomIndex], array[currentIndex]];
    }
    return array;
}

/**
 * 权重映射：w = (1 + ln(1 + appearCount)) × 掌握度乘子
 * appearCount 为该题在官方随机卷中的历史出现次数（爬虫去重前统计）。
 * 对数压缩：高频:未见 ≈ 8:1 封顶，长尾题仍有出场概率，
 * 且权重比例随爬取轮数稳定，不会漂移到长尾题永不出。
 * 掌握度乘子 1 + κ·(0.5 - mastery)：薄弱题加权、熟练题降权；
 * 无记录时 mastery=0.5 乘子恰为 1 —— 新用户与不传 records 的调用方
 * （旧签名）行为与历史版本完全一致。
 */
const weightOf = (q, records) => {
    const base = 1 + Math.log1p(Number(q && q.appearCount) || 1)
    return base * masteryWeightMultiplier(masteryOf(q && records ? records[q.id] : null))
}

/**
 * Efraimidis–Spirakis 加权无放回抽样：key = random^(1/w)，取最大 count 个。
 * 等价于按权重比例的无放回抽样，O(n log n)。
 */
function weightedPick(questions, count, records) {
    // 全量返回时洗牌，保证卷面顺序随机（否则超量请求会固定返回题库原序）
    if (count >= questions.length) return shuffle([...questions]);
    return questions
        .map(q => ({ q, key: Math.random() ** (1 / weightOf(q, records)) }))
        .sort((a, b) => b.key - a.key)
        .slice(0, count)
        .map(x => x.q);
}

/**
 * 通用加权抽样（无 fetch 副作用）：供自备题池的调用方复用
 * （如 ncre3 理论随机练习），权重规则与 generateQuiz 完全一致——
 * appearCount 基础权重（缺失时退化为均匀基数）× 掌握度乘子。
 */
export function weightedSample(questions, count, records = null) {
    if (!Array.isArray(questions) || questions.length === 0) return []
    if (!Number.isFinite(count) || count <= 0) return []
    return weightedPick(questions, Math.floor(count), records)
}

const resolveTargetSubjects = (subject) => {
    if (subject === 'all') return SUBJECT_CODES;
    if (Array.isArray(subject)) {
        return [...new Set(subject.filter(s => typeof s === 'string' && s.trim()).map(s => s.trim()))];
    }
    return null;
}

const randomPick = async (subject, type, count, quizOptions, records) => {
    if (!Number.isFinite(count) || count <= 0) return [];
    try {
        const { loadQuestionBank } = await import('./loadJson')
        let questions = [];
        const targetSubjects = resolveTargetSubjects(subject);
        if (targetSubjects !== null) {
            if (targetSubjects.length === 0) return [];
            // 全站/自由选科随机抽题：并行拉取所选科目对应题型并按 id 去重合并（单科失败不拖垮整卷）
            const settled = await Promise.allSettled(
                targetSubjects.map(code => loadQuestionBank(code, type))
            );
            const seen = new Set();
            settled.forEach((res, idx) => {
                if (res.status !== 'fulfilled' || !Array.isArray(res.value)) return;
                const code = targetSubjects[idx];
                for (const q of res.value) {
                    if (!q || q.id === undefined || q.id === null) continue;
                    const key = String(q.id);
                    if (seen.has(key)) continue;
                    seen.add(key);
                    questions.push(q.abbreviationSubject ? q : { ...q, abbreviationSubject: code });
                }
            });
        } else {
            questions = await loadQuestionBank(subject, type);
        }

        if (questions.length === 0) return [];

        // 均匀模式（显式 weighted === false）：原 Fisher-Yates 行为
        if (quizOptions && quizOptions.weighted === false) {
            const shuffled = shuffle([...questions]);
            if (count >= questions.length) return shuffled;
            return shuffled.slice(0, count);
        }

        // 默认：按官方抽题权重加权（叠加载入的 records 个性化乘子）
        return weightedPick(questions, count, records);
    } catch (error) {
        console.error(`Failed to load questions for ${subject} ${type}:`, error);
        return [];
    }
}

/**
 * @param {string|string[]} subject 科目名、'all' 或自定义科目编码数组
 * @param {object} options 题量 { single, multiple, blank, trueFalse }
 * @param {object} [quizOptions] { weighted: boolean }，默认 true（加权）；false 切均匀
 * @param {object|null} [records] 用户学习记录 userRecords（题 id → 记录），
 *   仅加权分支使用：掌握度低的题加权；传 null / 不传 = 新用户基线行为
 */
async function generateQuiz(subject, options, quizOptions, records = null) {
    const defaultOptions = { single: 20, multiple: 15, blank: 10, trueFalse: 15 };
    options = { ...defaultOptions, ...options };

    const [single, multiple, blank, trueFalse] = await Promise.all([
        randomPick(subject, 'singleChoice', options.single, quizOptions, records),
        randomPick(subject, 'multipleChoice', options.multiple, quizOptions, records),
        randomPick(subject, 'fillingBlank', options.blank, quizOptions, records),
        randomPick(subject, 'rightWrong', options.trueFalse, quizOptions, records)
    ]);

    return [...single, ...multiple, ...trueFalse, ...blank];
}

export default generateQuiz
