<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  loadRecentStudies,
  removeStudyFootprint,
  clearRecentStudies,
  formatRelativeTime,
  SUBJECT_NAMES,
} from '@/utils/studyProgress'
import { loadExamSnapshot, clearExamSnapshot, countAnswered } from '@/utils/examSnapshot'

const router = useRouter()
const recentStudies = ref([])
const examSnap = ref(null)

function refreshRecords() {
  recentStudies.value = loadRecentStudies()
  examSnap.value = loadExamSnapshot()
}

const primaryRecord = computed(() => recentStudies.value[0] || null)
const secondaryRecords = computed(() => recentStudies.value.slice(1, 4))

const examMeta = computed(() => {
  if (!examSnap.value) return null
  const snap = examSnap.value
  const isNcre3 = snap.kind === 'ncre3'
  const subjectLabel = isNcre3
    ? '计算机三级'
    : (snap.lesson === 'all' ? '全站' : (SUBJECT_NAMES[snap.lesson] || snap.lesson))
  const paperLabel = snap.paperId === 'random' ? '随机练习' : `试卷 ${snap.paperId}`
  const route = isNcre3 ? '/ncre3/exam/random' : `/newHome/exam/${snap.lesson}/${snap.paperId}`
  return {
    title: `${subjectLabel} · ${paperLabel}`,
    answered: countAnswered(snap.answerList),
    total: snap.questions.length,
    timeText: formatRelativeTime(snap.savedAt),
    route,
  }
})

function modeTagFor(item) {
  if (!item) return ''
  if (item.kind === 'ncre3') return '三级题库'
  if (item.kind === 'cq') return '计组题库'
  return item.practiceMode ? '练习模式' : '背题模式'
}

function positionTextFor(item) {
  if (!item) return ''
  if (item.kind === 'cq' && item.page > 0) return `上次看到第 ${item.page} 页`
  if (item.anchorSeq > 0) return `上次刷到第 ${item.anchorSeq} 题`
  return '可继续浏览'
}

function progressPercent(item) {
  if (!item || !item.total) return 0
  const count = item.kind === 'cq' ? (item.viewed || 0) : (item.done || item.viewed || 0)
  return Math.min(100, Math.round((count / item.total) * 100))
}

function progressLabel(item) {
  if (!item || !item.total) return ''
  if (item.kind === 'cq') return `已看 ${item.viewed || 0}/${item.total} 题`
  const done = item.done || 0
  if (done > 0 || item.practiceMode) {
    return `已刷 ${done}/${item.total} 题 (${progressPercent(item)}%)`
  }
  return `已看 ${item.viewed || 0}/${item.total} 题`
}

function openRecord(route) {
  if (route) router.push(route)
}

function dropRecord(route) {
  removeStudyFootprint(route)
  refreshRecords()
}

function dropAllRecords() {
  clearRecentStudies()
  refreshRecords()
}

function dropExamSnap() {
  clearExamSnapshot()
  refreshRecords()
}

onMounted(refreshRecords)
</script>

