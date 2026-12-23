<template>
  <div class="ncre3-category" ref="rootEl">
    <div class="page-header">
      <el-button text @click="$router.push('/ncre3')">
        <el-icon><ArrowLeft /></el-icon>
        返回首页
      </el-button>
      <h2 class="category-title">{{ categoryLabel }}</h2>
      <el-tag v-if="subKey" type="info">{{ subKey }}</el-tag>
    </div>

    <div v-if="loading" class="loading-area">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else-if="category === 'sql'" class="questions-list">
      <div v-if="restoredAnchorSeq > 1" class="ncre3-resume-bar">
        <span>已定位到上次看到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</span>
        <button type="button" class="ncre3-resume-btn" @click="scrollToTop">回到顶部</button>
      </div>
      <div
        v-for="(q, i) in questions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
        :class="{ 'is-resume-target': resumeHighlightId !== null && String(q.id) === String(resumeHighlightId) }"
      >
        <sqlAnswerCard :item="q" />
      </div>
    </div>

    <div v-else-if="category === 'java_network'" class="questions-list">
      <div v-if="restoredAnchorSeq > 1" class="ncre3-resume-bar">
        <span>已定位到上次看到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</span>
        <button type="button" class="ncre3-resume-btn" @click="scrollToTop">回到顶部</button>
      </div>
      <div
        v-for="(q, i) in questions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
        :class="{ 'is-resume-target': resumeHighlightId !== null && String(q.id) === String(resumeHighlightId) }"
      >
        <javaAnswerCard :item="q" />
      </div>
    </div>

    <div v-else-if="category === 'java_debug'" class="questions-list">
      <div v-if="restoredAnchorSeq > 1" class="ncre3-resume-bar">
        <span>已定位到上次看到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</span>
        <button type="button" class="ncre3-resume-btn" @click="scrollToTop">回到顶部</button>
      </div>
      <div
        v-for="(q, i) in questions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
        :class="{ 'is-resume-target': resumeHighlightId !== null && String(q.id) === String(resumeHighlightId) }"
      >
        <javaAnswerCard :item="q" />
      </div>
    </div>

    <div v-else-if="category === 'uml'" class="questions-list">
      <div v-if="restoredAnchorSeq > 1" class="ncre3-resume-bar">
        <span>已定位到上次看到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</span>
        <button type="button" class="ncre3-resume-btn" @click="scrollToTop">回到顶部</button>
      </div>
      <div
        v-for="(q, i) in questions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
        :class="{ 'is-resume-target': resumeHighlightId !== null && String(q.id) === String(resumeHighlightId) }"
      >
        <umlViewer :item="q" />
      </div>
    </div>

    <div v-else-if="category === 'software_testing'" class="questions-list">
      <div v-if="restoredAnchorSeq > 1" class="ncre3-resume-bar">
        <span>已定位到上次看到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</span>
        <button type="button" class="ncre3-resume-btn" @click="scrollToTop">回到顶部</button>
      </div>
      <div
        v-for="(q, i) in questions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
        :class="{ 'is-resume-target': resumeHighlightId !== null && String(q.id) === String(resumeHighlightId) }"
      >
        <testingTable :item="q" />
      </div>
    </div>

    <div v-else-if="category === 'theory'" class="questions-list">
      <div class="theory-toolbar">
        <div class="toolbar-meta">
          <span class="count">共 {{ questions.length }} 题</span>
          <span class="progress-chip" v-if="questions.length">
            已刷 {{ theoryProgress.done }}/{{ theoryProgress.total }} 题
          </span>
        </div>
        <div class="toolbar-actions">
          <el-select
            v-model="progressFilter"
            size="small"
            clearable
            placeholder="刷题状态"
            style="width: 102px"
            :teleported="false"
          >
            <el-option label="未刷" value="unseen" />
            <el-option label="已刷" value="done" />
            <el-option label="曾做错" value="wrong" />
          </el-select>
          <el-switch v-model="practiceMode" active-text="练习" inactive-text="" active-color="#6C5DD3" />
          <el-dropdown trigger="click" @command="downloadTheory" :teleported="false">
            <el-button type="primary" text size="small">
              <el-icon><Download /></el-icon>
              导出题目
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="withAnswers">导出（含答案）</el-dropdown-item>
                <el-dropdown-item command="noAnswers">导出（无答案）</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-switch v-model="showAnswers" active-text="显示答案" inactive-text="隐藏答案" active-color="#6C5DD3" v-if="!practiceMode" />
        </div>
      </div>

      <div v-if="showTheoryResumeBar" class="ncre3-resume-bar">
        <span>
          <template v-if="restoredAnchorSeq > 1">已定位到上次刷到的第 <strong>{{ restoredAnchorSeq }}</strong> 题</template>
          <template v-else-if="sessionAnsweredCount > 0">本次已作答 <strong>{{ sessionAnsweredCount }}</strong> 题</template>
          <template v-else>刷题进度定位</template>
        </span>
        <div class="resume-bar-actions">
          <button v-if="firstUnansweredIndex >= 0 && (visibleDoneCount > 0 || firstUnansweredIndex > 0)" type="button" class="ncre3-resume-btn primary" @click="jumpToFirstUnanswered">
            跳到首个未刷 (#{{ firstUnansweredIndex + 1 }})
          </button>
          <button v-if="restoredAnchorSeq > 1 || anchorSeq > 1" type="button" class="ncre3-resume-btn" @click="scrollToTop">
            回到顶部
          </button>
          <button v-if="sessionAnsweredCount > 0" type="button" class="ncre3-resume-btn danger" @click="resetTheoryPractice">
            重置作答
          </button>
        </div>
      </div>

      <div v-if="displayedQuestions.length === 0 && questions.length > 0" class="empty-filter-area">
        <el-empty description="当前筛选条件下暂无题目">
          <el-button type="primary" size="small" @click="progressFilter = ''">显示全部题目</el-button>
        </el-empty>
      </div>

      <div
        v-for="(q, i) in displayedQuestions"
        :key="q.id"
        :id="'ncre3-q-' + i"
        class="ncre3-item-wrap"
      >
        <theoryCard
          :question="q"
          :index="i"
          :showAnswer="showAnswers"
          :practiceMode="practiceMode"
          :practiceResult="practiceResults[String(q.id)] || null"
          :practiceAnswer="practiceAnswers[String(q.id)] ?? null"
          :record="store.userRecords[String(q.id)] || null"
          :isResumeTarget="resumeHighlightId !== null && String(q.id) === String(resumeHighlightId)"
          @submit-practice="handleTheoryPractice"
        />
      </div>
    </div>

    <div v-else class="empty-area">
      <el-empty description="未知分类" />
    </div>

    <div v-if="!loading && questions.length" class="bottom-hint">--- 已经到底啦 ---</div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, Download } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { loadNcre3Data } from '@/utils/ncre3Loader'
