<template>
    <div id="examView" :class="{ 'is-single-mode': singleViewMode }">
        <topBar>
            <template v-slot:left>
                <div class="goBack">
                    <el-icon @click="goBack()"><ArrowLeft /></el-icon>
                </div>
            </template>
            <template v-slot:middle>
                <div class="paperTitle">
                    <span v-if="isRandomMode">随机练习</span>
                    <template v-else>
                        <span>{{ lesson }} - 试卷 {{ seq }}</span>
                        <span v-if="paperScale" class="paper-spec">{{ paperSpecText }}</span>
                    </template>
                </div>
            </template>
            <template v-slot:right>
                <div class="top-controls">
                    <el-switch v-model="autoSave" active-text="错题收录" inactive-text="" active-color="#6C5DD3">
                    </el-switch>
                    <el-switch v-model="singleViewMode" active-text="逐题" inactive-text="" active-color="#6C5DD3"
                        @change="onSingleViewChange" title="逐题模式：每次仅展示一题，支持上一题/下一题翻页">
                    </el-switch>
                    <el-switch v-if="isRandomMode" v-model="weighted" @change="onWeightedChange"
                        active-text="高频加权" inactive-text="均匀" active-color="#E8821E">
                    </el-switch>
                    <el-button v-if="isRandomMode" size="small" plain type="primary"
                        class="refresh-random-btn" :disabled="draftSubjects.length === 0"
                        :loading="refreshingRandom || loadingExam" @click="refreshRandomQuiz">
                        重新随机
                    </el-button>
                    <div class="exam-timer" :class="{ 'timer-warning': timerSeconds >= 1800 }">
                        <el-icon><Timer /></el-icon>
                        <span>{{ formattedTime }}</span>
                    </div>
                    <el-select v-if="!isRandomMode" v-model="value" :placeholder="paper" style="width: 120px;" :teleported="false">
                        <el-option v-for="item in paperOptions" :key="item.value" :label="item.label"
                            :value="item.value">
                        </el-option>
                    </el-select>
                </div>
            </template>
        </topBar>
        <!-- 随机练习科目自由选择栏：支持单科/多科/全站灵活组合 -->
        <div v-if="isRandomMode" class="random-subject-bar">
            <div class="rsb-header">
                <div class="rsb-title-wrap">
                    <span class="rsb-title">抽题科目</span>
                    <span class="rsb-count">已选 {{ draftSubjects.length }}/{{ subjectOpts.length }} 科</span>
                    <span v-if="!hasSubjectChanges" class="rsb-current">当前范围：{{ activeSubjectsSummary }}</span>
                    <span v-else class="rsb-dirty-tip">范围已调整，点击「按所选抽题」生效</span>
                </div>
                <div class="rsb-actions">
                    <el-button size="small" text @click="selectAllSubjects"
                        :disabled="draftSubjects.length === subjectOpts.length">全选</el-button>
                    <el-button size="small" text @click="invertSubjects">反选</el-button>
                    <el-button size="small" text @click="clearSubjects"
                        :disabled="draftSubjects.length === 0">清空</el-button>
                    <el-button size="small" type="primary" :plain="!hasSubjectChanges" class="rsb-apply-btn"
                        :disabled="draftSubjects.length === 0" :loading="refreshingRandom || loadingExam"
                        @click="refreshRandomQuiz">
                        {{ hasSubjectChanges ? '按所选抽题' : '重新随机' }}
                    </el-button>
                </div>
            </div>
            <div class="rsb-chips">
                <button
                    v-for="opt in subjectOpts"
                    :key="opt.code"
                    type="button"
                    class="subject-chip"
                    :class="{ active: draftSubjects.includes(opt.code) }"
                    :aria-pressed="draftSubjects.includes(opt.code)"
                    @click="toggleSubjectChip(opt.code)">
                    {{ opt.label }}
                </button>
            </div>
        </div>
        <el-row v-if="questionList.length > 0" class="exam-body">
            <el-col :xs="24" :sm="24" :md="17" :lg="18">
                <div class="grid-content">
                    <template v-if="singleViewMode">
                        <div class="exam-single-progress">
                            <div class="esp-top">
                                <span class="esp-counter">第 <strong>{{ activeSingleIndex + 1 }}</strong> / {{ questionList.length }} 题</span>
                                <span class="esp-answered">已答 {{ answeredCount }}/{{ questionList.length }}</span>
                            </div>
                            <div class="esp-track">
                                <div class="esp-fill" :style="{ width: singleProgressPct }"></div>
                            </div>
                        </div>
                        <div class="exam-single-stage">
                            <examCard :question="currentSingleQuestion"
                                :key="(currentSingleQuestion.id ?? '') + '-' + activeSingleIndex"
                                :seq="activeSingleIndex" :examStatus="examStatus" :showSubject="isRandomMode">
                            </examCard>
                        </div>
                        <div class="exam-single-nav">
                            <el-button class="nav-step-btn" :disabled="activeSingleIndex <= 0" @click="stepExamSingle(-1)">
                                ← 上一题
                            </el-button>
                            <span class="esp-hotkey-tip">快捷键：← / → 或 - / = 切题</span>
                            <el-button type="primary" class="nav-step-btn"
                                :disabled="activeSingleIndex >= questionList.length - 1" @click="stepExamSingle(1)">
                                下一题 →
                            </el-button>
                        </div>
                    </template>
                    <template v-else>
                        <div v-for="(item, i) in questionList" :key="item.id" :id="'exam-qcard-' + i">
                            <examCard :question="item" :seq="i"
                                :examStatus="examStatus" :showSubject="isRandomMode">
                            </examCard>
                        </div>
                    </template>
                </div>
            </el-col>
            <el-col :xs="24" :sm="24" :md="7" :lg="6">
                <div class="grid-content examRecord">
                    <examRecord @examStatus="disableOpts" @jump="jumpToExamQuestion" @redraw="refreshRandomQuiz"
                        :activeIndex="singleViewMode ? activeSingleIndex : -1"
                        :autoSave="autoSave" :durationSeconds="timerSeconds" :allowRedraw="isRandomMode"
                        :paperScale="paperScale"
                        :key="$route.fullPath + ':' + examRenderSeq"></examRecord>
                </div>
            </el-col>
        </el-row>
        <div v-else class="loading-placeholder">
            <el-empty :description="loadingExam ? '加载中...' : '暂无题目，请检查网络或调整抽题科目'"></el-empty>
        </div>
    </div>