<template>
  <div class="flex-col self-start group_3">
    <div class="group_2">
      <div class="group_5">
        <span class="self-start text_6">上海海洋大学马院题库</span>
      </div>
      <div class="flex-col self-start group_4">
        <div class="group_6">
          <span class="text_8">第三方镜像题库，仅供海大学生复习备考</span>
        </div>

        <div class="group_7 home-highlights">
          <p class="home-line">
            🤖 AI 助教检索教材答疑 · 🔥 自由选科权重随机练习 · ⭐ 错题/收藏支持同步码备份
          </p>
          <p class="home-line home-meta-line">
            <span>题库全部免费，从未授权任何形式收费，谨防受骗</span>
            <span class="sep">·</span>
            <a class="GitHub_link" href="https://github.com/fgh23333/crawlerVisualization" target="_blank" rel="noopener">
              GitHub 主页
              <img class="GitHub_icon" src="../../assets/icon/github.svg" alt="GitHub">
            </a>
            <span class="sep">·</span>
            <router-link class="feedback_link" to="/newHome/feedback">意见反馈</router-link>
          </p>
        </div>

        <!-- 做题记录 / 断点续刷入口 -->
        <div v-if="primaryRecord || examMeta" class="resume-panel">
          <div class="resume-panel-head">
            <span class="panel-title">继续刷题 · 最近做题记录</span>
            <button v-if="recentStudies.length > 0" type="button" class="clear-btn" @click="dropAllRecords">
              清空记录
            </button>
          </div>

          <div v-if="examMeta" class="exam-resume-banner">
            <div class="exam-resume-info">
              <span class="exam-tag">未完成模拟卷</span>
              <span class="exam-title">{{ examMeta.title }}</span>
              <span class="exam-meta">已答 {{ examMeta.answered }}/{{ examMeta.total }} 题 · {{ examMeta.timeText }}</span>
            </div>
            <div class="exam-resume-actions">
              <button type="button" class="resume-btn primary" @click="openRecord(examMeta.route)">继续作答</button>
              <button type="button" class="resume-btn ghost" @click="dropExamSnap">放弃</button>
            </div>
          </div>

          <div v-if="primaryRecord" class="resume-card">
            <div class="resume-card-main">
              <div class="card-title-row">
                <span class="card-title">{{ primaryRecord.title }}</span>
                <span class="mode-tag">{{ modeTagFor(primaryRecord) }}</span>
              </div>
              <div class="card-meta-row">
                <span>{{ positionTextFor(primaryRecord) }}</span>
                <span v-if="progressLabel(primaryRecord)">· {{ progressLabel(primaryRecord) }}</span>
                <span v-if="primaryRecord.updatedAt">· {{ formatRelativeTime(primaryRecord.updatedAt) }}</span>
              </div>
              <div v-if="primaryRecord.total" class="card-progress-track">
                <div class="card-progress-fill" :style="{ width: progressPercent(primaryRecord) + '%' }"></div>
              </div>
            </div>
            <div class="resume-card-actions">
              <button type="button" class="resume-btn primary" @click="openRecord(primaryRecord.route)">
                继续刷题
              </button>
              <button type="button" class="icon-close" title="移除记录" @click="dropRecord(primaryRecord.route)">×</button>
            </div>
          </div>

          <div v-if="secondaryRecords.length" class="recent-list">
            <div v-for="item in secondaryRecords" :key="item.route" class="recent-item" @click="openRecord(item.route)">
              <div class="recent-item-left">
                <span class="recent-title">{{ item.title }}</span>
                <span class="recent-pos">{{ positionTextFor(item) }}</span>
              </div>
              <div class="recent-item-right">
                <span class="recent-progress">{{ progressLabel(item) }}</span>
                <span class="recent-time">{{ formatRelativeTime(item.updatedAt) }}</span>
                <button type="button" class="icon-close" title="移除记录" @click.stop="dropRecord(item.route)">×</button>
              </div>
            </div>
          </div>
        </div>

        <div class="home-sync-banner">
          <div class="hsb-info">
            <div class="hsb-head">
              <span class="hsb-badge">跨设备防丢 · 强烈建议</span>
              <span class="hsb-title">多端数据同步（仅存本机）</span>
            </div>
            <div class="hsb-desc">错题、收藏、学习进度与考试记录均仅存当前浏览器；换设备、换浏览器或清缓存前请生成同步码备份或迁移</div>
          </div>
          <div class="hsb-actions">
            <router-link to="/newHome/about?sync=export" class="hsb-btn primary">生成同步码</router-link>
            <router-link to="/newHome/about?sync=import" class="hsb-btn">导入同步码</router-link>
          </div>
        </div>

        <div class="home-quick-grid">
          <router-link to="/newHome/exam/all/random" class="home-quick-card primary">
            <span class="hq-badge">自由选科</span>
            <div class="hq-title">随机练习</div>
            <div class="hq-desc">自由选定 1~9 个思政科目组卷，支持高频加权与随时重新随机</div>
          </router-link>
          <router-link to="/newHome/subject/Marx" class="home-quick-card">
            <span class="hq-badge">分科复习</span>
            <div class="hq-title">题库浏览与逐题背题</div>
            <div class="hq-desc">左侧展开科目进入总题库或分题型，支持逐题、背题筛选、搜题与导出 PDF</div>
          </router-link>
          <router-link to="/newHome/chat" class="home-quick-card">
            <span class="hq-badge">教材答疑</span>
            <div class="hq-title">AI 助教对话</div>
            <div class="hq-desc">检索思政教材辅助答疑，支持题卡一键 AI 剖析与错因分析</div>
          </router-link>
          <router-link to="/newHome/favorites" class="home-quick-card">
            <span class="hq-badge">查漏补缺</span>
            <div class="hq-title">错题本与收藏夹</div>
            <div class="hq-desc">答错自动收录、星标收藏与标记整理，支持复习优先排序与 AI 归纳</div>
          </router-link>
          <router-link to="/newHome/stats" class="home-quick-card">
            <span class="hq-badge">数据看板</span>
            <div class="hq-title">学习统计与错题榜</div>
            <div class="hq-desc">查看本地练习趋势、各科正确率与全站匿名汇总的高频错题</div>
          </router-link>
          <router-link to="/newHome/about" class="home-quick-card">
            <span class="hq-badge">更多功能</span>
            <div class="hq-title">设置与站点说明</div>
            <div class="hq-desc">多端同步、字号缩放、夜间模式及计算机专业课题库（左侧「更多」菜单）</div>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
