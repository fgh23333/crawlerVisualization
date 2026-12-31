<template>
    <div id="favorites">
        <div class="titleCover">
            <span class="title">收藏夹</span>
            <div class="controls">
                <el-select v-model="value" placeholder="全部题目" size="small" class="type-select" :teleported="false">
                    <el-option v-for="item in options" :key="item.value" :label="item.label" :value="item.value">
                    </el-option>
                </el-select>
                <el-checkbox-group v-model="selectedTypes" size="small" class="typeSelector" :disabled="drillActive">
                    <el-checkbox-button v-for="item in questionType" :key="item.value" :label="item.label">{{ item.value
                        }}</el-checkbox-button>
                </el-checkbox-group>
                <el-button type="danger" size="small" class="clearBtn" :disabled="drillActive" @click="clearList">清空当前列表</el-button>
                <el-button type="primary" size="small" @click="showExportDialog">导出收藏</el-button>
                <el-button type="success" size="small" @click="showImportDialog">导入收藏</el-button>
                <el-button v-if="aiStore.isSupported" size="small" class="ai-summary-btn" @click="showAiDialog">AI 归纳</el-button>
            </div>
        </div>
        <div class="wrong-toolbar" v-if="value === 'wrong'">
            <!-- 错题排序：错误次数降序为默认（错得最多的先攻克），可切换复习调度/最近收录 -->
            <el-radio-group v-model="wrongSort" size="small" :disabled="drillActive">
                <el-radio-button value="count">错误最多</el-radio-button>
                <el-radio-button value="due">复习优先</el-radio-button>
                <el-radio-button value="recent">最近收录</el-radio-button>
            </el-radio-group>
            <span class="review-hint" v-if="wrongHint && !drillActive">{{ wrongHint }}</span>
            <el-button v-if="!drillActive" size="small" type="primary" plain class="drill-start-btn"
                :disabled="filteredBaseWrongList.length === 0"
                title="逐轮重刷做错的题，直到本轮全对；原错题记录完整保留"
                @click="startRoundDrill">
                多轮刷错题
            </el-button>
            <el-button v-else size="small" plain class="drill-exit-btn" @click="exitRoundDrill">
                退出多轮
            </el-button>
        </div>

        <!-- 多轮刷错题状态条 -->
        <div v-if="value === 'wrong' && drillActive" class="drill-banner" :class="'is-' + drillProgress.outcome">
            <div class="drill-main">
                <span class="drill-round-badge">第 {{ drillProgress.round }} 轮</span>
                <span class="drill-stats">
                    本轮 {{ drillProgress.answered }}/{{ drillProgress.total }} 题
                    <template v-if="drillProgress.answered > 0">
                        · 对 <strong>{{ drillProgress.correct }}</strong>
                        · 错 <strong class="is-wrong">{{ drillProgress.wrong }}</strong>
                    </template>
                </span>
                <span class="drill-keep-note">错题本全部 {{ store.wrongQuestions.length }} 题完整保留</span>
            </div>
            <div v-if="drillState.history && drillState.history.length" class="drill-history">
                <span v-for="h in drillState.history" :key="h.round" class="drill-history-chip">
                    第{{ h.round }}轮：{{ h.correct }}对{{ h.wrong }}错
                </span>
            </div>
            <div v-if="drillProgress.outcome === 'has_wrong'" class="drill-outcome">
                <span>第 {{ drillProgress.round }} 轮已完成，仍有 <strong>{{ drillProgress.wrong }}</strong> 题做错。</span>
                <el-button size="small" type="primary" @click="nextRoundDrill">
                    进入第 {{ drillProgress.round + 1 }} 轮（重刷 {{ drillProgress.wrong }} 题）
                </el-button>
            </div>
            <div v-else-if="drillProgress.outcome === 'all_cleared'" class="drill-outcome is-success">
                <span>🎉 第 {{ drillProgress.round }} 轮 {{ drillProgress.total }} 题全部答对！原错题本全部 {{ store.wrongQuestions.length }} 题仍完整保留。</span>
                <div class="drill-actions">
                    <el-button size="small" type="primary" plain @click="startRoundDrill">再从第 1 轮刷</el-button>
                    <el-button size="small" @click="exitRoundDrill">退出多轮</el-button>
                </div>
            </div>
            <div v-else-if="drillProgress.wrong > 0" class="drill-outcome is-inline">
                <el-button size="small" type="warning" plain @click="nextRoundDrill">
                    提前进入第 {{ drillProgress.round + 1 }} 轮（重刷当前 {{ drillProgress.wrong }} 道错题）
                </el-button>
            </div>
        </div>
        <!-- 普通练习模式快捷引导：已产生错题时可直接把错题带入第 2 轮 -->
        <div v-else-if="value === 'wrong' && normalModeWrongList.length > 0" class="drill-banner is-hint">
            <div class="drill-main">
                <span class="drill-stats">
                    当前练习做错 <strong class="is-wrong">{{ normalModeWrongList.length }}</strong> 题，可只针对这些错题进入第 2 轮重刷
                </span>
                <span class="drill-keep-note">错题本全部 {{ store.wrongQuestions.length }} 题完整保留</span>
            </div>
            <div class="drill-actions">
                <el-button size="small" type="primary" @click="startDrillFromNormalWrong">
                    进入第 2 轮（重刷 {{ normalModeWrongList.length }} 题）
                </el-button>
            </div>
        </div>

        <questionCard
            :subjectOptions="value"
            :favList="list"
            :selectedTypes="selectedTypes"
            :drill-round-key="activeDrillRoundKey"
            :drill-answers="activeDrillAnswers"
            :drill-results="activeDrillResults"
            @practice-submitted="onPracticeSubmitted"
            @practice-state-sync="onNormalPracticeSync"
            @drill-reset="onDrillReset"
        ></questionCard>

        <!-- 导出对话框 -->
        <el-dialog v-model="exportDialogVisible" title="导出收藏" width="500px">
            <p>共 {{ exportCount }} 道题目</p>
            <el-divider />
            <div class="sync-section">
                <h4>方式一：复制文本代码</h4>
                <el-input type="textarea" v-model="exportCode" :rows="3" readonly />
                <el-button type="primary" size="small" @click="copyCode" style="margin-top:8px">
                    复制到剪贴板
                </el-button>
            </div>
            <el-divider />
            <div class="sync-section">
                <h4>方式二：下载JSON文件</h4>
                <el-button type="primary" size="small" @click="downloadJson">
                    下载文件
                </el-button>
            </div>
        </el-dialog>

        <!-- 导入对话框 -->
        <el-dialog v-model="importDialogVisible" title="导入收藏" width="500px">
            <el-radio-group v-model="importMode" style="margin-bottom:16px">
                <el-radio-button value="code">粘贴文本代码</el-radio-button>
                <el-radio-button value="file">上传JSON文件</el-radio-button>
            </el-radio-group>

            <div v-if="importMode === 'code'">
                <el-input type="textarea" v-model="importCode" :rows="4" placeholder="粘贴导出时复制的文本代码" />
            </div>

            <div v-if="importMode === 'file'">
                <el-upload ref="uploadRef" :auto-upload="false" :limit="1" accept=".json"
                    :on-change="handleFileChange" :on-remove="clearImportFile">
                    <template #trigger>
                        <el-button type="primary" size="small">选择JSON文件</el-button>
                    </template>
                </el-upload>
            </div>

            <div v-if="importPreview" style="margin-top:16px">
                <el-alert type="info" :closable="false" :title="`即将导入 ${importPreview.count} 道题目`" />
            </div>

            <template #footer>
                <el-button @click="importDialogVisible = false">取消</el-button>
                <el-button type="primary" @click="parseImport" :disabled="!canParse">
                    解析数据
                </el-button>
                <el-button type="success" @click="confirmImport" :disabled="!importPreview">
                    确认导入
                </el-button>
            </template>
        </el-dialog>

        <!-- 端侧 AI 归纳对话框（Beta，本地生成） -->
        <el-dialog v-model="aiDialogVisible" title="AI 归纳总结（Beta · 本地端侧生成）" width="620px"
            @close="onAiDialogClose">
            <div class="ai-summary-desc">
                将按科目对当前列表（共 {{ list.length }} 题）分组归纳，梳理高频考点与易错方向。全程本地生成，数据不出浏览器；结果按列表内容缓存，题目或错题无变化时秒出缓存。
            </div>
            <div class="ai-summary-body">
                <el-skeleton v-if="aiSummarizing && !aiSummaryText" :rows="6" animated />
                <template v-else-if="aiSummaryText">
                    <div v-html="aiSummaryHtml"></div>
                    <span v-if="aiSummarizing" class="typing-cursor">▍</span>
                </template>
                <el-empty v-else description="点击下方按钮开始归纳" :image-size="80" />
            </div>
            <template #footer>
                <el-button v-if="aiSummarizing" type="warning" plain @click="aiStore.abortTask()">停止</el-button>
                <el-button v-else type="primary" @click="runAiSummary">{{ aiSummarized ? '重新归纳' : '开始归纳' }}</el-button>
            </template>
        </el-dialog>
    </div>