import { useNcre3Store } from '@/stores/ncre3'
import {
  SESSION_SCHEMA_VERSION,
  readStorageJson,
  writeStorageJson,
  getNcre3SessionKey,
  normalizePracticeState,
  filterByProgress,
  findFirstUnansweredIndex,
  countDoneInList,
  resolveAnchorIndex,
  recordStudyFootprint,
  findScrollContainer,
  getContainerScrollTop,
  setContainerScrollTop,
  attachScrollListener,
  getTopVisibleIndex,
} from '@/utils/studyProgress'

import sqlAnswerCard from '@/components/ncre3/sqlAnswerCard.vue'
import javaAnswerCard from '@/components/ncre3/javaAnswerCard.vue'
import umlViewer from '@/components/ncre3/umlViewer.vue'
import testingTable from '@/components/ncre3/testingTable.vue'
import theoryCard from '@/components/ncre3/theoryCard.vue'

const route = useRoute()
const store = useNcre3Store()

const rootEl = ref(null)
const loading = ref(true)
const questions = ref([])
const displayedQuestions = ref([])
const showAnswers = ref(false)
const practiceMode = ref(false)
const progressFilter = ref('')
const practiceAnswers = ref({})
const practiceResults = ref({})

const activeCategoryParam = ref('')
const activeRoutePath = ref('')
const anchorId = ref(null)
const anchorSeq = ref(1)
const restoredAnchorSeq = ref(0)
const resumeHighlightId = ref(null)
const hasInteracted = ref(false)

let restoringSession = false
let suppressScrollSave = false
let loadSeq = 0
let saveTimer = null
let scrollThrottleTimer = null
let suppressTimer = null
let settleTimer = null
let highlightTimer = null
let detachScroll = null

