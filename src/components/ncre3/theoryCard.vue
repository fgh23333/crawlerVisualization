<template>
  <div class="theory-card" :class="{ 'is-resume-target': isResumeTarget }">
    <div class="card-header">
      <span class="seq-badge">{{ index + 1 }}</span>
      <el-tag size="small" :type="question.type === 'trueOrFalse' ? 'warning' : 'primary'">
        {{ typeLabel }}
      </el-tag>
      <span v-if="recordBadge" class="record-tag" :class="'record-' + recordBadge.status">
        {{ recordBadge.label }}
      </span>
      <div class="actions">
        <el-button :type="store.isLiked(question.id) ? 'warning' : 'default'" circle size="small" @click="toggleLike">
          <el-icon><Star /></el-icon>
        </el-button>
        <el-button :type="store.isWrong(question.id) ? 'danger' : 'default'" circle size="small" @click="toggleWrong">
          <el-icon><Flag /></el-icon>
        </el-button>
      </div>
    </div>

    <div class="question-stem">{{ question.questionStem }}</div>

    <!-- 练习模式 -->
    <template v-if="practiceMode">
      <!-- 判断题 -->
      <div v-if="question.type === 'trueOrFalse'" class="practice-area">
        <el-radio-group v-model="practiceAnswer" @change="submitPractice" :disabled="!!activeResult">
          <el-radio v-for="opt in question.option" :key="opt" :label="opt">{{ opt }}</el-radio>
        </el-radio-group>
      </div>
      <!-- 单选题 -->
      <div v-else-if="question.type === 'singleChoice'" class="practice-area">
        <el-radio-group v-model="practiceAnswer" @change="submitPractice" :disabled="!!activeResult">
          <div v-for="(opt, i) in question.option" :key="i" class="practice-option">
            <el-radio :label="labels[i]">{{ labels[i] }}、{{ opt }}</el-radio>
          </div>
        </el-radio-group>
      </div>
      <!-- 多选题 -->
      <div v-else-if="question.type === 'multipleChoice'" class="practice-area">
        <el-checkbox-group v-model="practiceAnswers" :disabled="!!activeResult">
          <div v-for="(opt, i) in question.option" :key="i" class="practice-option">
            <el-checkbox :label="labels[i]">{{ labels[i] }}、{{ opt }}</el-checkbox>
          </div>
        </el-checkbox-group>
        <el-button v-if="!activeResult" type="primary" size="small" @click="submitMultiPractice"
          :disabled="practiceAnswers.length === 0" style="margin-top: 8px;">确认提交</el-button>
      </div>
      <!-- 练习结果 -->
      <div v-if="activeResult" class="practice-result">
        <span class="result-tag" :class="activeResult.isCorrect ? 'result-true' : 'result-false'">
          {{ activeResult.isCorrect ? '回答正确' : '回答错误' }}
        </span>
        <span class="your-answer">你的答案：{{ activeResult.userAnswer }}</span>
        <span class="correct-answer" v-if="!activeResult.isCorrect">正确答案：{{ question.answer }}</span>
      </div>
    </template>

    <!-- 普通模式 -->
    <template v-else>
      <div class="options">
        <div v-for="(opt, i) in question.option" :key="i" class="option-item">
          <span class="option-label" :class="{ highlight: showAnswer && isOptionCorrect(i) }">{{ labels[i] }}、</span>
          <span class="option-text" :class="{ highlight: showAnswer && isOptionCorrect(i) }">{{ opt }}</span>
        </div>
      </div>

      <div v-if="showAnswer" class="answer-area">
        <span class="color-bar"></span>
        <span class="correct-answer">正确答案：{{ question.answer }}</span>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Star, Flag } from '@element-plus/icons-vue'
import { useNcre3Store } from '@/stores/ncre3'

const store = useNcre3Store()
const props = defineProps({
  question: { type: Object, required: true },
  index: { type: Number, default: 0 },
  showAnswer: { type: Boolean, default: false },
  practiceMode: { type: Boolean, default: false },
  // 可选受控属性：传入后由父组件按 question.id 持久化作答（未传入时保持组件内部非受控兼容）
  practiceResult: { type: Object, default: undefined },
  practiceAnswer: { type: [String, Array], default: undefined },
  record: { type: Object, default: null },
  isResumeTarget: { type: Boolean, default: false }
})

const emit = defineEmits(['submit-practice'])

const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

const isControlled = computed(() => props.practiceResult !== undefined)

const practiceAnswer = ref(typeof props.practiceAnswer === 'string' ? props.practiceAnswer : '')
const practiceAnswers = ref(Array.isArray(props.practiceAnswer) ? [...props.practiceAnswer] : [])
const internalResult = ref(null)

const activeResult = computed(() => (isControlled.value ? props.practiceResult : internalResult.value))

const recordBadge = computed(() => {
  if (!props.record || !(props.record.attempted > 0)) return null
  if (props.record.errorCount > 0) {
    return { label: `已刷 ${props.record.attempted}次 · 错${props.record.errorCount}次`, status: 'wrong' }
  }
  return {
    label: props.record.attempted === 1 ? '已刷 · 正确' : `已刷 ${props.record.attempted}次 · 全对`,
    status: 'mastered'
  }
})

function syncInputsFromProp(val) {
  practiceAnswer.value = typeof val === 'string' ? val : ''
  practiceAnswers.value = Array.isArray(val) ? [...val] : []
}

// 受控模式：随父组件按 question.id 恢复/重置同步输入
watch(() => [props.question.id, props.practiceAnswer], ([, val]) => {
  if (isControlled.value) {
    syncInputsFromProp(val)
  }
})

