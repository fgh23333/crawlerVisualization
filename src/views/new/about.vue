<template>
    <div id="aboutUs">
        <div class="info-card">
            <div class="logo-section">
                <div class="logo-brand">
                    <img src="@/assets/logo.png" alt="Logo" class="app-logo">
                    <div class="logo-text">
                        <h1 class="app-name">思政题库</h1>
                        <p class="app-desc">高效复习 · 轻松备考</p>
                    </div>
                </div>
                <div class="contact-pill">
                    <span class="contact-label">联系我们</span>
                    <span class="contact-email">
                        <el-icon class="el-icon-message"><Message /></el-icon>
                        <span>info@635262140.xyz</span>
                    </span>
                </div>
            </div>

            <div class="content-section">
                <div class="info-item">
                    <div class="label">关于项目</div>
                    <div class="text">涵盖马原、思政、毛概、习概等九个思政科目，并内置计算机三级与计算机组成原理题库；支持随机练习（自由选科）、顺序练习、错题复习与端侧 AI 辅助。</div>
                </div>

                <div class="info-item" :class="{ 'sync-card': true, 'is-sync-highlight': isSyncHighlight }">
                    <div class="label">多端数据同步（仅存本机）</div>
                    <div class="text">⚠️ 本站无云端账号，错题、收藏与记录仅保存在当前浏览器（当前域名）本地存储中。换设备/浏览器/域名、无痕模式或清缓存都会丢失数据，请定期备份或跨设备同步。</div>
                    <div class="sync-actions">
                        <el-button type="primary" size="small" @click="showExportDialog">生成同步码</el-button>
                        <el-button type="success" size="small" @click="showImportDialog">导入同步码</el-button>
                    </div>
                </div>

                <div class="info-item">
                    <div class="label">匿名错题统计共享</div>
                    <div class="text">默认开启。仅上送每题「作答 / 答错」次数，用于汇总全站高频错题；不含题目内容与任何个人信息，关闭立即生效且丢弃未上送数据。</div>
                    <div class="sync-actions">
                        <el-switch v-model="statsEnabled" active-text="参与共享" inactive-text="已关闭" active-color="#6C5DD3" @change="onStatsToggle" />
                    </div>
                </div>

                <div class="info-item">
                    <div class="label">AI 错因分析（决策模型 · Beta）</div>
                    <div class="text">练习答错后由 Cloudflare 决策模型（Clef）自动判断错因并提示是否看讲解，默认开启。请求只上送当前题目内容，失败自动回退，不影响答题。</div>
                </div>

                <div class="info-item">
                    <div class="label">端侧决策引擎（Chrome 157+ · 预留）</div>
                    <div class="text">Chrome Decisions API 浏览器本地决策：零上送、免费不限量。当前尚未支持中文，错因分析暂走云端通道；待中文覆盖后本机可直接启用。</div>
                    <div class="sync-actions">
                        <el-tag v-if="!engineApi" type="info" size="small">未接入 · 需 Chrome 157+</el-tag>
                        <template v-else>
                            <el-tag :type="engineTagType(engineZh)" size="small">中文 · {{ engineText(engineZh) }}</el-tag>
                            <el-tag :type="engineTagType(engineEn)" size="small">English · {{ engineText(engineEn) }}</el-tag>
                            <el-button size="small" :loading="engineRunning" :disabled="engineEn !== 'available'" @click="runEngineProbe">
                                跑一次端侧实测
                            </el-button>
                        </template>
                    </div>
                    <div v-if="engineResult" class="text probe-line">{{ engineResult }}</div>
                </div>

                <div class="info-item">
                    <div class="label">WebMCP 浏览器代理接口</div>
                    <div class="text">向支持 WebMCP（document / navigator.modelContext）的浏览器 AI 助手暴露搜题、统计、错题、导航、收藏与偏好 7 个结构化工具；不支持时静默跳过。</div>
                    <div class="sync-actions">
                        <el-tag v-if="webmcp.supported" type="success" size="small">已接入 · {{ webmcp.surface }}.modelContext（{{ webmcp.registeredCount }} 个工具）</el-tag>
                        <el-tag v-else type="info" size="small">未接入 · 需开启浏览器 WebMCP 支持</el-tag>
                        <el-button size="small" :loading="webmcpTesting" @click="runWebMcpProbe">
                            自测工具调用
                        </el-button>
                    </div>
                    <div class="text probe-line tools-line">已声明工具：{{ webmcp.availableTools.map(t => t.name).join(' · ') }}</div>
                    <div v-if="webmcpResult" class="text probe-line">{{ webmcpResult }}</div>
                </div>
            </div>

            <div class="footer">
                &copy; 2026 Political Exam System
            </div>
        </div>

        <!-- 导出同步码对话框 -->
        <el-dialog v-model="exportDialogVisible" title="导出全量数据" width="500px">
            <p>将导出包含收藏夹、错题本、标记、学习记录、答案查看状态与断点续刷进度的全量备份。</p>
            <el-divider />
            <div v-if="exportCode">
                <el-input type="textarea" v-model="exportCode" :rows="4" readonly />
                <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
                    <el-button type="primary" size="small" @click="copyCode">复制到剪贴板</el-button>
                    <el-button type="success" size="small" @click="downloadAllBackup">下载 JSON 备份</el-button>
                </div>
            </div>
            <div v-else style="display:flex;gap:8px;flex-wrap:wrap">
                <el-button type="primary" @click="generateExportCode">生成同步码</el-button>
                <el-button type="success" @click="downloadAllBackup">直接下载 JSON 备份</el-button>
            </div>
        </el-dialog>

        <!-- 导入同步码对话框 -->
        <el-dialog v-model="importDialogVisible" title="导入全量数据" width="500px">
            <el-radio-group v-model="importMode" size="small" style="margin-bottom:12px">
                <el-radio-button value="code">粘贴同步码</el-radio-button>
                <el-radio-button value="file">上传 JSON 备份</el-radio-button>
            </el-radio-group>
            <el-input v-if="importMode === 'code'" type="textarea" v-model="importCode" :rows="4" placeholder="粘贴同步码" />
            <el-upload v-else :auto-upload="false" :limit="1" accept=".json,.txt"
                :on-change="handleBackupFileChange" :on-remove="clearBackupFile">
                <template #trigger>
                    <el-button type="primary" size="small">选择备份文件 (.json)</el-button>
                </template>
            </el-upload>
            <div v-if="importPreview" style="margin-top:16px">
                <el-alert type="info" :closable="false">
                    <div>收藏夹: +{{ importPreview.summary.likeAdded }} 道</div>
                    <div>错题本: +{{ importPreview.summary.wrongAdded }} 道</div>
                    <div>标记: +{{ importPreview.summary.markAdded }} 道</div>
                    <div>学习记录: {{ importPreview.summary.recordsMerged }} 条</div>
                    <div>考试记录: +{{ importPreview.summary.examAdded }} 条</div>
                    <div v-if="importPreview.summary.studySessionsMerged > 0">断点与续刷进度: {{ importPreview.summary.studySessionsMerged }} 项</div>
                </el-alert>
            </div>
            <template #footer>
                <el-button @click="importDialogVisible = false">取消</el-button>
                <el-button type="primary" @click="parseImportCode" :disabled="importMode === 'code' ? !importCode.trim() : !importFile">
                    解析数据
                </el-button>
                <el-button type="success" @click="confirmImport" :disabled="!importPreview">
                    确认导入
                </el-button>
            </template>
        </el-dialog>
    </div>