// Parse category and optional subKey from route params
// Route pattern: /ncre3/:category or /ncre3/sql_pet_221
const category = computed(() => {
  const param = route.params.category || ''
  if (param.startsWith('sql_')) return 'sql'
  if (param.startsWith('theory')) return 'theory'
  if (param === 'java_network' || param === 'java_debug' || param === 'uml' || param === 'software_testing') return param
  return param
})

const subKey = computed(() => {
  const param = route.params.category || ''
  if (param.startsWith('sql_')) return param.replace('sql_', '')
  if (param.startsWith('theory')) return param.replace('theory', '').replace(/^_/, '') || ''
  return ''
})

function categoryLabelFor(cat) {
  const map = {
    sql: 'SQL 数据库题',
    java_network: 'Java 网络编程',
    java_debug: 'Java 调试题',
    uml: 'UML 设计题',
    software_testing: '软件测试题',
    theory: '理论题库'
  }
  return map[cat] || cat
}

const categoryLabel = computed(() => categoryLabelFor(category.value))

const theoryProgress = computed(() =>
  countDoneInList(questions.value, store.userRecords, practiceResults.value)
)

const sessionAnsweredCount = computed(() => Object.keys(practiceResults.value || {}).length)

const firstUnansweredIndex = computed(() =>
  findFirstUnansweredIndex(displayedQuestions.value, store.userRecords, practiceResults.value)
)

const visibleDoneCount = computed(() =>
  countDoneInList(displayedQuestions.value, store.userRecords, practiceResults.value).done
)

const showTheoryResumeBar = computed(() =>
  restoredAnchorSeq.value > 1 ||
  sessionAnsweredCount.value > 0 ||
  (firstUnansweredIndex.value >= 0 && (visibleDoneCount.value > 0 || firstUnansweredIndex.value > 0))
)

// Map route category param to actual JSON file name
const fileNameMap = {
  java_network: 'java_network',
  java_debug: 'java_debug',
  uml: 'uml_design',
  software_testing: 'software_testing'
}

function activeKindForParam(param) {
  if (!param) return ''
  if (param.startsWith('sql_')) return 'sql'
  if (param.startsWith('theory')) return 'theory'
  return param
}

function rebuildDisplayedQuestions() {
  if (category.value === 'theory') {
    displayedQuestions.value = filterByProgress(
      questions.value,
      progressFilter.value,
      store.userRecords,
      practiceResults.value
    )
  } else {
    displayedQuestions.value = [...questions.value]
  }
}

function saveSession() {
  const param = activeCategoryParam.value
  const key = getNcre3SessionKey(param)
  if (!key || !questions.value.length) return
  const listForScroll = activeKindForParam(param) === 'theory' ? displayedQuestions.value : questions.value
  const container = findScrollContainer(rootEl.value)
  const scrollTop = Math.round(getContainerScrollTop(container))
  const topIdx = getTopVisibleIndex(listForScroll.length, 'ncre3-q-', container)
  if (!restoringSession && !suppressScrollSave && topIdx >= 0 && listForScroll[topIdx]) {
    anchorId.value = String(listForScroll[topIdx].id)
    anchorSeq.value = topIdx + 1
  }
  const payload = {
    schemaVersion: SESSION_SCHEMA_VERSION,
    showAnswers: showAnswers.value,
    practiceMode: practiceMode.value,
    progressFilter: progressFilter.value,
    practiceAnswers: practiceAnswers.value,
    practiceResults: practiceResults.value,
    anchorId: anchorId.value,
    anchorSeq: anchorSeq.value,
    scrollTop,
    ts: Date.now()
  }
  writeStorageJson(key, payload)

  const answeredCount = Object.keys(practiceResults.value || {}).length
  if (hasInteracted.value || anchorSeq.value > 1 || scrollTop > 80 || answeredCount > 0) {
    const cat = activeKindForParam(param)
    const sub = param.startsWith('sql_')
      ? param.replace('sql_', '')
      : (param.startsWith('theory') ? param.replace('theory', '').replace(/^_/, '') : '')
    const done = countDoneInList(questions.value, store.userRecords, practiceResults.value).done
    recordStudyFootprint({
      route: activeRoutePath.value || `/ncre3/${param}`,
      kind: 'ncre3',
      title: sub ? `三级 · ${categoryLabelFor(cat)} (${sub})` : `三级 · ${categoryLabelFor(cat)}`,
      anchorId: anchorId.value,
      anchorSeq: anchorSeq.value || 1,
      done,
      total: questions.value.length,
      practiceMode: cat === 'theory' ? practiceMode.value : false,
      updatedAt: Date.now()
    })
  }
}