</template>

<script>
import examCard from '@/components/examCard.vue'
import examRecord from '@/components/examRecord.vue';
import topBar from '@/components/topBar.vue';
import { useQuestionStore } from '@/stores/question'
import { loadExamPaper } from '@/utils/loadJson'
import { loadMarxPapers, MARX_PAPER_STRUCTURE, MARX_PAPER_TOTAL, MARX_PAPER_SCALE, MARX_NEW_RATIO } from '@/utils/marxPaper'
import { loadExamSnapshot, clearExamSnapshot, matchesSnapshot, countAnswered } from '@/utils/examSnapshot'
import { SUBJECT_CODES, SUBJECT_LABELS, formatShanghaiTime } from '@/utils/statsAggregate'
import {
    normalizeSubjectSelection,
    sameSubjectSet,
    getStoredRandomSubjects,
    setStoredRandomSubjects,
    formatSubjectSummary
} from '@/utils/quizGenerator'
import { getExamSingleView, setExamSingleView, clampQuestionIndex } from '@/utils/uiPrefs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, Timer } from '@element-plus/icons-vue'

export default {
    setup() {
        const store = useQuestionStore()
        return { store }
    },
    data() {
        return {
            questionList: [],
            paper: '',
            subjectList: {
                'Marx': {
                    name: '马克思主义基本原理',
                    // 新版马原卷 80 题规格（issue #33）：由题库动态组卷，实际套数见 loadMarxPapers
                    num: 7
                },
                'XiIntro': {
                    name: '习近平新时代中国特色社会主义思想概论',
                    num: 14
                },
                'CMH': {
                    name: '中国近现代史纲要',
                    num: 15
                },
                'Political': {
                    name: '思想道德与法治',
                    num: 13
                },
                'MaoIntro': {
                    name: '毛泽东思想和中国特色社会主义理论体系概论',
                    num: 17
                },
                'CCPH': {
                    name: '中国共产党历史',
                    num: 6
                },
                'ORH': {
                    name: '改革开放史',
                    num: 8
                },
                'SDH': {
                    name: '社会主义发展史',
                    num: 6
                },
                'NCH': {
                    name: '新中国史',
                    num: 5
                }
            },
            abbreviationSubjectList: {
                'Marx': '马原',
                'CMH': '近代史',
                'Political': '思政',
                'MaoIntro': '毛概',
                'XiIntro': '习概',
                'SDH': '社主史',
                'NCH': '新中国史',
                'CCPH': '党史',
                'ORH': '改开史'
            },
            paperOptions: [],
            lesson: '',
            seq: '',
            value: '',
            examStatus: false,
            newSubject: ['Marx', 'XiIntro', 'CMH', 'Political', 'MaoIntro'],
            autoSave: true,
            // 随机练习加权开关：默认按官方抽题权重加权（高频题更易出现），可切均匀
            weighted: localStorage.getItem('qb_weighted_quiz') !== '0',
            singleViewMode: getExamSingleView(),
            currentExamIdx: 0,
            refreshingRandom: false,
            loadingExam: false,
            examRenderSeq: 0,
            activeSubjects: [...SUBJECT_CODES],
            draftSubjects: [...SUBJECT_CODES],
            timerSeconds: 0,
            timerInterval: null
        }
    },
    components: {
        examCard,
        examRecord,
        topBar,
        ArrowLeft,
        Timer
    },
    computed: {
        subjectOpts() {
            return SUBJECT_CODES.map(code => ({
                code,
                label: SUBJECT_LABELS[code] || code
            }));
        },
        isRandomMode() {
            return this.$route.params.lesson === 'all' || String(this.$route.params.id) === 'random';
        },
        hasSubjectChanges() {
            return !sameSubjectSet(this.draftSubjects, this.activeSubjects);
        },
        activeSubjectsSummary() {
            return formatSubjectSummary(this.activeSubjects);
        },
        activeSingleIndex() {
            return clampQuestionIndex(this.currentExamIdx, this.questionList.length);
        },
        currentSingleQuestion() {
            return this.questionList[this.activeSingleIndex] || {};
        },
        answeredCount() {
            return countAnswered(this.store.answerList);
        },
        singleProgressPct() {
            if (!this.questionList.length) return '0%';
            return ((this.activeSingleIndex + 1) / this.questionList.length * 100).toFixed(1) + '%';
        },
        // 卷面满分制（issue #33）：新版马原 80 题卷每题 0.5 分、满分 40 分，
        // 顺序练习的马原卷与随机练习仅选马原一科时生效；其余路线保持按题量折算分制
        paperScale() {
            const isMarxPaper = this.isRandomMode
                ? (this.activeSubjects.length === 1 && this.activeSubjects[0] === 'Marx')
                : this.$route.params.lesson === 'Marx';
            // 旧版快照恢复的 60 题马原卷不套用新版分制
            return isMarxPaper && this.questionList.length === MARX_PAPER_TOTAL ? MARX_PAPER_SCALE : null;
        },
        paperSpecText() {
            if (!this.paperScale) return '';
            return `（${MARX_PAPER_TOTAL} 题 · 每题 ${MARX_PAPER_SCALE.perQuestion} 分 · 满分 ${MARX_PAPER_SCALE.total} 分）`;
        },
        formattedTime() {
            const h = Math.floor(this.timerSeconds / 3600);
            const m = Math.floor((this.timerSeconds % 3600) / 60);
            const s = this.timerSeconds % 60;
            if (h > 0) {
                return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            }
            return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        }
    },
    watch: {
        value: function (newval, oldval) {
            if (newval && newval !== 'random' && newval.toString() !== this.$route.params.id.toString()) {
                this.$router.push({ path: '/newHome/exam/' + this.$route.params.lesson + '/' + newval })
            }
        },
        '$route': async function (to, from) {
            if (to.fullPath === from.fullPath) return;
            await this.initExam(to);
        },
        // 作答有变即防抖落盘（意外退出可恢复最近一次未提交进度）
        'store.answerList': {
            deep: true,
            handler() {
                this.scheduleSnapshot()
            }
        }
    },
    async created() {
        await this.initExam(this.$route);
    },
    methods: {
        async getQuestion(lesson, id) {
            const paperId = id || this.$route.params.id;
            try {
                // 马原顺序练习：题库已变更为新版 80 题卷（issue #33），由题库即时按
                // 35 单选 + 20 多选 + 15 判断 + 10 填空、新老题约 4:6 的规格组卷
                if (lesson === 'Marx') {
                    const papers = Array.isArray(this._marxPapers) && this._marxPapers.length > 0
                        ? this._marxPapers
                        : await loadMarxPapers();
                    this._marxPapers = papers;
                    const idx = Math.max(0, Math.min(papers.length - 1, (parseInt(paperId, 10) || 1) - 1));
                    this.store.loadQuestionBank(papers[idx] || []);
                    return;
                }
                const data = await loadExamPaper(lesson, paperId)
                this.store.loadQuestionBank(data)
            } catch (e) {
                console.error("Failed to load question bank:", e);
                this.store.loadQuestionBank([]);
            }
        },
        goBack() {
            this.$router.go(-1)
        },
        // 顺序练习各科套卷数：马原改用新版 80 题规格，套数随题库动态计算
        // （题库加载后可组出的 80 题卷数），未加载时按 subjectList.num 占位
        paperCountOf(lesson) {
            if (lesson === 'Marx') {
                const papers = this._marxPapers;
                if (Array.isArray(papers) && papers.length > 0) return papers.length;
            }
            const subjectMeta = this.subjectList[lesson];
            return subjectMeta ? subjectMeta.num : 0;
        },
        disableOpts(status) {
            this.examStatus = status
            if (status) {
                this.stopTimer()
                // 整卷成绩落库（统计页趋势数据源）：同一张卷只记一次，initExam 复位
                if (!this._examLogged && this.store.questionBank.length > 0 && this.store.score !== null) {
                    this._examLogged = true
                    const ts = Date.now()
                    let historyLesson = this.$route.params.lesson
                    let subjects
                    if (this.isRandomMode) {
                        if (this.activeSubjects.length === 1) {
                            historyLesson = this.activeSubjects[0]
                        } else {
                            historyLesson = 'all'
                            if (this.activeSubjects.length < SUBJECT_CODES.length) {
                                subjects = [...this.activeSubjects]
                            }
                        }
                    }
                    this.store.pushExamHistory({
                        kind: 'sizheng',
                        lesson: historyLesson,
                        paperId: String(this.isRandomMode ? 'random' : this.$route.params.id),
                        ...(subjects ? { subjects } : {}),
                        score: this.store.score,
                        total: this.store.questionBank.length,
                        durationMs: this.timerSeconds * 1000,
                        ts,
                        date: formatShanghaiTime(ts) // 全站统一 UTC+8
                    })
                }
            }
        },
        toggleSubjectChip(code) {
            if (this.draftSubjects.includes(code)) {
                this.draftSubjects = this.draftSubjects.filter(c => c !== code);
            } else {
                this.draftSubjects = normalizeSubjectSelection([...this.draftSubjects, code]);
            }
        },
        selectAllSubjects() {
            this.draftSubjects = [...SUBJECT_CODES];
        },
        invertSubjects() {
            this.draftSubjects = SUBJECT_CODES.filter(c => !this.draftSubjects.includes(c));
        },
        clearSubjects() {
            this.draftSubjects = [];
        },
        resolveInitialSubjects(route, subjectsOverride) {
            if (Array.isArray(subjectsOverride) && subjectsOverride.length > 0) {
                return normalizeSubjectSelection(subjectsOverride);
            }
            const lesson = route.params.lesson;
            if (lesson !== 'all') {
                const single = normalizeSubjectSelection([lesson]);
                if (single.length > 0) return single;
            }
            const querySubjects = route.query && route.query.subjects;
            if (querySubjects !== undefined) {
                const fromQuery = normalizeSubjectSelection(
                    Array.isArray(querySubjects) ? querySubjects.join(',') : String(querySubjects)
                );
                if (fromQuery.length > 0) return fromQuery;
            }
            return getStoredRandomSubjects();
        },
        async getQuiz(subjects) {
            const list = normalizeSubjectSelection(subjects);
            if (list.length === 0) {
                this.store.loadQuestionBank([]);
                return;
            }
            const target = list.length === SUBJECT_CODES.length ? 'all' : list;
            const isMarxOnly = list.length === 1 && list[0] === 'Marx';
            const isLargeSet = list.some(s => this.newSubject.includes(s));
            const counts = isMarxOnly
                // 马原模拟卷新版 80 题规格（issue #33）：35 单选 + 20 多选 + 15 判断 + 10 填空
                ? {
                    single: MARX_PAPER_STRUCTURE.singleChoice,
                    multiple: MARX_PAPER_STRUCTURE.multipleChoice,
                    trueFalse: MARX_PAPER_STRUCTURE.rightWrong,
                    blank: MARX_PAPER_STRUCTURE.fillingBlank
                }
                : isLargeSet
                    ? { single: 20, multiple: 15, blank: 10, trueFalse: 15 }
                    : { single: 15, multiple: 15, blank: 5, trueFalse: 15 };
            // 马原单科随机组卷按约 40% 新题 + 60% 老题配比（新题排在题型内前面）
            const quizOptions = { weighted: this.weighted };
            if (isMarxOnly) quizOptions.newRatio = MARX_NEW_RATIO;
            await this.store.generateQuizAction([target, counts, quizOptions]);
        },
        onWeightedChange(val) {
            localStorage.setItem('qb_weighted_quiz', val ? '1' : '0');
            if (this.isRandomMode && this.draftSubjects.length > 0) {
                this.refreshRandomQuiz();
            }
        },
        onSingleViewChange(val) {
            this.singleViewMode = setExamSingleView(val);
            if (!val) {
                this.$nextTick(() => {
                    document.getElementById('exam-qcard-' + this.activeSingleIndex)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
            }
        },
        stepExamSingle(delta) {
            if (!this.questionList.length) return;
            this.currentExamIdx = clampQuestionIndex(this.activeSingleIndex + delta, this.questionList.length);
        },
        jumpToExamQuestion(index) {
            if (!this.questionList.length) return;
            const target = clampQuestionIndex(index, this.questionList.length);
            if (this.singleViewMode) {
                this.currentExamIdx = target;
            } else {
                document.getElementById('exam-qcard-' + target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        },
        handleExamHotkey(e) {
            if (!this.singleViewMode || !this.questionList.length) return;
            const tag = e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'ArrowRight' || e.key === '=') {
                e.preventDefault();
                this.stepExamSingle(1);
            } else if (e.key === 'ArrowLeft' || e.key === '-') {
                e.preventDefault();
                this.stepExamSingle(-1);
            }
        },
        // 随机练习一键重新随机 / 按所选科目抽题：触发即全部清空并立即重抽
        async refreshRandomQuiz() {
            const nextSubjects = normalizeSubjectSelection(this.draftSubjects);
            if (nextSubjects.length === 0) {
                ElMessage.warning('请至少选择一个科目');
                return;
            }
            if (this._snapTimer) {
                clearTimeout(this._snapTimer);
                this._snapTimer = null;
            }
            clearExamSnapshot();
            setStoredRandomSubjects(nextSubjects);
            // 兼容路由（/exam/:lesson/random）或带 ?subjects 参数时切回统一的随机练习路径
            if (this.$route.params.lesson !== 'all' || this.$route.query.subjects !== undefined) {
                this.examStatus = false;
                this.store.answerList = [];
                this.store.results = [];
                this.store.score = null;
                this.refreshingRandom = true;
                try {
                    await this.$router.replace({ path: '/newHome/exam/all/random' });
                } finally {
                    this.refreshingRandom = false;
                }
                return;
            }
            this.refreshingRandom = true;
            try {
                await this.initExam(this.$route, { skipSnapshot: true, subjectsOverride: nextSubjects });
            } finally {
                this.refreshingRandom = false;
            }
        },
        async confirmRestore(snap) {
            try {
                await ElMessageBox.confirm(
                    `检测到上次未提交的作答：已答 ${countAnswered(snap.answerList)}/${snap.questions.length} 题，保存于 ${new Date(snap.savedAt).toLocaleString('zh-CN')}。是否恢复继续作答？`,
                    '恢复作答',
                    { confirmButtonText: '恢复', cancelButtonText: '重新开始', type: 'info' }
                )
                return true
            } catch (e) {
                return false
            }
        },
        scheduleSnapshot() {
            if (this._snapTimer) clearTimeout(this._snapTimer)
            this._snapTimer = setTimeout(() => {
                this._snapTimer = null
                this.flushSnapshot()
            }, 1000)
        },
        flushSnapshot() {
            if (this._snapTimer) {
                clearTimeout(this._snapTimer)
                this._snapTimer = null
            }
            // 已提交的卷由 checkAnswer 清快照，不落新的；无卷可录时跳过
            if (this.examStatus || !this._snapMeta) return
            const extra = (this._snapMeta.paperId === 'random' || this._snapMeta.lesson === 'all')
                ? { subjects: [...this.activeSubjects] }
                : {}
            this.store.saveExamProgress(this._snapMeta.kind, this._snapMeta.lesson, this._snapMeta.paperId, this.timerSeconds, extra)
        },
        async initExam(route, { skipSnapshot = false, subjectsOverride = null } = {}) {
            const initSeq = (this._initSeq = (this._initSeq || 0) + 1);
            // 离开上一张卷（切卷 / 重进）前，先把其作答进度落盘
            if (!skipSnapshot) this.flushSnapshot()

            // Reset all exam state
            this.store.answerList = [];
            this.store.results = [];
            this.store.score = null;
            this.examStatus = false;
            this.questionList = [];
            this.loadingExam = true;
            this.currentExamIdx = 0;
            this._examLogged = false;
            this.examRenderSeq += 1;

            // Reset timer
            this.stopTimer();
            this.timerSeconds = 0;

            const lesson = route.params.lesson;
            const isRandom = lesson === 'all' || String(route.params.id) === 'random';
            const id = isRandom ? 'random' : route.params.id;

            // Sync value with route
            if (isRandom) {
                this.value = 'random';
                this.paper = '随机练习';
                this.lesson = '随机练习';
                const initialSubjects = this.resolveInitialSubjects(route, subjectsOverride);
                this.activeSubjects = initialSubjects;
                this.draftSubjects = [...initialSubjects];
            } else {
                this.value = parseInt(id);
                this.paper = '试卷' + id;
                this.lesson = this.abbreviationSubjectList[lesson] || lesson;
            }

            this.seq = id;
            // 快照元数据随卷固定：切卷/离开时路由参数已变，落盘须用本卷的
            this._snapMeta = { kind: 'sizheng', lesson, paperId: String(id) };

            // Initialize paper options for sequential mode
            this.paperOptions = [];
            if (!isRandom) {
                if (lesson === 'Marx' && !(Array.isArray(this._marxPapers) && this._marxPapers.length > 0)) {
                    try { this._marxPapers = await loadMarxPapers(); } catch (e) { console.error(e); this._marxPapers = []; }
                    if (initSeq !== this._initSeq) return;
                }
                const subjectMeta = this.subjectList[lesson];
                if (subjectMeta) {
                    for (let i = 0; i < this.paperCountOf(lesson); i++) {
                        this.paperOptions.push({
                            value: i + 1,
                            label: '试卷' + (i + 1)
                        });
                    }
                }
            }

            // 未提交作答恢复：同一张卷有快照且已有作答 → 询问是否续答
            const snap = skipSnapshot ? null : loadExamSnapshot()
            const hasExplicitQuery = Boolean(isRandom && route.query && route.query.subjects !== undefined);
            const snapSubjectsMatch = !hasExplicitQuery
                || (Array.isArray(snap?.subjects) && sameSubjectSet(snap.subjects, this.activeSubjects));
            if (snap && snapSubjectsMatch && matchesSnapshot(snap, { kind: 'sizheng', lesson, paperId: id }) && countAnswered(snap.answerList) > 0) {
                if (await this.confirmRestore(snap)) {
                    if (initSeq !== this._initSeq) return;
                    this.store.restoreExamProgress(snap)
                    this.timerSeconds = snap.elapsed
                    this.questionList = this.store.questionBank
                    if (isRandom && Array.isArray(snap.subjects)) {
                        const restored = normalizeSubjectSelection(snap.subjects);
                        if (restored.length > 0) {
                            this.activeSubjects = restored;
                            this.draftSubjects = [...restored];
                        }
                    }
                } else {
                    if (initSeq !== this._initSeq) return;
                    // 用户选择重新开始：作废旧快照，走正常取卷
                    clearExamSnapshot()
                }
            }

            // Load questions
            if (this.questionList.length === 0) {
                if (isRandom) {
                    await this.getQuiz(this.activeSubjects)
                } else {
                    await this.getQuestion(lesson, id)
                }
                if (initSeq !== this._initSeq) return;
                this.questionList = this.store.questionBank
            }

            this.loadingExam = false;
            this.startTimer();

            // Initialize results for the new question list
            if (this.questionList) {
                this.questionList.forEach(item => {
                    const temp = {
                        questionId: item.id,
                        isCorrect: null
                    }
                    this.store.results.push(temp)
                })
            }
        },
        startTimer() {
            this.timerInterval = setInterval(() => {
                this.timerSeconds++;
            }, 1000);
        },
        stopTimer() {
            if (this.timerInterval) {
                clearInterval(this.timerInterval);
                this.timerInterval = null;
            }
        }
    },
    mounted() {
        window.addEventListener('beforeunload', this.flushSnapshot)
        window.addEventListener('keydown', this.handleExamHotkey)
    },
    beforeUnmount() {
        this.stopTimer();
        // 离开考试页（返回 / 跳转）前落盘，未提交作答下次可恢复
        this.flushSnapshot();
        window.removeEventListener('beforeunload', this.flushSnapshot)
        window.removeEventListener('keydown', this.handleExamHotkey)
    }
}
</script>

<style lang="scss">
#examView {
    margin-right: 20px;

    .goBack {
        text-align: left;
        font-size: 28px;
        margin: 0 8px 0 20px;
        display: inline-flex;
        align-items: center;

        .el-icon {
            cursor: pointer;
            padding: 6px;
            border-radius: 50%;
            transition: background 0.15s;

            &:hover {
                background: rgba(108, 93, 211, 0.1);
            }
        }

        .el-icon-arrow-left {
            border: 3px solid #333;
            border-radius: 50%;
        }
    }

    .examRecord {
        position: sticky;
        top: 16px;
        margin-right: 12px;
    }

    .loading-placeholder {
        padding-top: 100px;
    }

    .top-controls {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: nowrap;
        gap: 8px 10px;
        height: 100%;
        padding: 8px 14px 8px 0;
        line-height: normal;

        .el-switch,
        .el-select {
            flex-shrink: 0;
            white-space: nowrap;
            margin-right: 0;
        }

        .refresh-random-btn {
            min-height: 32px;
            flex-shrink: 0;
            white-space: nowrap;
        }

        .exam-timer {
            background: #f0edff;
            color: #6C5DD3;
            padding: 4px 14px;
            border-radius: 20px;
            font-size: 16px;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            letter-spacing: 1px;
            white-space: nowrap;
            flex-shrink: 0;

            i {
                font-size: 18px;
            }

            &.timer-warning {
                background: #fff3f0;
                color: #FF3B3B;
            }
        }
    }

    // 随机练习科目自由选择条
    .random-subject-bar {
        background: #ffffff;
        border: 1px solid #e0dcf2;
        border-radius: 20px;
        box-shadow: 0 4px 14px rgba(108, 93, 211, 0.08);
        margin: 0 20px 8px;
        padding: 14px 18px;
        text-align: left;

        .rsb-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 8px 12px;
            margin-bottom: 10px;
        }

        .rsb-title-wrap {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px 10px;
        }

        .rsb-title {
            font-size: 15px;
            font-weight: 700;
            color: #333;
        }

        .rsb-count {
            font-size: 12px;
            font-weight: 600;
            color: #6C5DD3;
            background: #f4f2fd;
            padding: 2px 9px;
            border-radius: 999px;
        }

        .rsb-current {
            font-size: 12.5px;
            color: #7A7F96;
        }

        .rsb-dirty-tip {
            font-size: 12.5px;
            font-weight: 600;
            color: #E8821E;
        }

        .rsb-actions {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;

            .el-button + .el-button {
                margin-left: 0;
            }

            .rsb-apply-btn {
                border-radius: 10px;
                font-weight: 600;
            }
        }

        .rsb-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }

        .subject-chip {
            appearance: none;
            border: 1px solid #e4e6f0;
            background: #f5f6fa;
            color: #5f6478;
            border-radius: 999px;
            padding: 6px 14px;
            min-height: 32px;
            font-size: 13.5px;
            font-weight: 500;
            line-height: 1.2;
            cursor: pointer;
            transition: all 0.16s ease;

            &:hover {
                border-color: #b4a9ec;
                color: #6C5DD3;
                background: #f4f2fd;
            }

            &.active {
                background: #6C5DD3;
                border-color: #6C5DD3;
                color: #ffffff;
                font-weight: 600;
                box-shadow: 0 3px 10px rgba(108, 93, 211, 0.25);
            }
        }
    }

    // 逐题单题视图进度条与上下题翻页栏
    .exam-single-progress {
        background: #ffffff;
        border: 1px solid #e0dcf2;
        border-radius: 16px;
        margin: 15px 20px 10px;
        padding: 12px 18px;
        box-shadow: 0 4px 14px rgba(108, 93, 211, 0.06);

        .esp-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 8px;
            font-size: 13.5px;
            color: #666;

            strong {
                color: #6C5DD3;
                font-size: 16px;
            }
        }

        .esp-answered {
            color: #6C5DD3;
            font-weight: 600;
            background: #f4f2fd;
            padding: 2px 10px;
            border-radius: 999px;
            font-size: 12px;
        }

        .esp-track {
            height: 6px;
            border-radius: 999px;
            background: #EFEFF5;
            overflow: hidden;
        }

        .esp-fill {
            height: 100%;
            border-radius: 999px;
            background: linear-gradient(90deg, #8b7cf0, #6C5DD3);
            transition: width 0.2s ease;
        }
    }

    .exam-single-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px 16px;
        background: #ffffff;
        border: 1px solid #e0dcf2;
        border-radius: 16px;
        margin: 12px 20px 24px;
        padding: 12px 18px;
        box-shadow: 0 4px 14px rgba(108, 93, 211, 0.06);

        .nav-step-btn {
            min-width: 112px;
            border-radius: 10px;
            font-weight: 600;
        }

        .esp-hotkey-tip {
            font-size: 12px;
            color: #9A9CB0;
        }
    }

    // 顶栏改为自适应分布，给右侧控制条与计时器留足单行空间
    #topBar .el-row {
        display: flex;
        align-items: center;
        flex-wrap: nowrap;

        > .el-col:first-child {
            flex: 0 0 auto;
            max-width: none;
        }

        > .el-col:nth-child(2) {
            flex: 0 1 auto;
            max-width: none;
            min-width: 0;
        }

        > .el-col:last-child {
            flex: 1 1 auto;
            max-width: none;
            min-width: 0;
        }
    }

    #topBar .paperTitle {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        padding: 0 10px;
        font-weight: 600;

        .paper-spec {
            margin-left: 6px;
            font-size: 12px;
            font-weight: 500;
            color: #8F95B2;
        }
    }

    // 顶栏随控件换行自适应，平板/窄屏不被 60px 固定行高裁切
    #topBar .grid-content {
        height: auto;
        min-height: 60px;
    }
}