</template>

<script>
import questionCard from '@/components/questionCard.vue';
import { useQuestionStore } from '@/stores/question';
import { useAiStore } from '@/stores/ai';
import { ElMessageBox, ElMessage } from 'element-plus';
import { decodeFavorites, parseFavoritesFile } from '@/utils/favoritesSync';
import { sortWrongByDue, sortWrongByCount, countDue } from '@/utils/mastery';
import { getQuestionType } from '@/utils/questionType';
import {
    createDrillState,
    recordDrillResult,
    getDrillProgress,
    advanceDrillRound,
    getDrillRoundKey,
    getNormalModeWrongQuestions,
    mergeUniqueQuestions,
    saveDrillState,
    loadDrillState,
    clearDrillState
} from '@/utils/wrongRoundDrill';
import { marked } from 'marked';
import { buildFavoritesSummaryPrompt } from '@/utils/builtinAI';

export default {
    setup() { return { store: useQuestionStore(), aiStore: useAiStore() } },
    data() {
        return {
            questionType: [
                {
                    value: '判断',
                    label: 'rightWrong'
                },
                {
                    value: '单选',
                    label: 'singleChoice'
                },
                {
                    value: '多选',
                    label: 'multipleChoice'
                },
                {
                    value: '填空',
                    label: 'fillingBlank'
                }
            ],
            selectedTypes: ['rightWrong', 'singleChoice', 'multipleChoice', 'fillingBlank'],
            options: [
                {
                    value: 'all',
                    label: '全部'
                },
                {
                    value: 'wrong',
                    label: '错题'
                },
                {
                    value: 'favorites',
                    label: '我的收藏'
                },
                {
                    value: 'marked',
                    label: '我的标记'
                }
            ],
            subjects: [
                {
                    value: '',
                    label: '全部题目'
                },
                {
                    value: 'Marx',
                    label: '马原'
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
                    value: 'ORH',
                    label: '改开史'
                },
                {
                    value: 'NCH',
                    label: '新中国史'
                },
                {
                    value: '社主史',
                    label: 'SDH',
                },
                {
                    value: '党史',
                    label: 'CCPH',
                }
            ],
            value: 'all',
            // 导出
            exportDialogVisible: false,
            exportCode: '',
            exportCount: 0,
            exportBlob: null,
            exportFilename: '',
            // 导入
            importDialogVisible: false,
            importMode: 'code',
            importCode: '',
            importFile: null,
            importPreview: null,
            // 端侧 AI 归纳（会话级，不持久化）
            aiDialogVisible: false,
            aiSummaryText: '',
            aiSummaryHtml: '',
            aiSummarizing: false,
            aiSummarized: false,
            // 错题 tab 排序快照：切入时冻结一次，tab 会话内不重排
            wrongSnapshot: null,
            // 错题排序方式：count 错误次数降序（默认）/ due 到期复习置顶 / recent 最近收录在前；
            // 选择持久化，尊重用户上次的浏览习惯
            wrongSort: ['due', 'recent'].includes(localStorage.getItem('qb_wrong_sort'))
                ? localStorage.getItem('qb_wrong_sort')
                : 'count',
            // 60s 心跳时钟：只刷新「待复习」提示数字，不触碰列表顺序
            nowTs: Date.now(),
            // 多轮刷错题会话状态（只操作当前轮次快照，不修改 store.wrongQuestions）
            drillState: null,
            // 普通练习模式下从 questionCard 同步来的作答结果，用于快捷启动第 2 轮
            normalPracticeResults: {},
        }
    },
    created() {
        const savedDrill = loadDrillState();
        if (savedDrill && this.store.wrongQuestions.length > 0) {
            this.drillState = savedDrill;
            this.value = 'wrong';
        }
        if (this.value === 'wrong') this.rebuildWrongSnapshot();
        this._nowTimer = setInterval(() => { this.nowTs = Date.now(); }, 60 * 1000);
    },
    watch: {
        value(val) {
            if (val === 'wrong') this.rebuildWrongSnapshot();
        },
        // 切换排序立即生效（重拍快照）并持久化选择
        wrongSort(val) {
            try { localStorage.setItem('qb_wrong_sort', val) } catch { /* 存储不可用时仅本会话生效 */ }
            if (this.value === 'wrong') this.rebuildWrongSnapshot();
        },
        // 清空错题本时同步清空快照与多轮会话；长度非 0 的变化不触发，避免练习中途重排
        'store.wrongQuestions.length'(len) {
            if (len === 0) {
                this.wrongSnapshot = [];
                if (this.drillState) {
                    this.drillState = null;
                    clearDrillState();
                }
            }
        }
    },
    computed: {
        drillActive() {
            return Boolean(this.drillState && this.drillState.active);
        },
        drillProgress() {
            return getDrillProgress(this.drillState);
        },
        activeDrillRoundKey() {
            return this.value === 'wrong' && this.drillActive ? getDrillRoundKey(this.drillState) : '';
        },
        activeDrillAnswers() {
            return this.value === 'wrong' && this.drillActive ? (this.drillState.answers || {}) : null;
        },
        activeDrillResults() {
            return this.value === 'wrong' && this.drillActive ? (this.drillState.results || {}) : null;
        },
        baseWrongList() {
            return this.wrongSnapshot || this.store.wrongQuestions;
        },
        filteredBaseWrongList() {
            const types = Array.isArray(this.selectedTypes) ? this.selectedTypes : [];
            if (!types.length) return this.baseWrongList;
            return this.baseWrongList.filter(q => types.includes(getQuestionType(q)));
        },
        normalModeWrongList() {
            if (this.drillActive) return [];
            return getNormalModeWrongQuestions(this.filteredBaseWrongList, this.normalPracticeResults);
        },
        list() {
            switch (this.value) {
                case 'all':
                    return mergeUniqueQuestions(
                        this.store.likeList,
                        this.store.wrongQuestions,
                        this.store.markList
                    );
                case 'favorites':
                    return this.store.likeList;
                case 'marked':
                    return this.store.markList;
                case 'wrong':
                    // 多轮刷错题激活时使用本轮快照队列，绝不删改原错题本
                    if (this.drillActive) return this.drillState.queue;
                    // 快照优先（冻结的排序）；未初始化时回退原始插入序
                    return this.baseWrongList;
                default:
                    return [];
            }
        },
        // 到期待复习数：活数据 + 活时钟（答对到期题后立即减 1，顺序仍冻结）
        dueCount() {
            return countDue(this.store.wrongQuestions, this.store.userRecords, this.nowTs);
        },
        // 排序提示语（错题 tab 专用）
        wrongHint() {
            if (this.wrongSort === 'count') return '按错误次数从多到少排列';
            if (this.wrongSort === 'recent') return '最近收录的排最上';
            return this.dueCount > 0 ? `今日待复习：${this.dueCount} 题（已置顶）` : '';
        },
        canParse() {
            if (this.importMode === 'code') {
                return this.importCode.trim().length > 0;
            }
            return this.importFile !== null;
        }
    },
    beforeUnmount() {
        // 离开收藏页：中断进行中的归纳任务并清理节流定时器
        this.aiStore.abortTask();
        if (this._summaryTimer) clearTimeout(this._summaryTimer);
        if (this._nowTimer) clearInterval(this._nowTimer);
    },
    methods: {
        // 重建错题排序快照：按当前排序方式冻结一次（练习/复习中列表不重排）
        rebuildWrongSnapshot() {
            const list = this.store.wrongQuestions;
            if (this.wrongSort === 'count') {
                // 错误次数降序：错得最多的排最上（userRecords.errorCount 联结，无记录按 0）
                this.wrongSnapshot = sortWrongByCount(list, this.store.userRecords);
            } else if (this.wrongSort === 'recent') {
                // upsert 追加式插入 → 逆序即最近收录在前
                this.wrongSnapshot = [...list].reverse();
            } else {
                // 复习优先：到期在前、未到期在后，组内保持插入序
                this.wrongSnapshot = sortWrongByDue(list, this.store.userRecords);
            }
        },
        // ── 多轮刷错题（只操作当前轮次快照，保留全部错题记录）──────────
        startRoundDrill() {
            this.rebuildWrongSnapshot();
            const pool = this.filteredBaseWrongList;
            if (!pool.length) {
                ElMessage.warning('当前筛选条件下没有可刷的错题');
                return;
            }
            const state = createDrillState(pool, { round: 1, initialTotal: pool.length });
            this.drillState = state;
            saveDrillState(state);
            ElMessage.success(`已开启第 1 轮刷错题（共 ${state.queue.length} 题，原错题记录完整保留）`);
        },
        startDrillFromNormalWrong() {
            const wrongItems = this.normalModeWrongList;
            if (!wrongItems.length) return;
            const totalBefore = this.filteredBaseWrongList.length;
            const answeredBefore = this.filteredBaseWrongList.filter(q =>
                Object.prototype.hasOwnProperty.call(this.normalPracticeResults, String(q.id))
            ).length;
            const correctBefore = Math.max(0, answeredBefore - wrongItems.length);
            const state = createDrillState(wrongItems, {
                round: 2,
                initialTotal: totalBefore,
                history: [{
                    round: 1,
                    total: totalBefore,
                    answered: answeredBefore,
                    correct: correctBefore,
                    wrong: wrongItems.length
                }]
            });
            this.drillState = state;
            saveDrillState(state);
            ElMessage.success(`已将 ${wrongItems.length} 道错题带入第 2 轮重刷`);
        },
        nextRoundDrill() {
            if (!this.drillState) return;
            const next = advanceDrillRound(this.drillState, { onlyWrong: true });
            if (!next) {
                ElMessage.success('本轮没有做错的题啦！');
                return;
            }
            this.drillState = next;
            saveDrillState(next);
            ElMessage.success(`进入第 ${next.round} 轮，仅重刷上一轮做错的 ${next.queue.length} 题`);
        },
        exitRoundDrill() {
            this.drillState = null;
            clearDrillState();
            this.rebuildWrongSnapshot();
            ElMessage.info('已退出多轮刷错题，全部错题已完整保留');
        },
        onPracticeSubmitted(payload) {
            if (!payload || !payload.question) return;
            if (this.drillActive && this.value === 'wrong') {
                const updated = recordDrillResult(
                    this.drillState,
                    payload.question.id,
                    payload.isCorrect,
                    payload.userAnswer
                );
                this.drillState = updated;
                saveDrillState(updated);
            }
        },
        onNormalPracticeSync(resultsMap) {
            this.normalPracticeResults = resultsMap && typeof resultsMap === 'object'
                ? { ...resultsMap }
                : {};
        },
        onDrillReset() {
            if (!this.drillState) return;
            const reset = { ...this.drillState, answers: {}, results: {} };
            this.drillState = reset;
            saveDrillState(reset);
        },
        clearList() {
            const confirmMsg = this.value === 'all'
                ? '此操作将清空全部（收藏、错题、标记）, 是否继续?'
                : '此操作将清空当前列表, 是否继续?';
            ElMessageBox.confirm(confirmMsg, '提示', {
                confirmButtonText: '确定',
                cancelButtonText: '取消',
                type: 'warning'
            }).then(() => {
                if (this.value === 'favorites') {
                    this.store.clearLikeList();
                    ElMessage({ type: 'success', message: '收藏夹已清空!' });
                } else if (this.value === 'marked') {
                    this.store.clearMarkList();
                    ElMessage({ type: 'success', message: '标记列表已清空!' });
                } else if (this.value === 'wrong') {
                    this.store.clearWrongQuestions();
                    this.drillState = null;
                    clearDrillState();
                    ElMessage({ type: 'success', message: '错题本已清空!' });
                } else if (this.value === 'all') {
                    this.store.clearLikeList();
                    this.store.clearWrongQuestions();
                    this.store.clearMarkList();
                    this.drillState = null;
                    clearDrillState();
                    ElMessage({ type: 'success', message: '所有列表已清空!' });
                }
            }).catch(() => {
                ElMessage({ type: 'info', message: '已取消删除' });
            });
        },

        // ── 导出 ──────────────────────────────────
        showExportDialog() {
            if (!this.store.likeList.length) {
                ElMessage.warning('收藏夹为空，无法导出');
                return;
            }
            const result = this.store.exportFavoritesData();
            this.exportCode = result.code;
            this.exportCount = result.likeList.length;
            this.exportBlob = result.blob;
            this.exportFilename = result.filename;
            this.exportDialogVisible = true;
        },
        copyCode() {
            navigator.clipboard.writeText(this.exportCode).then(() => {
                ElMessage.success('已复制到剪贴板');
            }).catch(() => {
                // fallback
                const textarea = document.createElement('textarea');
                textarea.value = this.exportCode;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                ElMessage.success('已复制到剪贴板');
            });
        },
        downloadJson() {
            const url = URL.createObjectURL(this.exportBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = this.exportFilename;
            a.click();
            URL.revokeObjectURL(url);
            ElMessage.success('文件下载已开始');
        },

        // ── 导入 ──────────────────────────────────
        showImportDialog() {
            this.importMode = 'code';
            this.importCode = '';
            this.importFile = null;
            this.importPreview = null;
            this.importDialogVisible = true;
        },
        handleFileChange(file) {
            this.importFile = file.raw;
        },
        clearImportFile() {
            this.importFile = null;
        },
        async parseImport() {
            try {
                if (this.importMode === 'code') {
                    this.importPreview = decodeFavorites(this.importCode.trim());
                } else {
                    this.importPreview = await parseFavoritesFile(this.importFile);
                }
            } catch (e) {
                ElMessage.error('数据解析失败：' + e.message);
            }
        },
        confirmImport() {
            if (!this.importPreview) return;
            const { added, duplicates } = this.store.importFavoritesData(this.importPreview.data);
            ElMessage.success(`导入完成：新增 ${added} 道${duplicates ? '，' + duplicates + ' 道已存在跳过' : ''}`);
            this.importDialogVisible = false;
            this.importPreview = null;
        },

        // ── 端侧 AI 归纳（Beta，完全依赖本地模型）──────────────────
        // 归纳结果缓存签名：筛选范围 + 题目 id 集合 + 累计错误数。
        // 收藏/错题或练习错误任一变化 → 签名变 → 自动重新归纳；不变则秒出缓存
        summarySignature() {
            const ids = this.list.map(q => q.id).sort().join(',');
            const errorTotal = this.list.reduce((s, q) => s + (this.store.userRecords?.[q.id]?.errorCount || 0), 0);
            return `${this.value}|${ids}|${errorTotal}`;
        },
        showAiDialog() {
            if (!this.list.length) {
                ElMessage.warning('当前列表为空，暂无可归纳的题目');
                return;
            }
            // 环境不支持时按钮不渲染（isSupported 含 after-download/downloading，
            // 首次归纳由 create() 自动触发权重下载，进度见角标/自检弹窗）
            // 打开弹窗先查缓存：签名一致直接展示上次结果（重新归纳按钮可强制重生成）
            const cached = this.aiStore.getCachedSummary(this.summarySignature());
            this.aiSummaryText = cached;
            this.aiSummaryHtml = cached ? marked.parse(cached) : '';
            this.aiSummarized = !!cached;
            this.aiDialogVisible = true;
        },
        onAiDialogClose() {
            // 关闭弹窗即停止生成
            this.aiStore.abortTask();
        },
        // 按科目分组：数量 / 高频题数 / 累计错误次数 / 题干样例（前 5 条）
        buildSummaryGroups() {
            const groups = new Map();
            this.list.forEach(q => {
                const key = q.abbreviationSubject || '未知';
                if (!groups.has(key)) {
                    groups.set(key, { subject: key, total: 0, highFreq: 0, errorTotal: 0, sampleStems: [] });
                }
                const g = groups.get(key);
                g.total += 1;
                if (q.isHighFreq) g.highFreq += 1;
                g.errorTotal += this.store.userRecords?.[q.id]?.errorCount || 0;
                if (g.sampleStems.length < 5) g.sampleStems.push(q.questionStem);
            });
            return Array.from(groups.values());
        },
        // 流式渲染节流：照 gemma.vue scheduleParse 思路
        scheduleSummaryParse() {
            if (this._summaryTimer) return;
            this._summaryTimer = setTimeout(() => {
                this._summaryTimer = null;
                this.aiSummaryHtml = marked.parse(this.aiSummaryText || '');
            }, 100);
        },
        async runAiSummary() {
            const groups = this.buildSummaryGroups();
            if (!groups.length) return;
            const prompt = buildFavoritesSummaryPrompt(groups);
            this.aiSummaryText = '';
            this.aiSummaryHtml = '';
            this.aiSummarizing = true;
            this.aiSummarized = false;
            try {
                const { text, aborted } = await this.aiStore.runTask(prompt, {
                    onDelta: (_chunk, full) => {
                        this.aiSummaryText = full;
                        this.scheduleSummaryParse();
                    }
                });
                if (aborted) {
                    // 中止：保留已生成的半截内容（一字未出则给提示文案）
                    this.aiSummaryText = this.aiSummaryText || '*（已停止生成）*';
                } else {
                    this.aiSummaryText = text;
                    this.aiStore.recordSummary(this.summarySignature(), text);        // 写入 LRU 缓存
                    groups.forEach(g => this.aiStore.recordSubjectFocus(g.subject));  // 更新个性化画像
                }
                this.aiSummaryHtml = marked.parse(this.aiSummaryText);
                this.aiSummarized = true;
            } catch (e) {
                ElMessage.error(e?.message || '端侧 AI 归纳失败');
            } finally {
                this.aiSummarizing = false;
            }
        }
    },
    components: {
        questionCard
    }
}
</script>

<style lang="scss" scoped>
.el-selector {
    top: -8px;
}

#favorites {
    .titleCover {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 20px 34px;
        height: 80px;

        .title {
            font-weight: bold;
            font-size: 30px;
            color: #6C5DD3;
            letter-spacing: 2px;
            flex-shrink: 0;
        }

        .controls {
            display: flex;
            align-items: center;
            gap: 15px;
            flex-wrap: wrap;
            justify-content: flex-end;

            .ai-summary-btn {
                background: linear-gradient(135deg, #8b7cf0, #6c5dd3);
                border-color: #6c5dd3;
                color: #fff;

                &:hover,
                &:focus {
                    background: linear-gradient(135deg, #7c6ce8, #5b4fd6);
                    border-color: #5b4fd6;
                    color: #fff;
                }
            }
        }

        .type-select {
            width: 150px;
        }

        .selector {
            .select {
                color: #5A5E70;
                font-size: 24px;
                line-height: 50px;
            }

            .select :deep(.el-input__inner) {
                border: 3px solid #6C5DD3 !important;
                border-radius: 10px !important;
                color: #5A5E70;
                font-size: 24px;
                line-height: 50px;
                font-family: '思源黑体';
                height: 40px;
                font-weight: 500;
            }

            .select :deep(.el-input__inner::placeholder) {
                color: #5A5E70;
                font-family: '思源黑体';
                font-weight: 500;
            }

            .select :deep(.el-input__icon) {
                height: auto;
            }
        }
    }

    .sync-section {
        h4 {
            margin: 8px 0;
            color: #333;
            font-size: 15px;
        }
    }

    // 错题排序工具行：排序 radio 组 + 当前排序说明 + 多轮刷错题入口
    .wrong-toolbar {
        margin: 0 34px 10px;
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;

        .review-hint {
            margin: 0;
        }

        .drill-start-btn,
        .drill-exit-btn {
            font-weight: 600;
        }
    }

    // 多轮刷错题状态条
    .drill-banner {
        margin: 0 34px 10px;
        padding: 10px 14px;
        border-radius: 12px;
        background: #f4f2ff;
        border: 1px solid #dfd8fb;
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 13.5px;
        color: #463d73;

        &.is-has_wrong {
            background: #fff7ed;
            border-color: #fed7aa;
            color: #9a3412;
        }

        &.is-all_cleared {
            background: #f0fdf4;
            border-color: #bbf7d0;
            color: #166534;
        }

        &.is-hint {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
        }

        .drill-main {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }

        .drill-round-badge {
            display: inline-block;
            padding: 2px 10px;
            border-radius: 999px;
            background: #6C5DD3;
            color: #fff;
            font-size: 12px;
            font-weight: 700;
            white-space: nowrap;
        }

        .drill-stats {
            strong {
                color: #16a34a;
            }

            strong.is-wrong {
                color: #e11d48;
            }
        }

        .drill-keep-note {
            font-size: 12px;
            color: #7c759e;
            background: rgba(108, 93, 211, 0.08);
            padding: 2px 8px;
            border-radius: 999px;
            white-space: nowrap;
        }

        .drill-history {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
        }

        .drill-history-chip {
            font-size: 12px;
            padding: 2px 8px;
            border-radius: 6px;
            background: rgba(108, 93, 211, 0.1);
            color: #5b4fd6;
        }

        .drill-outcome {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            flex-wrap: wrap;

            &.is-inline {
                justify-content: flex-start;
            }
        }

        .drill-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
    }

    // 错题本「今日待复习」提示条（FSRS-lite 到期置顶）
    .review-hint {
        margin: 0 34px 4px;
        padding: 8px 14px;
        border-radius: 10px;
        background: #efecfb;
        color: #5b4fd6;
        font-size: 13.5px;
        font-weight: 500;
        width: fit-content;
    }

    // 端侧 AI 归纳弹窗内容区（流式 markdown）
    .ai-summary-desc {
        font-size: 13px;
        color: #909399;
        line-height: 1.6;
        margin-bottom: 12px;
    }

    .ai-summary-body {
        min-height: 200px;
        max-height: calc(55vh / var(--app-zoom, 1));
        overflow-y: auto;
        border: 1px solid #ebeef5;
        border-radius: 8px;
        padding: 14px 16px;
        font-size: 13.5px;
        line-height: 1.8;
        color: #333;

        :deep(p) { margin: 0 0 8px; }

        :deep(h1),
        :deep(h2),
        :deep(h3),
        :deep(h4) {
            font-size: 15px;
            color: #5b4fd6;
            margin: 10px 0 6px;
        }

        :deep(table) {
            border-collapse: collapse;
            margin: 8px 0;
        }

        :deep(th),
        :deep(td) {
            border: 1px solid #ddd6f8;
            padding: 4px 10px;
            font-size: 12.5px;
        }

        :deep(th) { background: #efecfb; }

        :deep(code) {
            background: #eee9fc;
            color: #5b4fd6;
            padding: 1px 5px;
            border-radius: 4px;
            font-size: 12px;
        }

        :deep(ul),
        :deep(ol) {
            padding-left: 20px;
            margin: 6px 0;
        }

        .typing-cursor {
            display: inline-block;
            color: #6C5DD3;
            animation: ai-typing-blink 0.8s infinite;
        }
    }

    @keyframes ai-typing-blink {

        0%,
        100% {
            opacity: 1;
        }

        50% {
            opacity: 0;
        }
    }

    // 窄屏弹窗自适应
    @media (max-width: 600px) {
        :deep(.el-dialog) {
            width: 92vw !important;
        }
    }

    // 逐题模式下让收藏夹整页贴合视口高度，单题卡弹性撑满不产生整页滚动
    &:has(#questionCard.is-single-mode) {
        height: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        overflow: hidden;

        .titleCover {
            flex-shrink: 0;
            height: auto;
            padding: 14px 34px 8px;
        }

        .wrong-toolbar,
        .drill-banner {
            flex-shrink: 0;
            margin-bottom: 6px;
        }

        :deep(#questionCard.is-single-mode) {
            flex: 1;
            min-height: 0;
            height: auto;
        }
    }
}
</style>