function debouncedSaveSession() {
  if (restoringSession) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveSession()
  }, 300)
}

function highlightCard(id) {
  if (id === undefined || id === null) return
  resumeHighlightId.value = String(id)
  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    resumeHighlightId.value = null
  }, 2600)
}

function restoreScrollPosition(session) {
  const listForScroll = category.value === 'theory' ? displayedQuestions.value : questions.value
  if (!listForScroll.length) return
  const targetIdx = resolveAnchorIndex(listForScroll, session.anchorId, session.anchorSeq)
  const container = findScrollContainer(rootEl.value)
  suppressScrollSave = true
  if (suppressTimer) clearTimeout(suppressTimer)
  suppressTimer = setTimeout(() => { suppressScrollSave = false }, 500)

  const performScroll = () => {
    if (targetIdx > 0) {
      const el = document.getElementById('ncre3-q-' + targetIdx)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'auto', block: 'start' })
      }
      const item = listForScroll[targetIdx]
      restoredAnchorSeq.value = targetIdx + 1
      anchorId.value = item ? String(item.id) : anchorId.value
      anchorSeq.value = targetIdx + 1
      hasInteracted.value = true
      if (item) highlightCard(item.id)
    } else if (Number(session.scrollTop) > 40) {
      setContainerScrollTop(container, Number(session.scrollTop))
    } else {
      setContainerScrollTop(container, 0)
    }
  }

  performScroll()
  // 异步子组件（defineAsyncComponent）渲染完成后再校正一次位置；用户手动滚动即取消
  if (settleTimer) clearTimeout(settleTimer)
  if (targetIdx > 0 || Number(session.scrollTop) > 40) {
    settleTimer = setTimeout(() => {
      settleTimer = null
      performScroll()
    }, 150)
  }
}

function restoreSession(param) {
  const key = getNcre3SessionKey(param)
  const session = key ? readStorageJson(key, null) : null
  if (!session || typeof session !== 'object') return false
  restoringSession = true
  if (typeof session.showAnswers === 'boolean') showAnswers.value = session.showAnswers
  if (typeof session.practiceMode === 'boolean') practiceMode.value = session.practiceMode
  if (typeof session.progressFilter === 'string') progressFilter.value = session.progressFilter
  const normalized = normalizePracticeState(session, questions.value)
  practiceAnswers.value = normalized.practiceAnswers
  practiceResults.value = normalized.practiceResults
  anchorId.value = session.anchorId ? String(session.anchorId) : null
  anchorSeq.value = Number.isInteger(session.anchorSeq) && session.anchorSeq >= 1 ? session.anchorSeq : 1
  rebuildDisplayedQuestions()
  nextTick(() => {
    restoringSession = false
    restoreScrollPosition(session)
  })
  return true
}

function onContainerScroll() {
  if (settleTimer) {
    clearTimeout(settleTimer)
    settleTimer = null
  }
  if (restoringSession || suppressScrollSave || loading.value || !questions.value.length) return
  if (scrollThrottleTimer) return
  scrollThrottleTimer = setTimeout(() => {
    scrollThrottleTimer = null
    if (restoringSession || suppressScrollSave || loading.value) return
    const listForScroll = category.value === 'theory' ? displayedQuestions.value : questions.value
    const container = findScrollContainer(rootEl.value)
    const scrollTop = getContainerScrollTop(container)
    const topIdx = getTopVisibleIndex(listForScroll.length, 'ncre3-q-', container)
    if (topIdx >= 0 && listForScroll[topIdx]) {
      anchorId.value = String(listForScroll[topIdx].id)
      anchorSeq.value = topIdx + 1
    }
    if (topIdx > 0 || scrollTop > 80) hasInteracted.value = true
    debouncedSaveSession()
  }, 250)
}

function handlePageLeave() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  saveSession()
}

