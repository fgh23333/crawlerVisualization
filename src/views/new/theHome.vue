<script setup>

</script>

<template>
  <div class="flex-col self-start group_3">
    <div class="group_2">
      <div class="group_5">
        <span class="self-start text_6">上海海洋大学马院题库</span>
      </div>
      <div class="flex-col self-start group_4">
        <div class="group_6">
          <span class="text_8">第三方非官方刷题平台，仅供海大学生复习备考</span>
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

        <div class="home-quick-grid">
          <router-link to="/newHome/exam/all/random" class="home-quick-card primary">
            <span class="hq-badge">自由选科</span>
            <div class="hq-title">全站随机练习</div>
            <div class="hq-desc">自由选定思政科目权重随机组卷，薄弱题优先强化</div>
          </router-link>
          <router-link to="/ncre3" class="home-quick-card">
            <span class="hq-badge">专业课</span>
            <div class="hq-title">计算机三级题库</div>
            <div class="hq-desc">网络技术 / 数据库技术真题与随机练习</div>
          </router-link>
          <router-link to="/computer-question" class="home-quick-card">
            <span class="hq-badge">专业课</span>
            <div class="hq-title">计算机组成原理</div>
            <div class="hq-desc">课程题库与知识图谱辅助梳理</div>
          </router-link>
          <router-link to="/newHome/stats" class="home-quick-card">
            <span class="hq-badge">数据看板</span>
            <div class="hq-title">学习统计与错题榜</div>
            <div class="hq-desc">本地作答趋势、正确率与全站高频错题</div>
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

.home-quick-grid {
  margin-top: 24px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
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
}
</style>