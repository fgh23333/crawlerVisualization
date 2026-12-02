<script setup>

</script>

<template>
  <div class="flex-col self-start group_3">
    <div class="group_2">
      <div class="group_5">
        <span class="self-start text_6">HELLO...</span>
      </div>
      <div class="flex-col self-start group_4">
        <div class="group_6">
          <span class="text_8">这是一个第三方题库，仅供海大学生复习备考</span>
        </div>
        <div class="group_7">
          <span class="mt-48 text_11">
            <a class="GitHub_link" href="https://github.com/fgh23333/crawlerVisualization">
              更多详情请前往GitHub项目主页（网站持续更新ing）
              <img class="GitHub_icon" src="../../assets/icon/github.svg">
            </a>
          </span>
        </div>
        <div class="group_7">
          <span class="mt-48 text_12">
            🤖 AI 助教已上线：结合题库与教材检索答疑，回答附原文出处
          </span>
        </div>
        <div class="group_7">
          <span class="mt-48 text_12">
            🔥 随机练习支持高频加权 · 📅 题目卡标注收录时间与高频标记 · ⭐ 错题/收藏可导出备份
          </span>
        </div>
        <div class="group_7">
          <span class="mt-48 text_12">
            📬 功能建议欢迎通过侧栏「意见反馈」告诉我们
          </span>
        </div>
        <div class="group_7">
          <span class="mt-48 text_12">
            题库内容全部免费，从未授权任何人进行任何形式的收费，请各位访客谨慎识别，以免上当受骗
          </span>
        </div>

        <div class="home-quick-grid">
          <router-link to="/newHome/exam/all/random" class="home-quick-card primary">
            <span class="hq-badge">全站抽题</span>
            <div class="hq-title">全站随机刷题</div>
            <div class="hq-desc">跨思政九科权重随机组卷，薄弱题优先强化</div>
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
  margin-right: 5px;
  width: 99%;
  /* 内容超高时随页面滚动，不再被 98vh 定高居中裁切 */
  min-height: 98vh;
  box-sizing: border-box;
  padding: 24px 16px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.group_5 {
  display: flex;
  justify-content: left;
}

.group_6 {
  display: flex;
  justify-content: left;
}

.flex-col {
  display: flex;
  flex-direction: column;
}

.text_6 {
  color: #6c5dd3;
  font-size: 72px;
  font-family: HarmonyOSSansSC;
  font-weight: 900;
  line-height: 55px;
  letter-spacing: 8px;
}

.text_11 {
  margin-top: 40px;
  color: #828282;
  font-size: 24px;
  font-family: HarmonyOSSansSC;
  font-weight: 700;
  line-height: 48px;
  text-align: left;
  letter-spacing: 1px;
}

.text_12 {
  margin-top: 40px;
  color: #828282;
  font-size: 20px;
  font-family: HarmonyOSSansSC;
  font-weight: 700;
  line-height: 48px;
  text-align: left;
  letter-spacing: 1px;
}

.group_4 {
  margin-top: 64px;
  /* 自适应宽度上限 1100px：窄屏（手机布局宽约 750px）下不再横向溢出裁字 */
  width: 100%;
  max-width: 1100px;
}

.text_8 {
  color: #5f89d3;
  font-size: 48px;
  font-family: HarmonyOSSansSC;
  font-weight: 900;
  line-height: 46px;
  letter-spacing: 1px;
}

.group_5 {
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 0.5s;
}

.group_6 {
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 1s;
}

.group_7 {
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 1.5s;
  display: flex;
  justify-content: left;
  margin-top: 20px
}

.GitHub_icon {
  margin-left: 10px;
  margin-bottom: -5px
}

.home-quick-grid {
  margin-top: 32px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  opacity: 0;
  animation: fadeInUp 0.5s ease-in-out forwards;
  animation-delay: 1.7s;
}

.home-quick-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  padding: 16px 18px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #eceaf6;
  box-shadow: 0 6px 18px rgba(108, 93, 211, 0.08);
  transition: transform 0.18s, box-shadow 0.18s, border-color 0.18s;
  min-height: 96px;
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
  margin-bottom: 8px;
}

.home-quick-card .hq-title {
  font-size: 16px;
  font-weight: 700;
  color: #333;
  margin-bottom: 4px;
}

.home-quick-card .hq-desc {
  font-size: 12.5px;
  line-height: 1.5;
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
    transform: translateY(50px);
  }

  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 窄屏适配：手机 initial-scale=0.5 后布局宽约 750px，压缩字号与间距避免换行溢出 */
@media (max-width: 768px) {
  .group_3 {
    padding: 16px 12px;
  }

  .group_4 {
    margin-top: 40px;
  }

  .group_7 {
    margin-top: 12px;
  }

  .text_6 {
    font-size: 44px;
    line-height: 50px;
    letter-spacing: 4px;
  }

  .text_8 {
    font-size: 28px;
    line-height: 40px;
  }

  .text_11 {
    margin-top: 20px;
    font-size: 18px;
    line-height: 32px;
  }

  .text_12 {
    margin-top: 20px;
    font-size: 16px;
    line-height: 30px;
  }

  .home-quick-grid {
    grid-template-columns: 1fr;
    margin-top: 24px;
  }
}
</style>