</template>

<script>
import { useQuestionStore } from '@/stores/question';
import { ElMessage } from 'element-plus';
import {
    encodeAllData, decodeAllData, collectViewedStates, mergeAllData, restoreViewedStates,
    collectStudyStates, restoreStudyStates, allDataToJsonFile, parseAllDataFile
} from '@/utils/favoritesSync';
import { isStatsEnabled, setStatsEnabled } from '@/utils/wrongStats';
import { probeChromeDecisions, askDecisionsChrome } from '@/utils/jev';
import { getWebMcpStatus, runWebMcpSelfTest } from '@/utils/webmcp';
import { Message } from '@element-plus/icons-vue';

export default {
    components: { Message },
    setup() { return { store: useQuestionStore() } },
    data() {
        return {
            exportDialogVisible: false,
            exportCode: '',
            importDialogVisible: false,
            importMode: 'code',
            importCode: '',
            importFile: null,
            importPreview: null,
            isSyncHighlight: false,
            statsEnabled: isStatsEnabled(),
            // 端侧决策引擎状态（Chrome 157+ Decisions API，休眠预留通道）
            engineApi: false,
            engineZh: 'unavailable',
            engineEn: 'unavailable',
            engineRunning: false,
            engineResult: '',
            // WebMCP 浏览器代理接口状态与自测
            webmcp: getWebMcpStatus(),
            webmcpTesting: false,
            webmcpResult: '',
        }
    },
    watch: {
        '$route.query.sync'(val) {
            this.handleSyncQuery(val);
        }
    },
    mounted() {
        this.handleSyncQuery(this.$route?.query?.sync);
        this.webmcp = getWebMcpStatus();
        // 轻量探测（不触发模型下载），中文绿了就是端侧通道可启用之日
        probeChromeDecisions({ languages: ['zh'] }).then(r => {
            this.engineApi = r.api;
            this.engineZh = r.availability || 'error';
        });
        probeChromeDecisions({ languages: ['en'] }).then(r => {
            this.engineApi = r.api;
            this.engineEn = r.availability || 'error';
        });
    },
    methods: {
        engineText(v) {
            return { available: '就绪', downloadable: '待下载', unavailable: '未支持', error: '探测异常' }[v] || v;
        },
        engineTagType(v) {
            return { available: 'success', downloadable: 'warning', unavailable: 'danger', error: 'info' }[v] || 'info';
        },
        // 英文小样本双问实测（noul→boolean），弱机可能 30s+，loading 兜住
        async runEngineProbe() {
            this.engineRunning = true;
            this.engineResult = '';
            const t0 = performance.now();
            const out = await askDecisionsChrome({
                state: {
                    scenario: 'Quiz app user feedback triage (on-device probe)',
                    feedback: 'The page froze for a few seconds when I submitted the mock exam, but my answers were saved.'
                },
                questions: {
                    is_bug: { type: 'noul', instructions: 'Does this user feedback describe a functional problem (bug) rather than a feature request?' },
                    urgent: { type: 'noul', instructions: 'Does this problem need urgent attention (data loss or blocking usage)?' }
                },
                languages: ['en'],
                timeoutMs: 120000
            });
            const ms = Math.round(performance.now() - t0);
            this.engineRunning = false;
            if (!out) {
                this.engineResult = `实测未完成（${ms}ms，超时或引擎异常）`;
                return;
            }
            const pct = v => (v == null ? '—' : Math.round(v * 100) + '%');
            this.engineResult = `端侧实测 ${ms}ms · 功能问题 ${pct(out.is_bug && out.is_bug.value)} · 需紧急处理 ${pct(out.urgent && out.urgent.value)}`;
        },
        async runWebMcpProbe() {
            this.webmcpTesting = true;
            this.webmcpResult = '';
            const res = await runWebMcpSelfTest('get_study_stats', {});
            this.webmcp = getWebMcpStatus();
            this.webmcpTesting = false;
            if (!res.ok) {
                this.webmcpResult = `自测未通过（${res.durationMs}ms）：${res.error || '未知异常'}`;
                return;
            }
            const kpis = res.data?.kpis || {};
            const modeLabel = res.mode === 'native' ? '原生 WebMCP' : '本地 Handler';
            this.webmcpResult = `${modeLabel}自测通过 ${res.durationMs}ms · 累计作答 ${kpis.totalAttempts ?? 0} 次 · 错题 ${res.data?.counts?.wrong ?? 0} 道 · 收藏 ${res.data?.counts?.favorites ?? 0} 道`;
        },
        onStatsToggle(value) {
            setStatsEnabled(value);
            ElMessage.success(value ? '已参与匿名错题统计共享' : '已关闭共享，未上送数据已丢弃');
        },
        handleSyncQuery(syncParam) {
            if (!syncParam) {
                this.isSyncHighlight = false;
                return;
            }
            this.isSyncHighlight = true;
            if (syncParam === 'export') {
                this.showExportDialog();
                this.generateExportCode();
            } else if (syncParam === 'import') {
                this.showImportDialog();
            }
        },
        showExportDialog() {
            this.exportCode = '';
            this.exportDialogVisible = true;
        },
        buildExportPayload() {
            return {
                wrongQuestions: this.store.wrongQuestions,
                likeList: this.store.likeList,
                markList: this.store.markList,
                userRecords: this.store.userRecords,
                examHistory: this.store.examHistory,
                viewedStates: collectViewedStates(),
                studyStates: collectStudyStates()
            };
        },
        generateExportCode() {
            this.exportCode = encodeAllData(this.buildExportPayload());
        },
        downloadAllBackup() {
            const { blob, filename } = allDataToJsonFile(this.buildExportPayload());
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        copyCode() {
            navigator.clipboard.writeText(this.exportCode).then(() => {
                ElMessage.success('已复制到剪贴板');
            }).catch(() => {
                const textarea = document.createElement('textarea');
                textarea.value = this.exportCode;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                ElMessage.success('已复制到剪贴板');
            });
        },
        showImportDialog() {
            this.importMode = 'code';
            this.importCode = '';
            this.importFile = null;
            this.importPreview = null;
            this.importDialogVisible = true;
        },
        handleBackupFileChange(file) {
            this.importFile = file.raw;
            this.importPreview = null;
        },
        clearBackupFile() {
            this.importFile = null;
            this.importPreview = null;
        },
        async parseImportCode() {
            try {
                const decoded = this.importMode === 'file'
                    ? await parseAllDataFile(this.importFile)
                    : decodeAllData(this.importCode.trim());
                const existing = {
                    wrongQuestions: this.store.wrongQuestions,
                    likeList: this.store.likeList,
                    markList: this.store.markList,
                    userRecords: this.store.userRecords,
                    examHistory: this.store.examHistory,
                    viewedStates: collectViewedStates(),
                    studyStates: collectStudyStates()
                };
                const { merged, summary } = mergeAllData(existing, decoded.data);
                this.importPreview = { merged, summary };
            } catch (e) {
                ElMessage.error('解析失败：' + e.message);
            }
        },
        confirmImport() {
            if (!this.importPreview) return;
            const { merged } = this.importPreview;
            this.store.wrongQuestions = merged.wrongQuestions;
            this.store.likeList = merged.likeList;
            this.store.markList = merged.markList;
            this.store.userRecords = merged.userRecords;
            this.store.examHistory = merged.examHistory;
            restoreViewedStates(merged.viewedStates);
            restoreStudyStates(merged.studyStates);
            ElMessage.success('数据导入成功，请刷新页面以生效');
            this.importDialogVisible = false;
            this.importPreview = null;
        }
    }
}
</script>

<style lang="scss" scoped>
#aboutUs {
    width: 100%;
    min-height: calc(100dvh / var(--app-zoom, 1));
    box-sizing: border-box;
    padding: 16px 24px;
    display: flex;
    justify-content: center;
    align-items: center;

    .info-card {
        width: 100%;
        max-width: 1080px;
        box-sizing: border-box;
        background-color: #FFFFFF;
        border-radius: 20px;
        box-shadow: 0 10px 30px rgba(108, 93, 211, 0.1);
        padding: 20px 28px 16px;
        font-family: 'HarmonyOS Sans SC', '思源黑体', sans-serif;
        text-align: center;
        animation: fadeInUp 0.5s ease-out forwards;
        opacity: 0;
        transform: translateY(20px);

        .logo-section {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px 16px;
            padding-bottom: 14px;
            margin-bottom: 16px;
            border-bottom: 1px solid #f0eff6;

            .logo-brand {
                display: flex;
                align-items: center;
                gap: 14px;
                text-align: left;
            }

            .app-logo {
                width: 48px;
                height: 48px;
                border-radius: 12px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            }

            .app-name {
                font-size: 22px;
                font-weight: bold;
                color: #333;
                margin: 0 0 2px;
                line-height: 1.2;
            }

            .app-desc {
                font-size: 13px;
                color: #888;
                margin: 0;
            }

            .contact-pill {
                display: flex;
                align-items: center;
                gap: 8px;

                .contact-label {
                    font-size: 12px;
                    font-weight: 600;
                    color: #888;
                }

                .contact-email {
                    font-size: 13px;
                    color: #333;
                    font-weight: 500;
                    font-family: monospace;
                    background: #f5f5f5;
                    border: 1px solid #eaeaf2;
                    padding: 5px 11px;
                    border-radius: 8px;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                }
            }
        }

        .content-section {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 16px 24px;
            text-align: left;

            .info-item {
                .label {
                    font-size: 12.5px;
                    color: #6C5DD3;
                    font-weight: bold;
                    margin-bottom: 5px;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                }

                .text {
                    font-size: 13px;
                    color: #555;
                    line-height: 1.55;
                }

                .sync-actions {
                    margin-top: 8px;
                    display: flex;
                    flex-wrap: wrap;
                    gap: 8px;
                    align-items: center;
                }

                .probe-line {
                    margin-top: 6px;
                    font-size: 12px;
                    color: #888;
                    line-height: 1.45;
                }

                .tools-line {
                    word-break: break-word;
                }

                &.sync-card {
                    padding: 12px 14px;
                    margin: -12px -14px;
                    border-radius: 12px;
                    border: 1px solid #d8d0f6;
                    background: #faf8ff;
                    transition: border-color 0.2s ease, box-shadow 0.2s ease;
                }

                &.is-sync-highlight {
                    border-color: #6C5DD3;
                    box-shadow: 0 0 0 2px rgba(108, 93, 211, 0.16);
                }
            }
        }

        .footer {
            margin-top: 14px;
            padding-top: 10px;
            border-top: 1px solid #eee;
            color: #999;
            font-size: 12px;
        }
    }
}

// 平板退回两列，窄屏退回单列，保持可读
@media (max-width: 960px) {
    #aboutUs .info-card .content-section {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 640px) {
    #aboutUs {
        padding: 12px 14px;
        align-items: flex-start;
    }

    #aboutUs .info-card {
        padding: 18px 18px 14px;
    }

    #aboutUs .info-card .content-section {
        grid-template-columns: 1fr;
    }
}

@keyframes fadeInUp {
    to {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>
