// 将打标产物（_knowledge_pilot/tags/<科目>.json + <科目>.tags.json）合成为站点静态文件
// public/knowledge/<科目>.json。用法：node scripts/build-knowledge.mjs
// 校验：标签 key 必须在标签表内、每题 1~2 个标签；不合规的条目丢弃并统计。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(process.cwd(), '_knowledge_pilot')
const OUT = join(process.cwd(), 'public', 'knowledge')
const SUBJECTS = ['Marx', 'CMH', 'Political', 'MaoIntro', 'XiIntro', 'SDH', 'NCH', 'CCPH', 'ORH']

mkdirSync(OUT, { recursive: true })
let ok = true
for (const s of SUBJECTS) {
  const tagFile = join(ROOT, 'tags', `${s}.json`)
  const mapFile = join(ROOT, `${s}.tags.json`)
  if (!existsSync(tagFile) || !existsSync(mapFile)) { console.warn(`[skip] ${s} 缺少文件`); ok = false; continue }
  const tags = JSON.parse(readFileSync(tagFile, 'utf8'))
  const raw = JSON.parse(readFileSync(mapFile, 'utf8'))
  const valid = new Set(tags.map(t => t.key))
  const map = {}
  let dropped = 0
  for (const [id, ks] of Object.entries(raw)) {
    const clean = [...new Set((ks || []).filter(k => valid.has(k)))].slice(0, 2)
    if (clean.length) map[id] = clean; else dropped++
  }
  const total = JSON.parse(readFileSync(join(ROOT, 'data', `${s}.json`), 'utf8')).length
  writeFileSync(join(OUT, `${s}.json`), JSON.stringify({ v: 1, subject: s, tags, map }))
  console.log(`${s}: 标签 ${tags.length} 个，已标注 ${Object.keys(map).length}/${total}，丢弃 ${dropped}`)
}
process.exit(ok ? 0 : 1)
