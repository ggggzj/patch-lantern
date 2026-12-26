import test from 'node:test'
import assert from 'node:assert/strict'
import { json } from '../src/book.js'
import { plan, solve } from '../src/plan.js'

const { book, cases } = json('evidence/review.json')
const run = (rows) => plan(rows, book)
test('a locally nearer empty run costs a second move', () => {
  const result = run(cases.tour)
  assert.deepEqual(
    result.sheet.map((r) => r.start),
    [1, 13, 25, 505],
  )
  assert.deepEqual([result.moves, result.distance], [1, 10])
  assert.equal(result.issues.length, 2)
  const greedy = structuredClone(cases.tour)
  greedy[0].start = 13
  greedy[1].start = 21
  assert.equal(run(greedy).status, 'CLEAR')
  assert.equal(run(cases.clean).status, 'CLEAR')
})
test('same requested address, different mode, inclusive end', () => {
  assert.equal(run(cases.tour).sheet.at(-1).start, 505)
  const result = run(cases.wide)
  assert.match(result.issues.at(-1), /516/)
  assert.equal(result.sheet.at(-1).start, 501)
})
test('no partial sheet when a locked row or a tight prefix fails', () => {
  for (const [name, id] of [
    ['lock', 'Amber'],
    ['jam', 'Cove'],
  ]) {
    const result = run(cases[name])
    assert.equal(result.sheet, null)
    assert.equal(result.status, 'HOLD')
    assert.deepEqual(result.blockers, [{ universe: 1, blockedAt: id }])
  }
})
test('same start in independent universes and interleaved input', () => {
  const custom = structuredClone(book)
  custom.venue.holds = { 1: [], 2: [] }
  const rows = [1, 2, 1].map((universe, i) => ({
    id: 'L' + i,
    universe,
    mode: 'iris',
    start: i === 2 ? 5 : 1,
    locked: true,
  }))
  assert.equal(plan(rows, custom).status, 'CLEAR')
  rows[2].start = 4
  assert.equal(plan(rows, custom).status, 'HOLD')
})
test('unknown fields and ambiguous inputs stop the desk', () => {
  for (const diff of [
    { universe: 3 },
    { mode: 'constructor' },
    { mode: 'halo' },
    { start: 0 },
    { start: 1.4 },
    { start: 513 },
    { locked: 0 },
    { lock: true },
    { id: 'x<script>' },
  ]) {
    assert.throws(() => run([{ ...cases.tour[0], ...diff }]))
  }
  assert.throws(() => run([...cases.tour, ...cases.tour]), /duplicate/)
  assert.throws(() => run([]))
  const changed = structuredClone(book)
  changed.order.atomic = false
  assert.throws(() => plan(cases.tour, changed), /Unsupported/)
})
test('a room change affects the solution even with the same guest file', () => {
  const changed = structuredClone(book)
  changed.venue.holds[1].push([1, 1])
  assert.deepEqual(
    plan(cases.tour, changed).sheet.map((r) => r.start),
    [13, 21, 25, 505],
  )
  changed.venue.holds[1].push([24, 24])
  assert.equal(plan(cases.tour, changed).status, 'HOLD')
  assert.equal(run(cases.tour).status, 'REPATCH')
})
test('full universe of single-slot lights', () => {
  const full = Array.from({ length: 512 }, (_, i) => ({
    id: String(i),
    start: 512,
    width: 1,
    locked: false,
  }))
  assert.deepEqual(
    solve(full, [], 512).starts,
    full.map((_, i) => i + 1),
  )
})

// Deliberately slow oracle. Enumerate every possible assignment, count
// individual cells, then rank complete vectors independently from the DP.
function brute(rows, held, n) {
  const answers = []
  function visit(starts, used) {
    if (starts.length === rows.length) {
      const delta = starts.map((s, i) => Math.abs(s - rows[i].start))
      answers.push([delta.filter((x) => x > 0).length, delta.reduce((a, b) => a + b, 0), ...starts])
      return
    }
    const row = rows[starts.length]
    for (let start = 1; start <= n; start++) {
      if (row.locked && row.start !== start) continue
      if (start <= starts.at(-1)) continue
      const cells = Array.from({ length: row.width }, (_, k) => start + k)
      if (cells.some((k) => k > n || used.includes(k))) continue
      visit([...starts, start], [...used, ...cells])
    }
  }
  visit([], held)
  answers.sort((a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
    return 0
  })
  return answers[0]?.slice(2)
}
test('all 12,800 two-fixture desks of size five agree with exhaustive search', () => {
  const options = []
  for (const width of [1, 2])
    for (const locked of [false, true])
      for (let start = 1; start <= 5; start++) options.push({ start, width, locked })
  for (let mask = 0; mask < 32; mask++) {
    const held = [1, 2, 3, 4, 5].filter((k) => mask & (1 << (k - 1)))
    for (const a of options)
      for (const b of options) {
        const rows = [
          { ...a, id: 'A' },
          { ...b, id: 'B' },
        ]
        const actual = solve(
          rows,
          held.map((k) => [k, k]),
          5,
        )
        assert.deepEqual(actual.starts, brute(rows, held, 5))
        if (actual.blockedAt) {
          assert.equal(actual.blockedAt, brute([a], held, 5) ? 'B' : 'A')
        }
      }
  }
})