a,
a:link,
a:visited,
a:hover,
a:active {
  text-decoration: none;
  color: inherit;
}

.self-start {
  align-self: flex-start;
}

.group_3 {
  width: 100%;
  min-height: calc(100dvh / var(--app-zoom, 1));
  box-sizing: border-box;
  padding: 20px 24px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.group_2 {
  width: 100%;
  max-width: 1040px;
}

.group_5 {
  display: flex;
  justify-content: left;
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.2s;
}

.group_6 {
  display: flex;
  justify-content: left;
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.4s;
}

.flex-col {
  display: flex;
  flex-direction: column;
}

.text_6 {
  color: #6c5dd3;
  font-size: clamp(32px, 3.8vw, 50px);
  font-family: HarmonyOSSansSC;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: 3px;
  text-align: left;
}

.group_4 {
  margin-top: 18px;
  width: 100%;
}

.text_8 {
  color: #5f89d3;
  font-size: clamp(20px, 2.3vw, 30px);
  font-family: HarmonyOSSansSC;
  font-weight: 900;
  line-height: 1.35;
  letter-spacing: 1px;
  text-align: left;
}

.group_7 {
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.6s;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  margin-top: 16px;
  gap: 6px;
}

.home-highlights .home-line {
  margin: 0;
  color: #707488;
  font-size: 16px;
  font-family: HarmonyOSSansSC;
  font-weight: 500;
  line-height: 1.65;
  text-align: left;
}

.home-highlights .home-meta-line {
  font-size: 14px;
  color: #8f93a6;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.home-highlights .GitHub_link,
.home-highlights .feedback_link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #6c5dd3;
  font-weight: 600;
}

.home-highlights .GitHub_link:hover,
.home-highlights .feedback_link:hover {
  text-decoration: underline;
}

.GitHub_icon {
  width: 16px;
  height: 16px;
}

/* 做题记录 / 继续刷题面板（紧凑风格，与同步横幅和快捷入口协调） */
.resume-panel {
  margin-top: 14px;
  padding: 14px 18px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #e6e2fa;
  box-shadow: 0 6px 18px rgba(108, 93, 211, 0.08);
  text-align: left;
  font-family: 'HarmonyOS Sans SC', '思源黑体', sans-serif;
  opacity: 0;
  animation: fadeInUp 0.45s ease-in-out forwards;
  animation-delay: 0.65s;
}

.resume-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.resume-panel-head .panel-title {
  font-size: 13.5px;
  font-weight: 700;
  color: #6c5dd3;
  letter-spacing: 0.4px;
}

.resume-panel-head .clear-btn {
  border: none;
  background: transparent;
  color: #9a9cb0;
  font-size: 12px;
  cursor: pointer;
  padding: 2px 6px;
}

.resume-panel-head .clear-btn:hover {
  color: #e11d48;
}

.exam-resume-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  margin-bottom: 10px;
}

.exam-resume-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 13px;
}

.exam-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: #ea580c;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
}

.exam-title {
  font-weight: 700;
  color: #7c2d12;
}

.exam-meta {
  color: #9a3412;
}

.exam-resume-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.resume-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f6f4ff;
  border: 1px solid #e4defc;
}

.resume-card-main {
  flex: 1 1 auto;
  min-width: 0;
}

.card-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.card-title {
  font-size: 15.5px;
  font-weight: 700;
  color: #2f2a4a;
}

.mode-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e6e1fb;
  color: #5b4fb5;
}

.card-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 12.5px;
  color: #6b6780;
  margin-bottom: 6px;
}

.card-progress-track {
  height: 5px;
  width: 100%;
  border-radius: 999px;
  background: #e3e0f3;
  overflow: hidden;
}

.card-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #8b7cf0, #6c5dd3);
  transition: width 0.25s ease;
}

