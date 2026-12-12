// 题目列表导出：CSV（Excel 可直接打开）与 Word（HTML 形式的 .doc，Word / WPS 均可打开）。
// 纯函数负责构造文本，download* 负责触发浏览器下载。
import { getQuestionType, TYPE_LABEL } from '@/utils/questionType'

const LETTERS = 'ABCDEFGHIJKL'

function typeLabel(q) {
  const t = getQuestionType(q)
  return t ? TYPE_LABEL[t] : ''
}

function optionList(q) {
  return Array.isArray(q.option) ? q.option : []
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

/** 构造 CSV 文本：序号、题型、题干、选项 A..、答案。带 UTF-8 BOM，避免 Excel 打开中文乱码。 */
export function buildCsv(questions = [], { withAnswer = true } = {}) {
  const maxOpt = Math.max(0, ...questions.map(q => optionList(q).length))
  const header = ['序号', '题型', '题干']
  for (let i = 0; i < maxOpt; i++) header.push('选项' + (LETTERS[i] || i + 1))
  if (withAnswer) header.push('答案')
  const rows = [header]
  questions.forEach((q, idx) => {
    const opts = optionList(q)
    const row = [idx + 1, typeLabel(q), q.questionStem || '']
    for (let i = 0; i < maxOpt; i++) row.push(opts[i] ?? '')
    if (withAnswer) row.push(q.answer ?? '')
    rows.push(row)
  })
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** 构造 Word 可打开的 HTML 文档 */
export function buildWordHtml(questions = [], title = '题库', { withAnswer = true } = {}) {
  const body = questions.map((q, idx) => {
    const opts = optionList(q)
    const label = typeLabel(q)
    const optHtml = opts.length > 2
      ? opts.map((o, i) => `<p style="margin:2px 0 2px 2em">${LETTERS[i] || i + 1}. ${esc(o)}</p>`).join('')
      : ''
    const ans = withAnswer ? `<p style="margin:2px 0 2px 2em;color:#2a6">答案：${esc(q.answer)}</p>` : ''
    return `<p style="margin:10px 0 2px"><b>${idx + 1}、${label ? '[' + label + '] ' : ''}${esc(q.questionStem)}</b></p>${optHtml}${ans}`
  }).join('')
  return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" ' +
    'xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>' + esc(title) + '</title></head>' +
    `<body style="font-family:'Microsoft YaHei',SimSun,sans-serif;font-size:12pt"><h2>${esc(title)}</h2>${body}</body></html>`
}

function safeName(s) {
  return String(s || '题库').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)
}

function download(content, mime, filename) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsv(questions, title, opts) {
  download(buildCsv(questions, opts), 'text/csv;charset=utf-8', safeName(title) + '.csv')
}

export function downloadWord(questions, title, opts) {
  download(buildWordHtml(questions, title, opts), 'application/msword', safeName(title) + '.doc')
}
