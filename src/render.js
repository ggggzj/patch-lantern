import { readFileSync } from 'node:fs'

export function worksheet(review) {
  const read = (f) => readFileSync('src/' + f, 'utf8')
  const logic = read('plan.js').replace(/^export function /gm, 'function ')
  const data = JSON.stringify(review).replaceAll('<', '\\u003c')
  return read('desk.html').replace('// APP', () =>
    [logic, 'const review = ' + data, read('desk.js')].join('\n'),
  )
}
