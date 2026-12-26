import { worksheet } from './render.js'
import { mkdtempSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { json, save, loadBook } from './book.js'
import { plan } from './plan.js'

const [, , command, file] = process.argv
if (!['record', 'verify', 'plan'].includes(command) || (command === 'plan' && !file)) {
  throw Error('Use record, verify or plan <rows.json>')
}
mkdirSync('.local', { recursive: true })
const temp = mkdtempSync(resolve('.local/session-'))
if (command === 'plan') rmSync('.local/plan.json', { force: true })
const record = command === 'record'
try {
  const { book, pin, refs } = await loadBook(temp, 'evidence', record)
  const cases = {}
  for (const name of ['tour', 'wide', 'lock', 'jam', 'clean']) {
    cases[name] = json('cases/' + name + '.json')
    const result = plan(cases[name], book)
    const f = 'evidence/' + name + '.plan.json'
    if (record) save(f, result)
    else assert.deepEqual(json(f), result)
    console.log(name, result.status, result.sheet?.map((r) => r.start) ?? result.blockers)
  }
  const review = { book, pin, refs, cases }
  if (record) save('evidence/review.json', review)
  else assert.deepEqual(json('evidence/review.json'), review)

  const html = worksheet(review)
  if (record) writeFileSync('desk.html', html)
  else assert.ok(html === readFileSync('desk.html', 'utf8'), 'Run record to refresh desk.html')

  if (command === 'plan') {
    const answer = plan(json(file), book)
    save('.local/plan.json', { pin, refs, answer })
    console.log(JSON.stringify(answer, null, 2))
    if (!answer.sheet) process.exitCode = 2
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
