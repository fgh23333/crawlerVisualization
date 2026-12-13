<template>
  <div id="questionCard" :class="{ 'is-single-mode': singleViewMode }">
    <div v-if="loading" class="loading-wrapper">
      <div class="loading-spinner"></div>
      <span class="loading-text">加载中...</span>
    </div>
    <div v-else-if="list == ''">暂无数据</div>
    <div v-else class="qc-body">
      <div class="header">
        <div class="breadCrumb">
          <template v-if="subjectShow.includes(lesson) && !onSearch">
            <span class="crumb-text">{{ subjectList[lesson] }} - {{ questionType[type] }} - 共{{ list.length }}题</span>
            <span class="progress-chip" v-if="progressInfo">已刷 {{ progressInfo.done }}/{{ progressInfo.total }} 题<template
                v-if="progressInfo.acc !== null"> · 正确率 {{ Math.round(progressInfo.acc * 100) }}%</template></span>
          </template>
          <template v-else-if="subjectShow.includes(lesson) && onSearch">
            <span class="crumb-text">{{ subjectList[lesson] }} - {{ questionType[type] }} - 搜索结果共{{ showList.length }}题</span>
          </template>
          <template v-else-if="!onSearch">
            <span class="count">共{{ showList.length }}题</span>
            <span class="subjectSelector">
              <el-select v-model="subjectFocus" collapse-tags multiple placeholder="请选择" :teleported="false">
                <el-option v-for="(subjectOpt, i) in subjectOpts" :key="i" :label="subjectOpt.label"
                  :value="subjectOpt.value">
                </el-option>
              </el-select>
            </span>
          </template>
          <template v-else>
            <span class="crumb-text">搜索结果共{{ showList.length }}题</span>
          </template>
        </div>
        <div class="rightplace">
          <!--          知识点筛选：按教材章节主题刷题（标签文件缺失时不显示）-->
          <el-select v-if="knowledgeOpts.length" v-model="knowledgeFilter" class="answer-filter" size="small" multiple
            collapse-tags collapse-tags-tooltip clearable placeholder="知识点" style="width: 170px" :teleported="false">
            <el-option v-for="opt in knowledgeOpts" :key="opt.value" :label="opt.label" :value="opt.value" :title="opt.desc" />
          </el-select>
          <!--          背题模式：按标准答案筛选（判断/单选/多选页显示，总题库与收藏夹隐藏）-->
          <el-select v-if="answerOptions.length" v-model="answerFilter" class="answer-filter" size="small" clearable
            placeholder="背题筛选" style="width: 118px" :teleported="false">
            <el-option v-for="opt in answerOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
          <!--          一键显示/隐藏答案开关-->
          <el-switch v-model="showAllAnswers" active-text="全部答案" inactive-text="" active-color="#6C5DD3"
            title="一键展开/收起本页全部答案" class="practice-switch" v-if="!practiceMode">
          </el-switch>
          <!--          练习模式开关-->
          <el-switch v-model="practiceMode" active-text="练习" inactive-text="" active-color="#6C5DD3"
            class="practice-switch">
          </el-switch>
          <!--          逐题单题模式开关-->
          <el-switch v-model="singleViewMode" active-text="逐题" inactive-text="" active-color="#6C5DD3"
            title="逐题模式：每次仅展示一题，支持上一题/下一题翻页" class="practice-switch"
            @change="onSingleViewToggle">
          </el-switch>
          <!--          搜索框：弹性伸展但永不小于 140px——字号放大（body zoom）挤压布局时不再消失-->
          <el-input class="input" placeholder="搜题（回车以搜索）" v-model="searchWord" @change="search" @input="changeInput"
            clearable>
          </el-input>
          <!--          更多功能-下拉菜单-导出pdf（teleported=false 内联渲染，规避 body zoom 下弹层坐标错位）-->
          <el-dropdown placement="bottom" class="dropdown" :teleported="false" @command="handleCommand">
            <el-button type="text" size="medium">
              <el-icon><Operation /></el-icon><span>工具</span>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="savePDF">导出PDF</el-dropdown-item>
                <el-dropdown-item command="savePDFNoAnswer">导出PDF（无答案）</el-dropdown-item>
                <el-dropdown-item command="saveWord" divided>导出Word</el-dropdown-item>
                <el-dropdown-item command="saveWordNoAnswer">导出Word（无答案）</el-dropdown-item>
                <el-dropdown-item command="saveCsv">导出Excel（CSV）</el-dropdown-item>
                <el-dropdown-item command="printPDF" divided>打印题库</el-dropdown-item>
                <el-dropdown-item command="printPDFNoAnswer">打印题库（无答案）</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>
      <div v-if="showList == '' && onSearch">
        <el-empty description="搜索结果为空"></el-empty>
      </div>
      <!-- 逐题模式：每次只渲染当前 1 题 + 进度条与上下题翻页栏 -->
      <template v-if="singleViewMode && showList.length > 0">
        <div class="single-nav-top">
          <div class="single-progress-info">
            <span class="single-counter">第 <strong>{{ activeSingleIndex + 1 }}</strong> / {{ showList.length }} 题</span>
            <div class="single-progress-track">
              <div class="single-progress-fill" :style="{ width: singleProgressPct }"></div>
            </div>
          </div>
          <div class="single-jump">
            <span>跳至</span>
            <el-input v-model="jumpPageInput" size="small" class="jump-input" placeholder="题号"
              @keyup.enter="jumpToSingleQuestion" />
            <el-button size="small" plain @click="jumpToSingleQuestion">跳转</el-button>
          </div>
        </div>

        <div class="questionCover single-card-wrap" :id="'qcard-' + activeSingleIndex">
          <QuestionItem
            :key="(activeSingleQuestion.id ?? '') + '-' + activeSingleIndex"
            :question="activeSingleQuestion" :seq="activeSingleIndex + 1" :knowledgeLabel="knowledgeLabelOf(activeSingleQuestion)"
            :practice-mode="practiceMode"
            :show-answer="showAnswers[activeSingleIndex]"
            :practice-result="practiceResults[activeSingleIndex] || null"
            :practice-answer="practiceAnswers[activeSingleIndex]"
            :is-fav="isFav(activeSingleQuestion)" :is-marked="isMarked(activeSingleQuestion)"
            :is-favorites-view="$route.path === '/newHome/favorites'"
            :subject-label="abbreviationSubjectList[activeSingleQuestion.abbreviationSubject]"
            :ai-text="aiCollapsedMap[activeSingleIndex] ? '' : (aiAnalyses[activeSingleIndex] || '')"
            :ai-loading="!!aiLoadingMap[activeSingleIndex]"
            :ai-available="aiStore.isSupported"
            :practice-insight="jevInsights[activeSingleIndex] || ''"
            @toggle-answer="toggleAnswer(activeSingleIndex)"
            @toggle-fav="toggleFav(activeSingleQuestion, activeSingleIndex)"
            @toggle-mark="toggleMark(activeSingleQuestion)"
          @find-similar="findSimilar(activeSingleQuestion)"
            @submit-practice="val => submitPractice(activeSingleIndex, val)"
            @ask-ai="askAI(activeSingleQuestion, activeSingleIndex)" />
        </div>

        <div class="single-nav-bottom">
          <el-button class="nav-step-btn" :disabled="activeSingleIndex <= 0" @click="stepSingle(-1)">
            ← 上一题
          </el-button>
          <div class="single-nav-center">
            <el-button v-if="!practiceMode" size="small" plain type="primary"
              @click="toggleAnswer(activeSingleIndex)">
              {{ showAnswers[activeSingleIndex] ? '隐藏答案' : '显示答案' }}
            </el-button>
            <span class="single-hotkey-tip">快捷键：← / → 或 - / = 切题 · 0 切换答案</span>
          </div>
          <el-button type="primary" class="nav-step-btn"
            :disabled="activeSingleIndex >= showList.length - 1" @click="stepSingle(1)">
            下一题 →
          </el-button>
        </div>
      </template>
      <template v-else>
        <div class="questionCover" v-for="(item, i) in showList" :key="i" :id="'qcard-' + i"
          @mouseenter="hoveredIndex = i" @mouseleave="hoveredIndex = null">
          <QuestionItem
            :question="item" :seq="i + 1" :knowledgeLabel="knowledgeLabelOf(item)"
            :practice-mode="practiceMode"
            :show-answer="showAnswers[i]"
            :practice-result="practiceResults[i] || null"
            :practice-answer="practiceAnswers[i]"
            :is-fav="isFav(item)" :is-marked="isMarked(item)"
            :is-favorites-view="$route.path === '/newHome/favorites'"
            :subject-label="abbreviationSubjectList[item.abbreviationSubject]"
            :ai-text="aiCollapsedMap[i] ? '' : (aiAnalyses[i] || '')"
            :ai-loading="!!aiLoadingMap[i]"
            :ai-available="aiStore.isSupported"
            :practice-insight="jevInsights[i] || ''"
            @toggle-answer="toggleAnswer(i)"
            @toggle-fav="toggleFav(item, i)"
            @toggle-mark="toggleMark(item)"
          @find-similar="findSimilar(item)"
            @submit-practice="val => submitPractice(i, val)"
            @ask-ai="askAI(item, i)" />
        </div>
        <div class="bottomAlert" v-if="showList.length !== 0">--- 已经到底啦 ---</div>
      </template>
    </div>
  </div>