.resume-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.resume-btn {
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.resume-btn.primary {
  background: #6c5dd3;
  color: #fff;
}

.resume-btn.primary:hover {
  background: #5b4fb5;
}

.resume-btn.ghost {
  background: transparent;
  border-color: #fdba74;
  color: #9a3412;
}

.icon-close {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: #9a9cb0;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.icon-close:hover {
  background: rgba(225, 29, 72, 0.1);
  color: #e11d48;
}

.recent-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.recent-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 7px 12px;
  border-radius: 10px;
  background: #fafafe;
  border: 1px solid #f0eef9;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}

.recent-item:hover {
  background: #f1eeff;
  border-color: #dfd9fa;
}

.recent-item-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
}

.recent-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #3f3a59;
}

.recent-pos {
  font-size: 12px;
  color: #6c5dd3;
}

.recent-item-right {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: #8f95b2;
}

.home-sync-banner {
  margin-top: 18px;
  padding: 14px 18px;
  border-radius: 16px;
  background: linear-gradient(135deg, #f6f3ff 0%, #eef4ff 100%);
  border: 1.5px solid #c9bff5;
  box-shadow: 0 6px 18px rgba(108, 93, 211, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  text-align: left;
  box-sizing: border-box;
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.7s;
}

.home-sync-banner .hsb-info {
  flex: 1 1 360px;
  min-width: 0;
}

.home-sync-banner .hsb-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 4px;
}

.home-sync-banner .hsb-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  color: #6c5dd3;
  background: rgba(108, 93, 211, 0.14);
  padding: 2px 8px;
  border-radius: 999px;
}

.home-sync-banner .hsb-title {
  font-size: 15.5px;
  font-weight: 700;
  color: #2f2c42;
}

.home-sync-banner .hsb-desc {
  font-size: 12.5px;
  line-height: 1.5;
  color: #63677d;
}

.home-sync-banner .hsb-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  flex-shrink: 0;
}

.home-sync-banner .hsb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 16px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 600;
  background: #ffffff;
  color: #6c5dd3;
  border: 1px solid #cfc6f7;
  transition: transform 0.16s, box-shadow 0.16s, background 0.16s, border-color 0.16s;
  white-space: nowrap;
}

.home-sync-banner .hsb-btn:hover {
  transform: translateY(-1px);
  border-color: #6c5dd3;
  background: #f4f1fe;
  box-shadow: 0 4px 12px rgba(108, 93, 211, 0.16);
}

.home-sync-banner .hsb-btn.primary {
  background: #6c5dd3;
  border-color: #6c5dd3;
  color: #ffffff;
}

.home-sync-banner .hsb-btn.primary:hover {
  background: #5b4cc4;
  border-color: #5b4cc4;
}

.home-quick-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.8s;
}

.home-quick-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  padding: 14px 16px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #eceaf6;
  box-shadow: 0 6px 18px rgba(108, 93, 211, 0.08);
  transition: transform 0.18s, box-shadow 0.18s, border-color 0.18s;
  box-sizing: border-box;
}

.home-quick-card:hover {
  transform: translateY(-2px);
  border-color: #6c5dd3;
  box-shadow: 0 10px 24px rgba(108, 93, 211, 0.16);
}

.home-quick-card.primary {
  background: linear-gradient(135deg, #f4f2fd 0%, #ebe7fc 100%);
  border-color: #d6cff6;
}

.home-quick-card .hq-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  color: #6c5dd3;
  background: rgba(108, 93, 211, 0.12);
  padding: 2px 8px;
  border-radius: 999px;
  margin-bottom: 6px;
}

.home-quick-card .hq-title {
  font-size: 15.5px;
  font-weight: 700;
  color: #333;
  margin-bottom: 4px;
}

.home-quick-card .hq-desc {
  font-size: 12.5px;
  line-height: 1.45;
  color: #777;
}

@media (max-width: 1024px) {
  .home-quick-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@keyframes fadeInUp {
  0% {
    opacity: 0;
    transform: translateY(30px);
  }

  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 窄屏适配：手机 initial-scale=0.5 后布局宽约 750px，保持单屏紧凑 */
@media (max-width: 768px) {
  .group_3 {
    padding: 16px 14px;
  }

  .group_4 {
    margin-top: 12px;
  }

  .text_6 {
    font-size: 28px;
    letter-spacing: 2px;
  }

  .text_8 {
    font-size: 20px;
  }

  .home-highlights .home-line {
    font-size: 14.5px;
  }

  .home-quick-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 18px;
    gap: 10px;
  }

  .resume-panel {
    padding: 12px 12px;
  }

  .resume-card {
    flex-direction: column;
    align-items: flex-start;
  }

  .resume-card-actions {
    width: 100%;
    justify-content: space-between;
  }

  .recent-item-right {
    width: 100%;
    justify-content: space-between;
  }
}
</style>