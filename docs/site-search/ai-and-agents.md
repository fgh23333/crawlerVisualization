# AI 智能能力与 WebMCP 浏览器代理接口说明

> 相关路由：AI 对话 `/newHome/chat` ｜ 接口状态与自测 `/newHome/about`

## 1. AI 对话（`/newHome/chat`）— 题库检索问答主入口
站内 AI 助教提供两种对话模式：
- **在线 RAG 模式**：接入自建检索增强服务（`rag-api.635262140.xyz`），覆盖全部 9 个思政科目最新题库，支持指定科目或全科检索、多轮对话上下文指代消解、流式输出、引用来源题目展示与回答点赞/点踩反馈。
- **端侧离线模式（Chrome 内置 AI · Beta）**：当用户使用支持 Chrome Built-in AI（`window.LanguageModel`）的浏览器时，无需联网即可在本地直接运行 Gemma 模型进行思政答疑和网站使用咨询（站点已配置 Origin Trial 令牌以支持投机解码加速）。若当前浏览器不支持，页面右上角状态胶囊会提示「点此自检」给出诊断信息。

## 2. 练习中的 AI 错因洞察
- 在题目列表或练习模式下答错题目后，系统会自动通过同域 Cloudflare Pages Function（`/api/decisions`）调用 Workers AI 决策模型（Clef-Flash）判断常见错因并提示是否查看讲解。
- **隐私与容错**：该功能仅上送当前正在作答的单道题目，不涉及个人账号信息；若服务异常会静默降级，绝不阻塞正常刷题。
- **端侧决策引擎预留**：「关于」页同时提供 Chrome 157+ Decisions API 的本地探测与英文样本实测入口。

## 3. WebMCP 浏览器代理接口
本站已接入 **WebMCP**（优先 `document.modelContext`，兼容 `navigator.modelContext`），向支持 WebMCP 的浏览器内置 AI 或扩展代理暴露 **7 个结构化工具**：
1. `list_subjects`（只读）：列出思政 9 科编码、中文名、套卷数、专业课入口及当前页面路由；
2. `search_questions`（只读）：按科目、题型和关键词检索思政题目；
3. `get_study_stats`（只读）：聚合读取本地学习统计、薄弱题与近期模拟考成绩；
4. `list_wrong_questions`（只读）：读取本地错题本、收藏夹或标记本列表（支持按错误次数/到期复习/最近排序）；
5. `navigate_to_view`（操作）：控制前端跳转到指定科目列表、随机/顺序模拟考、统计、收藏、AI 对话或专业课页面；
6. `toggle_question_bookmark`（操作）：对单道题目执行收藏或标记切换；
7. `set_ui_preferences`（操作）：调整浅色/深色主题与四档字号缩放。

用户可在「关于」页（`/newHome/about`）查看 WebMCP 接入状态，并点击「自测工具调用」验证本地链路。

## 4. 关于本域名 `/.well-known/search` 的职责分工
- `https://bank.635262140.xyz/.well-known/search`（Cloudflare Search for Agents）**专门索引网站功能指南、路由结构、科目概览与常见 FAQ**，帮助外部 AI Agent 快速了解本站功能并引导用户使用。
- 具体思政题库全文检索与解题答疑请通过站内 `/newHome/chat`（在线 RAG）或浏览器 WebMCP `search_questions` 工具完成。