function scrollToTop() {
  const container = findScrollContainer(rootEl.value)
  setContainerScrollTop(container, 0, 'smooth')
  const listForScroll = category.value === 'theory' ? displayedQuestions.value : questions.value
  if (listForScroll[0]) {
    anchorId.value = String(listForScroll[0].id)
    anchorSeq.value = 1
  }
  debouncedSaveSession()
}

function jumpToFirstUnanswered() {
  const idx = firstUnansweredIndex.value
  if (idx < 0 || !displayedQuestions.value[idx]) return
  const el = document.getElementById('ncre3-q-' + idx)
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  anchorId.value = String(displayedQuestions.value[idx].id)
  anchorSeq.value = idx + 1
  hasInteracted.value = true
  highlightCard(displayedQuestions.value[idx].id)
  debouncedSaveSession()
}

function handleTheoryPractice({ question, userAnswer, isCorrect }) {
  if (!question || question.id === undefined || question.id === null) return
  const qid = String(question.id)
  practiceAnswers.value = {
    ...practiceAnswers.value,
    [qid]: Array.isArray(userAnswer) ? [...userAnswer] : userAnswer
  }
  practiceResults.value = {
    ...practiceResults.value,
    [qid]: {
      isCorrect: Boolean(isCorrect),
      userAnswer: Array.isArray(userAnswer) ? userAnswer.join('') : (userAnswer || '')
    }
  }
  store.recordPractice(question, isCorrect)
  const idx = displayedQuestions.value.findIndex(item => String(item.id) === qid)
  if (idx >= 0) anchorSeq.value = idx + 1
  anchorId.value = qid
  hasInteracted.value = true
  saveSession()
}