</template>

<script>
import { useQuestionStore } from '@/stores/question'
import { useAiStore } from '@/stores/ai'
import { loadQuestionBank } from '@/utils/loadJson'
import { searchQuestions, similarQuery } from '@/utils/searchQuestions';
import { makePdf } from "@/utils/makePdf";
import { downloadCsv, downloadWord } from "@/utils/exportQuestions";
import { ElMessage } from 'element-plus'
import QuestionItem from '@/components/QuestionItem.vue'
import { Operation } from '@element-plus/icons-vue'
import { getQuestionType, TYPE_LABEL } from '@/utils/questionType'
import { answerOptionsFor, filterByAnswer } from '@/utils/answerFilter'
import { loadKnowledge, knowledgeOptions, filterByKnowledge, knowledgeNamesOf } from '@/utils/knowledge'
import { listProgress } from '@/utils/statsAggregate'
import { buildQuestionAnalysisPrompt } from '@/utils/builtinAI'
import { sortWrongByDue, clampTimeMs, PRACTICE_TIME_MAX_MS } from '@/utils/mastery'
import { isJevEnabled, askDecisions, buildWrongAnswerAnalysis, ERROR_CAUSE_LABELS } from '@/utils/jev'
import { getDefaultShowAnswer, clampQuestionIndex } from '@/utils/uiPrefs'