// 桌面端逐题模式：撑满视口高度，避免整页上下滚动
@media (min-width: 992px) {
    #examView.is-single-mode {
        height: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        overflow: hidden;

        #topBar {
            flex-shrink: 0;

            .el-row {
                margin-bottom: 6px;
            }
        }

        .random-subject-bar {
            flex-shrink: 0;
            margin: 0 20px 8px;
            padding: 10px 16px;

            .rsb-header {
                margin-bottom: 6px;
            }
        }

        .exam-body {
            flex: 1;
            min-height: 0;
            overflow: hidden;
            padding-bottom: 14px;

            > .el-col {
                height: 100%;
                min-height: 0;
                display: flex;
                flex-direction: column;
            }

            .grid-content:not(.examRecord) {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
            }
        }

        .exam-single-progress {
            flex-shrink: 0;
            margin: 0 20px 10px;
            padding: 10px 18px;
        }

        .exam-single-stage {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            display: flex;
            flex-direction: column;

            #examCard {
                flex: 1;
                margin: 0 20px;
                box-sizing: border-box;
            }
        }

        .exam-single-nav {
            flex-shrink: 0;
            margin: 10px 20px 0;
            padding: 10px 18px;
        }

        .examRecord {
            position: static;
            height: 100%;
            min-height: 0;
            display: flex;
            flex-direction: column;

            #examRecord {
                flex: 1;
                height: auto;
                min-height: 0;
                margin: 0;
                box-sizing: border-box;
            }
        }
    }
}

@media (max-width: 991px) {
    #examView {
        margin-right: 0;

        .random-subject-bar {
            margin: 4px 20px 8px;
            padding: 12px 14px;
        }

        .exam-single-nav .esp-hotkey-tip {
            display: none;
        }

        .goBack {
            margin: 0 12px 0 48px; // 避让移动端左上角悬浮汉堡按钮
            font-size: 26px;
        }

        #topBar .el-row {
            row-gap: 4px;
            flex-wrap: wrap;

            > .el-col:last-child {
                flex: 1 1 100%;
            }
        }

        .top-controls {
            flex-wrap: wrap;
            justify-content: flex-start;
            padding: 6px 12px;
        }

        .examRecord {
            position: static;
            margin: 0 20px 24px;
        }

        #examRecord {
            height: auto;
            max-height: none;
        }
    }
}
</style>
