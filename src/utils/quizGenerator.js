import { masteryOf, masteryWeightMultiplier } from './mastery'
import { SUBJECT_CODES } from './statsAggregate'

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

const randomPick = async (subject, type, count, quizOptions, records) => {
    if (!Number.isFinite(count) || count <= 0) return [];
    try {
        const { loadQuestionBank } = await import('./loadJson')
        let questions = [];
        if (subject === 'all') {
            // 全站随机抽题：并行拉取九科对应题型并按 id 去重合并（单科失败不拖垮整卷）
            const settled = await Promise.allSettled(
                SUBJECT_CODES.map(code => loadQuestionBank(code, type))
            );
            const seen = new Set();
            settled.forEach((res, idx) => {
                if (res.status !== 'fulfilled' || !Array.isArray(res.value)) return;
                const code = SUBJECT_CODES[idx];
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
 * @param {string} subject 科目名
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