// 非受控模式（如收藏页）：切换题目或练习模式时清空内部状态
watch(() => [props.question.id, props.practiceMode], () => {
  if (!isControlled.value) {
    practiceAnswer.value = ''
    practiceAnswers.value = []
    internalResult.value = null
  }
})

const typeLabel = computed(() => {
  const map = { trueOrFalse: '判断', singleChoice: '单选', multipleChoice: '多选' }
  return map[props.question.type] || '未知'
})

function isOptionCorrect(index) {
  const q = props.question
  // 判断题答案为选项文本（正确/错误）；兼容旧持久化数据中仍是字母的答案
  if (q.type === 'trueOrFalse') {
    return q.answer === q.option[index] || q.answer === labels[index]
  }
  return q.answer.includes(labels[index])
}

function toggleLike() {
  if (store.isLiked(props.question.id)) store.removeLike(props.question.id)
  else store.addLike(props.question)
}

function toggleWrong() {
  if (store.isWrong(props.question.id)) store.removeWrong(props.question.id)
  else store.addWrong(props.question)
}

function submitPractice(val) {
  let isCorrect = false
  if (props.question.type === 'trueOrFalse') {
    // 作答值为选项文本；答案可能已归一为文本，也兼容仍是字母的旧数据
    const idx = props.question.option.indexOf(val)
    isCorrect = val === props.question.answer ||
      (idx >= 0 && labels[idx] === props.question.answer)
  } else if (props.question.type === 'singleChoice') {
    isCorrect = val === props.question.answer
  }
  if (isControlled.value) {
    emit('submit-practice', { question: props.question, userAnswer: val, isCorrect })
    return
  }
  internalResult.value = { isCorrect, userAnswer: val }
  store.recordPractice(props.question, isCorrect)
}

function submitMultiPractice() {
  const correctAnswers = props.question.answer.split('')
  const sorted = [...practiceAnswers.value].sort()
  const isCorrect = sorted.length === correctAnswers.length &&
    sorted.every((a, i) => a === correctAnswers[i])
  if (isControlled.value) {
    emit('submit-practice', {
      question: props.question,
      userAnswer: [...practiceAnswers.value],
      isCorrect
    })
    return
  }
  internalResult.value = { isCorrect, userAnswer: practiceAnswers.value.join('') }
  store.recordPractice(props.question, isCorrect)
}
</script>

<style lang="scss" scoped>
.theory-card {
  background: #fff;
  border-radius: 16px;
  padding: 18px 20px;
  margin-bottom: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
  transition: box-shadow 0.25s ease;

  &.is-resume-target {
    box-shadow: 0 0 0 2px #6C5DD3, 0 6px 20px rgba(108, 93, 211, 0.2);
  }

  .card-header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 12px;

    .record-tag {
      padding: 1px 8px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;

      &.record-mastered {
        color: #16a34a;
        background: rgba(22, 163, 74, 0.1);
        border: 1px solid rgba(22, 163, 74, 0.28);
      }

      &.record-wrong {
        color: #e11d48;
        background: rgba(225, 29, 72, 0.08);
        border: 1px solid rgba(225, 29, 72, 0.28);
      }
    }

    .seq-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 30px;
      height: 26px;
      padding: 0 8px;
      background: #6C5DD3;
      color: white;
      border-radius: 8px;
      font-size: 14px;
      font-weight: bold;
    }

    .actions {
      margin-left: auto;
      display: flex;
      gap: 4px;
    }
  }

  .question-stem {
    font-size: 16px;
    font-weight: 500;
    color: #333;
    line-height: 1.8;
    margin-bottom: 12px;
    text-align: justify;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 6px;

    .option-item {
      display: flex;
      align-items: flex-start;
      text-align: left;
      line-height: 1.6;
      font-size: 15px;
      color: #5F89D3;

      .option-label {
        flex-shrink: 0;
        font-weight: 500;
      }

      .option-text {
        word-break: break-word;
      }

      .highlight {
        color: #6C5DD3;
        font-weight: bold;
      }
    }
  }

  .answer-area {
    margin-top: 14px;
    padding-top: 10px;
    display: flex;
    align-items: center;
    gap: 8px;

    .color-bar {
      display: inline-block;
      width: 6px;
      height: 22px;
      background: #6C5DD3;
      border-radius: 3px;
      flex-shrink: 0;
    }

    .correct-answer {
      font-size: 15px;
      color: #707070;
    }
  }

  .practice-area {
    margin-top: 10px;

    .practice-option {
      margin-bottom: 6px;
      line-height: 28px;
      font-size: 15px;
      text-align: left;

      .el-radio,
      .el-checkbox {
        display: flex;
        align-items: flex-start;
        height: auto;
        white-space: normal;
      }

      .el-radio__input,
      .el-checkbox__input {
        flex: 0 0 auto;
        margin-top: 4px;
      }

      .el-radio__label,
      .el-checkbox__label {
        display: block;
        flex: 1;
        white-space: normal;
        line-height: 24px;
        text-align: left;
        word-break: break-word;
      }
    }
  }

  .practice-result {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 10px;
    font-size: 15px;

    .result-tag {
      font-weight: bold;
      padding: 2px 10px;
      border-radius: 6px;
    }

    .result-true {
      color: #0BDE00;
      background: #f0fff0;
    }

    .result-false {
      color: #FF3B3B;
      background: #fff0f0;
    }

    .your-answer {
      color: #707070;
    }

    .correct-answer {
      color: #5F89D3;
      font-weight: 500;
    }
  }
}
</style>