export default {
  components: { QuestionItem, Operation },
  setup() {
    return { store: useQuestionStore(), aiStore: useAiStore() }
  },
  data() {
    return {
      loading: false,
      showAnswers: [],
      hoveredIndex: null,  // 鼠标当前悬浮的题目序号，用于快捷键显示答案
      currentIndex: -1,  // 键盘导航定位的题目序号（滚动到顶端的那道），用于 -/=/0 快捷键
      defaultShowAnswer: false,
      subjectFocus: [],
      searchWord: "",  //搜索框内容
      list: [], //这个是此题库所有的题目列表
      showList: [],  //这个是渲染在页面上的题目列表
      onSearch: false,  //值为true表示显示搜索结果
      options: ['A', 'B', 'C', 'D', 'E'],
      practiceMode: false,
      singleViewMode: false,
      currentCardIdx: 0,
      jumpPageInput: '',
      practiceAnswers: {},  // { index: answer }
      practiceResults: {},  // { index: { isCorrect, userAnswer } }
      answerFilter: '',  // 背题模式：按标准答案筛选（'正确'/'错误'/选项字母），空为不过滤
      knowledge: null,   // 知识点标签数据（public/knowledge/<科目>.json），加载失败为 null 并隐藏筛选
      knowledgeFilter: [], // 所选知识点 key（多选、命中任一即保留），空为不过滤
      // 端侧 AI 剖析：按下标与会话对齐（刷新即失，历史结果走 store 的 LRU 缓存）
      aiAnalyses: {},       // { index: 剖析文本（流式回填） }
      aiLoadingMap: {},     // { index: 生成中 }
      aiCollapsedMap: {},   // { index: 已收起 }
      // Jev 错因洞察（opt-in）：答错后异步取回，fail-open 无结果即无展示
      jevInsights: {},      // { index: '错因：概念混淆 · 建议看讲解' }
      _saveTimer: null,
      _suppressTimer: null,
      subjectOpts: [
        {
          value: 'Marx',
          label: '马原',
        },
        {
          value: 'CMH',
          label: '近代史'
        },
        {
          value: 'Political',
          label: '思政'
        },
        {
          value: 'MaoIntro',
          label: '毛概'
        },
        {
          value: 'XiIntro',
          label: '习概'
        },
        {
          value: 'SDH',
          label: '社主史'
        },
        {
          value: 'NCH',
          label: '新中国史'
        },
        {
          value: 'CCPH',
          label: '党史'
        },
        {
          value: 'ORH',
          label: '改开史'
        },
      ],
      subjectList: {
        'Marx': '马克思主义基本原理',
        'XiIntro': '习近平新时代中国特色社会主义思想概论',
        'CMH': '中国近现代史纲要',
        'Political': '思想道德与法治',
        'MaoIntro': '毛泽东思想和中国特色社会主义理论体系概论',
        'CCPH': '中国共产党历史',
        'ORH': '改革开放史',
        'SDH': '社会主义发展史',
        'NCH': '新中国史'
      },
      questionType: {
        'subject': '总题库',
        'rightWrong': '判断题',
        'singleChoice': '单选题',
        'multipleChoice': '多选题',
        'fillingBlank': '填空题'
      },
      lesson: '',
      type: '',
      subjectShow: ['Marx', 'XiIntro', 'CMH', 'Political', 'MaoIntro', 'CCPH', 'ORH', 'SDH', 'NCH'],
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
      }
    }
  },
  props: {
    subjectOptions: {
      type: String,
      default: ''
    },
    favList: {
      type: Array,
      default: () => {
        return []
      }
    },
    selectedTypes: {
      type: Array,
      default: () => {
        return []
      }
    }
  },
  computed: {
    // 背题筛选选项：仅单一题型页展示（判断/单选/多选）；总题库、收藏夹隐藏
    knowledgeOpts() {
      if (this.$route.path === '/newHome/favorites') return []
      return knowledgeOptions(this.knowledge, this.list)
    },
    answerOptions() {
      if (this.$route.path === '/newHome/favorites') return []
      return answerOptionsFor(this.type, this.list)
    },
    // 当前题库的刷题进度（搜索态不显示，进度口径应按整库算）
    progressInfo() {
      if (!this.subjectShow.includes(this.lesson) || this.onSearch || !this.list.length) return null
      return listProgress(this.list, this.store.userRecords)
    },
    // 逐题模式当前题号（安全夹紧到有效范围）
    activeSingleIndex() {
      return clampQuestionIndex(this.currentCardIdx, this.showList.length);
    },
    activeSingleQuestion() {
      return this.showList[this.activeSingleIndex] || null;
    },
    singleProgressPct() {
      if (!this.showList.length) return '0%';
      return ((this.activeSingleIndex + 1) / this.showList.length * 100).toFixed(1) + '%';
    },
    // 开关状态始终与 showAnswers 数组同步：
    // getter — 所有答案都显示时为 true
    // setter — 批量设置所有答案的显示/隐藏
    showAllAnswers: {
      get() {
        return this.showAnswers.length > 0 && this.showAnswers.every(v => v);
      },
      set(val) {
        this.showAnswers = this.showList.map(() => val);
        this.saveViewedState();
        // 持久化开关状态，刷新后可恢复
        const storageKey = this.getAnswerStorageKey();
        if (storageKey) {
          localStorage.setItem(storageKey + '_showAll', JSON.stringify(val));
        }
        this.debouncedSaveSession();
      }
    }
  },
  mounted() {
    this.defaultShowAnswer = getDefaultShowAnswer();
    // 初始化所有题目的显示状态
    this.initShowAnswers();
    // 快捷键：q 切换鼠标悬浮题目答案；- 上一题 / = 下一题 / 0 切换当前题答案（右手单手操作）
    window.addEventListener('keydown', this.handleHotkey);
    window.addEventListener('qb:default-show-answer-change', this.onDefaultShowAnswerChange);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.handleHotkey);
    window.removeEventListener('qb:default-show-answer-change', this.onDefaultShowAnswerChange);
    if (this._suppressTimer) clearTimeout(this._suppressTimer);
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this.aiStore.abortTask();  // 离开页面前中断进行中的剖析任务
    this.saveSession();
  },
  async created() {
    this.lesson = this.$route.params.lesson;
    this.type = this.$route.params.type;
    if (this.$route.path == "/newHome/favorites") {
      this.list = this.favList
    } else {
      this.loading = true;
      try {
        this.list = await loadQuestionBank(this.lesson, this.type);
      } catch (e) {
        this.list = [];
      }
      this.loading = false;
    }
    this.showList = [...this.list]
    this.searchWord = ""
    this.onSearch = false
    this.initShowAnswers();
    this.resetPracticeClock();
    this.restoreSession();
  },
  watch: {
    subjectOptions: {
      handler(newValue, oldValue) {
        if (this.$route.path == '/newHome/favorites') {
          switch (newValue) {
            case 'all':
              this.list = this.getMergedFavoriteList()
              this.showList = [...this.list]
              break
            case 'favorites':
              this.list = this.store.likeList
              this.showList = [...this.list]
              break
            case 'wrong':
              // 到期错题置顶（切入时排序一次；实时重排会打乱按下标键控的练习会话）
              this.list = sortWrongByDue(this.store.wrongQuestions, this.store.userRecords)
              this.showList = [...this.list]
              break
            default:
              return
          }
          this.currentCardIdx = 0;
          this.initShowAnswers();
        }
      }
    },
    favList: {
      handler(newValue) {
        if (this.$route.path == "/newHome/favorites") {
          this.showList = newValue
          this.initShowAnswers();
        }
      }
    },
    '$route': async function (to, from) {
      this.lesson = to.params.lesson;
      this.type = to.params.type;
      if (this.$route.path == "/newHome/favorites") {
        return
      } else {
        this.loading = true;
        try {
            this.list = await loadQuestionBank(this.lesson, this.type);
        } catch (e) {
            this.list = [];
        }
        this.loading = false;
      }
      this.showList = [...this.list]
      this.searchWord = ""
      this.onSearch = false
      this.answerFilter = ""
      this.knowledgeFilter = []
      this.currentCardIdx = 0
      this.practiceAnswers = {}
      this.practiceResults = {}
      // 切换题库时中止旧任务并清空剖析状态（下标与旧列表的对应关系已失效）
      this.aiStore.abortTask();
      this.aiAnalyses = {}
      this.aiLoadingMap = {}
      this.aiCollapsedMap = {}
      this.jevInsights = {}
      this.initShowAnswers();
      this.restoreSession();
    },
    // 监听题型筛选
    selectedTypes: {
      handler(newValue) {
        if (Array.isArray(newValue)) {
          if (!this._restoringSession) this.currentCardIdx = 0;
          this.updateShowList();
          this.debouncedSaveSession();
        }
      },
      deep: true,
    },
    // 监听科目筛选
    subjectFocus: {
      handler(newValue) {
        if (Array.isArray(newValue)) {
          if (!this._restoringSession) this.currentCardIdx = 0;
          this.updateShowList();
          this.debouncedSaveSession();
        }
      },
      deep: true,
    },
    // 监听知识点筛选：与答案筛选、搜索共用重建路径
    knowledgeFilter: {
      handler() {
        if (!this._restoringSession) this.currentCardIdx = 0;
        if (this.onSearch) {
          this.search();
        } else {
          this.updateShowList();
        }
        this.debouncedSaveSession();
      },
      deep: true,
    },
    // 科目变化时加载该科知识点标签（静态文件，失败静默降级）
    lesson: {
      immediate: true,
      handler(l) { this.loadKnowledgeFor(l); }
    },
    // 监听背题答案筛选：与搜索/筛选共用重建路径
    answerFilter() {
      if (!this._restoringSession) this.currentCardIdx = 0;
      if (this.onSearch) {
        this.search();
      } else {
        this.updateShowList();
      }
      this.debouncedSaveSession();
    },
    // 监听练习模式切换
    practiceMode(val) {
      this.practiceAnswers = {};
      this.practiceResults = {};
      this.aiAnalyses = {};
      this.aiLoadingMap = {};
      this.aiCollapsedMap = {};
      this.jevInsights = {};
      this.resetPracticeClock();
      this.debouncedSaveSession();
    },
    // 列表重建/变动时重置练习计时起点（搜索、筛选、切 tab、取消收藏等路径统一收口）
    showList: {
      handler() {
        this.resetPracticeClock();
      },
      deep: true
    },
    practiceAnswers: {
      handler() { this.debouncedSaveSession(); },
      deep: true
    },
    practiceResults: {
      handler() { this.debouncedSaveSession(); },
      deep: true
    },
  },
  methods: {
    // 练习计时近似：相邻两次提交的间隔（非响应式实例属性，不进 data）
    resetPracticeClock() {
      this._practiceStartTs = Date.now();
    },
    initShowAnswers() {
      // 列表重建时，键盘导航定位回到未定位状态
      this.currentIndex = -1;
      // Try to restore from localStorage
      const storageKey = this.getAnswerStorageKey();
      let saved = {};
      if (storageKey) {
        try {
          saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
        } catch (e) { /* ignore */ }
      }
      // 优先检查"全部显示"标记
      const showAll = storageKey && localStorage.getItem(storageKey + '_showAll') === 'true';
      if (showAll) {
        this.showAnswers = this.showList.map(() => true);
      } else {
        this.showAnswers = this.showList.map((item, idx) => {
          if (saved[item.id]) return true;
          return this.defaultShowAnswer;
        });
      }
    },
    // ======================== 端侧 AI 深度剖析（Beta） ========================
    // 完全依赖本地模型，不做任何远端兜底；环境不支持时入口整个不渲染
    // （isSupported 含 after-download/downloading：首次使用由 create() 自动触发
    //   权重下载，进度经侧边栏角标与自检弹窗实时展示）
    async askAI(item, i) {
      // 生成中：再次点击即停止（保留已生成的半截内容）
      if (this.aiLoadingMap[i]) {
        this.aiStore.abortTask();
        return;
      }
      // 已生成：收起 / 展开
      if (this.aiAnalyses[i]) {
        this.aiCollapsedMap[i] = !this.aiCollapsedMap[i];
        return;
      }
      // 防御兜底：按钮仅在支持环境下渲染，正常到不了这里
      if (!this.aiStore.isSupported) return;
      // 练习模式下剖析内容含用户作答点评 → 缓存键带作答后缀，不同作答各自缓存
      const userAnswer = this.practiceMode ? this.practiceAnswers[i] : null;
      const cacheKey = userAnswer ? `${item.id}@${userAnswer}` : item.id;
      // 历史剖析缓存命中：直接展示（越用越快，免重复推理）
      const cached = this.aiStore.getCachedAnalysis(cacheKey);
      if (cached) {
        this.aiAnalyses[i] = cached;
        this.aiCollapsedMap[i] = false;
        return;
      }

      const typeLabel = TYPE_LABEL[getQuestionType(item)];
      const subjectLabel = this.abbreviationSubjectList[item.abbreviationSubject] || item.abbreviationSubject;
      const prompt = buildQuestionAnalysisPrompt(item, { typeLabel, subjectLabel, userAnswer });

      this.aiLoadingMap[i] = true;
      this.aiCollapsedMap[i] = false;
      this.aiAnalyses[i] = '';
      try {
        const { text, aborted } = await this.aiStore.runTask(prompt, {
          onDelta: (_chunk, full) => { this.aiAnalyses[i] = full; }
        });
        if (aborted) {
          // 中止：保留流式已回填的内容；若一字未出则回退为未剖析状态
          if (!this.aiAnalyses[i]) delete this.aiAnalyses[i];
        } else {
          this.aiAnalyses[i] = text;
          this.aiStore.recordAnalysis(cacheKey, text);       // 写入 LRU 缓存（键含作答后缀）
          this.aiStore.recordSubjectFocus(item.abbreviationSubject);  // 更新个性化画像
        }
      } catch (e) {
        delete this.aiAnalyses[i];
        ElMessage.error(e?.message || '端侧 AI 生成失败');
      } finally {
        this.aiLoadingMap[i] = false;
      }
    },

    getAnswerStorageKey() {
      if (this.$route.path === '/newHome/favorites') return 'viewed_favorites';
      const lesson = this.$route.params.lesson;
      const type = this.$route.params.type;
      if (lesson && type) return `viewed_${lesson}_${type}`;
      return null;
    },
    getSessionKey() {
      if (this.$route.path === '/newHome/favorites') return 'session_favorites';
      const lesson = this.$route.params.lesson;
      const type = this.$route.params.type;
      if (lesson && type) return `session_${lesson}_${type}`;
      return null;
    },
    saveSession() {
      const key = this.getSessionKey();
      if (!key) return;
      const payload = {
        subjectFocus: this.subjectFocus,
        searchWord: this.searchWord,
        onSearch: this.onSearch,
        answerFilter: this.answerFilter,
        knowledgeFilter: this.knowledgeFilter,
        practiceMode: this.practiceMode,
        singleViewMode: this.singleViewMode,
        currentCardIdx: this.activeSingleIndex,
        practiceAnswers: this.practiceAnswers,
        practiceResults: this.practiceResults,
        showAllAnswers: this.showAllAnswers,
        scrollY: window.scrollY,
        ts: Date.now()
      };
      localStorage.setItem(key, JSON.stringify(payload));
    },
    debouncedSaveSession() {
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this.saveSession(), 300);
    },
    restoreSession() {
      const key = this.getSessionKey();
      if (!key) return;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      try {
        this._restoringSession = true;
        const s = JSON.parse(raw);
        if (s.subjectFocus) this.subjectFocus = s.subjectFocus;
        if (s.answerFilter) this.answerFilter = s.answerFilter;
        if (Array.isArray(s.knowledgeFilter)) this.knowledgeFilter = s.knowledgeFilter;
        if (s.searchWord) {
          this.searchWord = s.searchWord;
          this.onSearch = s.onSearch || false;
          if (this.searchWord) {
            let found = searchQuestions(this.list, this.searchWord);
            // 恢复时同样叠加背题筛选，保证与离开前的列表一致
            found = this.answerFilter ? filterByAnswer(found, this.answerFilter, this.type) : found;
            found = filterByKnowledge(found, this.knowledge, this.knowledgeFilter);
            this.showList = found;
          }
        }
        if (typeof s.practiceMode === 'boolean') this.practiceMode = s.practiceMode;
        if (typeof s.singleViewMode === 'boolean') this.singleViewMode = s.singleViewMode;
        if (Number.isFinite(s.currentCardIdx)) this.currentCardIdx = Math.max(0, Math.trunc(s.currentCardIdx));
        if (s.practiceAnswers) this.practiceAnswers = s.practiceAnswers;
        if (s.practiceResults) this.practiceResults = s.practiceResults;
        if (typeof s.showAllAnswers === 'boolean') {
          this.showAnswers = this.showList.map(() => s.showAllAnswers);
          this.saveViewedState();
        }
        this.$nextTick(() => {
          this._restoringSession = false;
          if (!this.singleViewMode && s.scrollY) window.scrollTo({ top: s.scrollY, behavior: 'instant' });
        });
      } catch (e) {
        this._restoringSession = false;
        // ignore corrupt session
      }
    },
    saveViewedState() {
      const storageKey = this.getAnswerStorageKey();
      if (!storageKey) return;
      const viewed = {};
      this.showList.forEach((item, idx) => {
        if (this.showAnswers[idx]) viewed[item.id] = true;
      });
      localStorage.setItem(storageKey, JSON.stringify(viewed));
    },
    // 全局「默认展开答案」开关变更时同步当前列表
    onDefaultShowAnswerChange(e) {
      const val = Boolean(e && e.detail);
      this.defaultShowAnswer = val;
      if (!this.practiceMode && this.showList.length) {
        this.showAllAnswers = val;
      }
    },
    toggleAnswer(index) {
      const newVal = !this.showAnswers[index];
      this.showAnswers.splice(index, 1, newVal);
      this.saveViewedState();
      this.debouncedSaveSession();
    },
    onSingleViewToggle(val) {
      if (val) {
        const top = this.getTopIndex();
        if (top >= 0) this.currentCardIdx = top;
      } else {
        this.$nextTick(() => {
          if (this.showList.length) this.goToQuestion(this.activeSingleIndex);
        });
      }
      this.resetPracticeClock();
      this.debouncedSaveSession();
    },
    stepSingle(delta) {
      if (!this.showList.length) return;
      this.currentCardIdx = clampQuestionIndex(this.activeSingleIndex + delta, this.showList.length);
      this.resetPracticeClock();
      this.debouncedSaveSession();
    },
    jumpToSingleQuestion() {
      if (!this.showList.length) return;
      const num = parseInt(String(this.jumpPageInput || '').trim(), 10);
      if (!Number.isFinite(num) || num < 1 || num > this.showList.length) {
        ElMessage.warning(`请输入 1 ~ ${this.showList.length} 之间的题号`);
        return;
      }
      this.currentCardIdx = num - 1;
      this.jumpPageInput = '';
      this.resetPracticeClock();
      this.debouncedSaveSession();
    },
    handleHotkey(e) {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // 逐题模式快捷键：左右箭头 / - / = 切题，0 / q 切换当前题答案
      if (this.singleViewMode) {
        if (!this.showList.length) return;
        if (e.key === 'ArrowRight' || e.key === '=') {
          e.preventDefault();
          this.stepSingle(1);
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === '-') {
          e.preventDefault();
          this.stepSingle(-1);
          return;
        }
        if (e.key === '0' || e.key === 'q' || e.key === 'Q') {
          e.preventDefault();
          this.toggleAnswer(this.activeSingleIndex);
          return;
        }
        return;
      }

      // q：切换鼠标悬浮题目的答案
      if (e.key === 'q' || e.key === 'Q') {
        if (this.hoveredIndex === null) return;
        this.toggleAnswer(this.hoveredIndex);
        return;
      }

      // 右手三连键：- 上一题 / = 下一题 / 0 切换当前题答案
      if (e.key === '-' || e.key === '=' || e.key === '0') {
        if (!this.showList.length) return;
        e.preventDefault();
        // 以页面顶端的题目为“当前题”，滚动期间保留乐观题号
        if (!this._suppressScrollSync) {
          this.currentIndex = this.getTopIndex();
        }
        if (e.key === '=') {
          this.goToQuestion(this.currentIndex + 1);
        } else if (e.key === '-') {
          this.goToQuestion(this.currentIndex < 0 ? 0 : this.currentIndex - 1);
        } else if (e.key === '0') {
          const idx = this.currentIndex < 0 ? 0 : this.currentIndex;
          this.currentIndex = idx;
          this.toggleAnswer(idx);
        }
      }
    },
    // 因为题卡有scroll-margin-top，滚动定位后当前题 top 会停在 ~16px，用 top 判断会偏到上一题。
    getTopIndex() {
      const n = this.showList.length;
      if (!n) return -1;
      const offset = 2;
      for (let i = 0; i < n; i++) {
        const el = document.getElementById('qcard-' + i);
        if (!el) continue;
        if (el.getBoundingClientRect().bottom > offset) return i;
      }
      return n - 1;
    },
    goToQuestion(index) {
      const clamped = Math.max(0, Math.min(index, this.showList.length - 1));
      this.currentIndex = clamped;
      this._suppressScrollSync = true;
      if (this._suppressTimer) clearTimeout(this._suppressTimer);
      this._suppressTimer = setTimeout(() => {
        this._suppressScrollSync = false;
      }, 500);
      this.$nextTick(() => {
        const el = document.getElementById('qcard-' + clamped);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    updateShowList(type, checked) {
      const validSelectedTypes = Array.isArray(this.selectedTypes) ? this.selectedTypes : [];
      const validSelectedSubjects = Array.isArray(this.subjectFocus) ? this.subjectFocus : [];

      // 筛选题目：题型和科目取交集
      const filteredByType = validSelectedTypes.length
        ? this.list.filter((question) => validSelectedTypes.includes(getQuestionType(question)))
        : this.list; // 若未选择题型，保留所有题型

      const filteredBySubject = validSelectedSubjects.length
        ? filteredByType.filter((question) => validSelectedSubjects.includes(question.abbreviationSubject))
        : filteredByType; // 若未选择科目，保留所有科目

      // 背题模式：按标准答案过滤（题型/科目/答案三者取交集）
      const filteredByAnswer = this.answerFilter
        ? filterByAnswer(filteredBySubject, this.answerFilter, this.type)
        : filteredBySubject;

      this.showList = [...filterByKnowledge(filteredByAnswer, this.knowledge, this.knowledgeFilter)];
      this.initShowAnswers();
    },
    // 加载知识点标签：仅思政九科列表页
    async loadKnowledgeFor(lesson) {
      this.knowledge = null;
      if (!lesson || !this.subjectShow.includes(lesson)) return;
      const data = await loadKnowledge(lesson);
      if (this.lesson === lesson) {
        this.knowledge = data;
        if (this.knowledgeFilter.length) {
          if (this.onSearch) this.search();
          else this.updateShowList();
        }
      }
    },
    knowledgeLabelOf(q) {
      return knowledgeNamesOf(q, this.knowledge).join(' · ');
    },
    // 找相似题：用该题题干（前 40 字）作为查询词走现有搜索，结果可用搜索框清除
    findSimilar(question) {
      const q = similarQuery(question);
      if (!q) return;
      this.searchWord = q;
      this.search();
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    handleCommand(e) {
      let title = "题库";

      if (this.subjectShow.includes(this.lesson) && this.onSearch) {
        title = `${this.subjectList[this.lesson]} - ${this.questionType[this.type]} - '${this.searchWord}'搜索结果共${this.showList.length}题`
      }
      if (this.subjectShow.includes(this.lesson) && !this.onSearch) {
        title = `${this.subjectList[this.lesson]} - ${this.questionType[this.type]} - 共${this.list.length}题`
      }
      if (!this.lesson && this.onSearch) {
        title = `收藏夹 - '${this.searchWord}'搜索结果共${this.showList.length}题`

      }
      if (!this.lesson && !this.onSearch) {
        title = `收藏夹-共${this.list.length}题`
      }
      if (e === "saveWord" || e === "saveWordNoAnswer" || e === "saveCsv") {
        if (!this.showList.length) {
          ElMessage.warning('当前列表为空，无可导出的题目');
          return;
        }
        if (e === "saveCsv") downloadCsv(this.showList, title);
        else downloadWord(this.showList, title, { withAnswer: e === "saveWord" });
        return;
      }
      if (e === "savePDF") {
        makePdf("save", this.showList, title, null, ElMessage);
      }
      if (e === "savePDFNoAnswer") {
        makePdf("save", this.showList, title, null, ElMessage, true);
      }
      if (e === "printPDF") {
        makePdf("print", this.showList, title, null, ElMessage);
      }
      if (e === "printPDFNoAnswer") {
        makePdf("print", this.showList, title, null, ElMessage, true);
      }
    },
    submitPractice(index, userAnswer) {
      const question = this.showList[index];
      const qType = getQuestionType(question);
      let isCorrect = false;

      if (qType === 'singleChoice' || qType === 'rightWrong') {
        isCorrect = userAnswer === question.answer;
      } else if (qType === 'multipleChoice') {
        const correctAnswers = question.answer.split('').map(a => a.trim());
        isCorrect = Array.isArray(userAnswer) &&
          userAnswer.length === correctAnswers.length &&
          correctAnswers.every(a => userAnswer.includes(a));
      } else if (qType === 'fillingBlank') {
        isCorrect = userAnswer && userAnswer.trim() === question.answer;
      }

      // 保存结果
      this.practiceResults[index] = {
        isCorrect,
        userAnswer: Array.isArray(userAnswer) ? userAnswer.join('') : (userAnswer || '')
      };

      // 作答记录统一走 store 收口：计数 + 掌握度/复习调度引擎字段 + 错题自动入本
      // 计时近似为相邻两次提交的间隔（clamp 2s~180s，挂机/跳题只影响快慢分档不影响对错主信号）
      const timeSpentMs = this._practiceStartTs
        ? clampTimeMs(Date.now() - this._practiceStartTs, PRACTICE_TIME_MAX_MS)
        : null;
      this.store.recordPractice(question, isCorrect, timeSpentMs);
      this.resetPracticeClock();

      // 方案 B 语义层（opt-in）：答错后异步问 Jev 错因与是否需要讲解。
      // 不 await —— 判分/收录等主链路已完成，结果回来才补一行展示，失败静默无感知
      if (!isCorrect && isJevEnabled()) {
        this.fetchJevInsight(index, question, qType, timeSpentMs);
      }
    },
    async fetchJevInsight(index, question, qType, timeSpentMs) {
      // 上送严格只含本题字段（state 白名单见 buildWrongAnswerAnalysis），不带任何全量画像
      const result = this.practiceResults[index] || {};
      const payload = buildWrongAnswerAnalysis({
        question: { ...question, typeLabel: TYPE_LABEL[qType] },
        userAnswer: result.userAnswer || '',
        timeSpentMs
      });
      if (!this._jevSessionId) this._jevSessionId = 'practice-' + Date.now();
      const answers = await askDecisions({
        state: payload.state,
        questions: payload.questions,
        sessionId: this._jevSessionId
      });
      // 过期防御：结果回来时列表已重建 / 该题已不处于答错态 → 丢弃
      if (!answers || this.practiceResults[index]?.isCorrect !== false) return;
      const cause = ERROR_CAUSE_LABELS[answers.error_cause?.value];
      if (!cause) return;
      const hint = answers.need_explain?.value >= 0.5 ? ' · 建议看讲解' : '';
      this.jevInsights[index] = `错因：${cause}${hint}`;
    },
    changeFlag(flagType, i) {
      // Legacy entrypoint — kept in case external code calls it. Delegates to toggleFav.
      this.toggleFav(this.showList[i], i)
    },
    isFav(question) {
      if (!question) return false
      return this.store.isFavorite(question.id)
    },
    isMarked(question) {
      if (!question) return false
      return this.store.isMarked(question.id)
    },
    toggleMark(question) {
      if (!question) return
      const nowMarked = this.store.toggleMark(question)
      ElMessage({
        message: nowMarked ? '已标记' : '已取消标记',
        type: nowMarked ? 'success' : 'info',
        duration: 1200
      })
    },
    toggleFav(question, i) {
      if (!question) return
      const nowFavorite = this.store.toggleFavorite(question)
      ElMessage({
        message: nowFavorite ? '已加入收藏夹' : '已取消收藏',
        type: nowFavorite ? 'success' : 'info',
        duration: 1200
      })
      // If we're viewing the favorites page and the user just un-favorited an item,
      // remove it from the rendered list — but only if it's no longer present in any
      // underlying list (it could still be a wrong question in 'all' mode).
      if (!nowFavorite && this.$route.path === '/newHome/favorites') {
        const stillVisible =
          this.subjectOptions === 'all' &&
          this.store.wrongQuestions.some(q => q.id === question.id)
        if (!stillVisible) {
          this.showList.splice(i, 1)
          this.list = this.list.filter(q => q.id !== question.id)
        }
      }
    },
    getMergedFavoriteList() {
      const unique = new Map();
      [...this.store.likeList, ...this.store.wrongQuestions].forEach(item => {
        unique.set(item.id, item);
      });
      return Array.from(unique.values());
    },
    changeInput() {
      if (this.searchWord === "") {
        this.updateShowList()
        this.onSearch = false
        this.currentIndex = -1
        this.currentCardIdx = 0
      }
    },
    search() {
      let temp = this.searchWord ? searchQuestions(this.list, this.searchWord) : this.list;
      // 背题筛选与搜索叠加：搜索结果之上再按答案过滤
      temp = this.answerFilter ? filterByAnswer(temp, this.answerFilter, this.type) : temp;
      temp = filterByKnowledge(temp, this.knowledge, this.knowledgeFilter);
      this.showList = [...temp]
      this.onSearch = this.searchWord === "" ? false : true
      this.currentIndex = -1
      this.currentCardIdx = 0
      this.debouncedSaveSession();
    }
  }
}
</script>

<style lang="scss">
.loading-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 60vh;
  gap: 16px;

  .loading-spinner {
    width: 36px;
    height: 36px;
    border: 3px solid #e0e0e0;
    border-top-color: #6C5DD3;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .loading-text {
    color: #8F95B2;
    font-size: 14px;
  }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s;
}

.fade-enter,
.fade-leave-to {
  opacity: 0;
}

#questionCard {
  // 头栏：flex-wrap 自适应。字号档位（body 级 CSS zoom）会放大每个控件的 px 宽度、
  // 同时压缩容器可用 CSS px，定高/定宽布局会把搜索框挤没了 —— 改为可换行 + 弹性宽度。
  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 16px;
    margin: 10px 20px;
    min-height: 68px;

    .breadCrumb {
      flex: 1 1 260px;
      min-width: 0;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 12px;
      color: #898799;
      font-size: 18px;
      font-weight: 500;
      text-align: left;
      font-family: 思源黑体;

      .crumb-text {
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .subjectSelector {
        .el-select {
          width: 240px;
        }
      }

      // 刷题进度徽标：紧跟在「科目 - 题型 - 共N题」之后
      .progress-chip {
        display: inline-block;
        padding: 2px 12px;
        border-radius: 999px;
        background: #F0F2F5;
        color: #6C5DD3;
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
        white-space: nowrap;
      }
    }

    .rightplace {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      flex: 1 1 460px;
      min-width: 0;
      margin-right: 30px;

      // 搜索框：伸展填充剩余空间，但下限 140px 保证任何档位都可用
      .input {
        flex: 1 1 160px;
        min-width: 140px;
        max-width: 300px;
      }
    }
  }

  .questionCover {
    background-color: #FFFFFF;
    padding: 14px 18px;
    margin: 15px 34px;
    border-radius: 24px;
    scroll-margin-top: 16px;  // 键盘 -/= 滚动定位时，与视口顶端留出空隙
    box-shadow: 0px -1px 8px 0px rgba(230, 232, 240, 0.9),
      -1px 0px 8px 0px rgba(230, 232, 240, 0.9),
      1px 0px 8px 0px rgba(230, 232, 240, 0.9),
      0px 1px 8px 0px rgba(230, 232, 240, 0.9);
  }

  // 逐题模式：顶部进度跳转条 + 底部上下题导航栏
  .single-nav-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin: 8px 34px 12px;
    padding: 12px 18px;
    background: #FFFFFF;
    border: 1px solid #eceaf6;
    border-radius: 16px;
    box-shadow: 0 4px 14px rgba(108, 93, 211, 0.06);

    .single-progress-info {
      flex: 1 1 220px;
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .single-counter {
      font-size: 14px;
      color: #666;
      white-space: nowrap;

      strong {
        color: #6C5DD3;
        font-size: 16px;
      }
    }

    .single-progress-track {
      flex: 1;
      height: 6px;
      border-radius: 999px;
      background: #EFEFF5;
      overflow: hidden;
      min-width: 80px;
    }

    .single-progress-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #8b7cf0, #6C5DD3);
      transition: width 0.2s ease;
    }

    .single-jump {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: #777;

      .jump-input {
        width: 68px;
      }
    }
  }

  .single-nav-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin: 14px 34px 28px;
    padding: 12px 18px;
    background: #FFFFFF;
    border: 1px solid #eceaf6;
    border-radius: 16px;
    box-shadow: 0 4px 14px rgba(108, 93, 211, 0.06);

    .nav-step-btn {
      min-width: 112px;
      border-radius: 10px;
      font-weight: 600;
    }

    .single-nav-center {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px 14px;
    }

    .single-hotkey-tip {
      font-size: 12px;
      color: #9A9CB0;
    }
  }

  .bottomAlert {
    color: #999;
    font-size: 16px;
    margin-top: 40px;
    margin-bottom: 40px;
    line-height: 40px;
    height: 40px;
  }

  .practice-switch,
  .answer-filter,
  .dropdown {
    flex-shrink: 0;
  }

  // 逐题单题全屏贴合模式：撑满视口高度，避免整页上下滚动
  &.is-single-mode {
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;

    .qc-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .header {
      flex-shrink: 0;
      margin: 8px 20px 6px;
      min-height: 52px;
    }

    .single-nav-top {
      flex-shrink: 0;
      margin: 2px 34px 10px;
      padding: 10px 18px;
    }

    .single-card-wrap {
      flex: 1;
      min-height: 0;
      margin: 0 34px;
      padding: 20px 24px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
    }

    .single-nav-bottom {
      flex-shrink: 0;
      margin: 10px 34px 14px;
      padding: 10px 18px;
    }

    @media (max-width: 767px) {
      .header {
        margin: 6px 12px 4px;
      }

      .single-nav-top {
        margin: 2px 12px 8px;
        padding: 8px 12px;
      }

      .single-card-wrap {
        margin: 0 12px;
        padding: 12px 14px;
      }

      .single-nav-bottom {
        margin: 8px 12px 12px;
        padding: 8px 12px;
      }
    }
  }

  // ── Mobile / narrow-screen responsive ──────────────────
  @media (max-width: 767px) {
    .header {
      margin: 8px 12px;
      gap: 6px 8px;

      .breadCrumb {
        flex-basis: 100%;
        font-size: 15px;

        .subjectSelector .el-select {
          width: 170px;
        }
      }

      .rightplace {
        flex-basis: 100%;
        margin-right: 0;

        .input {
          min-width: 120px;
        }
      }
    }

    .questionCover {
      margin: 10px 12px;
      padding: 10px 12px;
    }

    .single-nav-top,
    .single-nav-bottom {
      margin: 10px 12px;
      padding: 10px 12px;

      .single-hotkey-tip {
        display: none;
      }
    }
  }
}
</style>