async function resetTheoryPractice() {
  try {
    await ElMessageBox.confirm(
      '确定清空当前理论题库的练习作答状态吗？（历史刷题记录与错题本会保留）',
      '重置本页作答',
      { confirmButtonText: '重置', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  practiceAnswers.value = {}
  practiceResults.value = {}
  saveSession()
  ElMessage.success('已重置本页作答状态')
}

async function loadData() {
  const seq = ++loadSeq
  const param = route.params.category || ''
  activeCategoryParam.value = param
  activeRoutePath.value = route.path
  restoredAnchorSeq.value = 0
  resumeHighlightId.value = null
  anchorId.value = null
  anchorSeq.value = 1
  hasInteracted.value = false
  showAnswers.value = false
  practiceMode.value = false
  progressFilter.value = ''
  practiceAnswers.value = {}
  practiceResults.value = {}
  loading.value = true
  let loaded = []
  try {
    if (category.value === 'theory') {
      if (subKey.value && subKey.value.startsWith('p')) {
        // Load single practice file (100 questions each)
        loaded = await loadNcre3Data('ncre3_theory_' + subKey.value)
      } else if (subKey.value) {
        // Type-based filtering: load all and filter
        const data = await loadNcre3Data('ncre3_theory_all')
        loaded = data.filter(q => q.type === subKey.value)
      } else {
        loaded = await loadNcre3Data('ncre3_theory_all')
      }
    } else if (category.value === 'sql' && subKey.value) {
      loaded = await loadNcre3Data(`sql_${subKey.value}`)
    } else if (category.value === 'sql' && !subKey.value) {
      const sets = ['sql_pet_221', 'sql_pet_222', 'sql_pet_223', 'sql_student_224', 'sql_student_225']
      const all = []
      for (const s of sets) {
        const data = await loadNcre3Data(s)
        all.push(...data)
      }
      loaded = all
    } else {
      const fileName = fileNameMap[category.value] || category.value
      loaded = await loadNcre3Data(fileName)
    }
    if (seq !== loadSeq) return
    questions.value = Array.isArray(loaded) ? loaded : []
    store.loadQuestions(questions.value)
    store.currentCategory = category.value
  } catch (e) {
    if (seq !== loadSeq) return
    console.error('Failed to load data:', e)
    questions.value = []
  } finally {
    if (seq === loadSeq) loading.value = false
  }
  if (seq !== loadSeq) return
  rebuildDisplayedQuestions()
  restoreSession(param)
}

watch(progressFilter, () => {
  if (restoringSession) return
  rebuildDisplayedQuestions()
  debouncedSaveSession()
})

watch([showAnswers, practiceMode], () => {
  if (restoringSession) return
  hasInteracted.value = true
  debouncedSaveSession()
})

onMounted(() => {
  loadData()
  const container = findScrollContainer(rootEl.value)
  detachScroll = attachScrollListener(container, onContainerScroll)
  window.addEventListener('pagehide', handlePageLeave)
  window.addEventListener('beforeunload', handlePageLeave)
})

onBeforeUnmount(() => {
  if (detachScroll) detachScroll()
  window.removeEventListener('pagehide', handlePageLeave)
  window.removeEventListener('beforeunload', handlePageLeave)
  if (saveTimer) clearTimeout(saveTimer)
  if (scrollThrottleTimer) clearTimeout(scrollThrottleTimer)
  if (suppressTimer) clearTimeout(suppressTimer)
  if (settleTimer) clearTimeout(settleTimer)
  if (highlightTimer) clearTimeout(highlightTimer)
  saveSession()
})

watch(() => route.params.category, (newCat, oldCat) => {
  if (oldCat && oldCat !== newCat && !loading.value && questions.value.length > 0) {
    handlePageLeave()
  }
  loadData()
})

// 导出理论题为 TXT：hideAnswers=true 时去掉【答案】行（用于自测重做）
function downloadTheory(command) {
  const hideAnswers = command === 'noAnswers'
  const labels = ['A', 'B', 'C', 'D', 'E', 'F']
  const typeMap = { trueOrFalse: '判断题', singleChoice: '单选题', multipleChoice: '多选题' }
  const lines = []
  questions.value.forEach((q, i) => {
    lines.push(`${i + 1}. [${typeMap[q.type] || '未知'}] ${q.questionStem}`)
    if (q.option) q.option.forEach((opt, j) => lines.push(`   ${labels[j]}、${opt}`))
    if (!hideAnswers) lines.push(`   【答案】${q.answer}`)
    lines.push('')
  })
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ncre3_theory_${subKey.value || 'all'}_${new Date().toISOString().split('T')[0]}${hideAnswers ? '_无答案' : ''}.txt`
  a.click()
  URL.revokeObjectURL(url)
  ElMessage.success(`已导出 ${questions.value.length} 题${hideAnswers ? '（无答案）' : ''}`)
}
</script>

<style lang="scss" scoped>
.ncre3-category {
  max-width: 900px;
  margin: 0 auto;

  .page-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 24px;

    .category-title {
      font-size: 22px;
      font-weight: bold;
      color: #333;
      margin: 0;
    }
  }

  .loading-area {
    padding: 40px 20px;
  }

  .questions-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .theory-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin-bottom: 12px;
    padding: 12px 16px;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);

    .toolbar-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .count {
      font-size: 15px;
      color: #666;
      font-weight: 500;
    }

    .progress-chip {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      background: #F0F2F5;
      color: #6C5DD3;
      font-size: 12px;
      font-weight: 600;
    }

    .toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
  }

  .ncre3-resume-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin-bottom: 12px;
    padding: 8px 14px;
    border-radius: 12px;
    background: #F4F2FF;
    border: 1px solid #E2DDFB;
    font-size: 13px;
    color: #564D7C;

    strong {
      color: #6C5DD3;
    }

    .resume-bar-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .ncre3-resume-btn {
      border: 1px solid #D8D2F5;
      background: #FFFFFF;
      color: #5B4FB5;
      font-size: 12px;
      font-weight: 500;
      padding: 4px 10px;
      border-radius: 999px;
      cursor: pointer;

      &.primary {
        background: #6C5DD3;
        border-color: #6C5DD3;
        color: #fff;
      }

      &.danger {
        color: #C2415E;
        border-color: #F2CAD4;
      }
    }
  }

  .ncre3-item-wrap {
    scroll-margin-top: 16px;
    border-radius: 16px;
    transition: box-shadow 0.25s ease;

    &.is-resume-target {
      box-shadow: 0 0 0 2px #6C5DD3, 0 6px 20px rgba(108, 93, 211, 0.2);
    }
  }

  .empty-filter-area {
    padding: 28px 0;
  }

  .bottom-hint {
    text-align: center;
    color: #bbb;
    padding: 32px 0;
    font-size: 14px;
  }

  .empty-area {
    padding: 60px 0;
  }
}
</style>
