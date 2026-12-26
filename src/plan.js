// Pure planning logic shared by the command line and the offline worksheet.
function requireThat(ok, message) {
  if (!ok) throw new Error(message)
}

const integer = (n, max) => Number.isInteger(n) && n >= 1 && n <= max
const dictionary = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const label = (s) => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/.test(s)

export function validateBook(book) {
  const { venue, modes, slots, cost, order } = book
  requireThat(
    slots.first === 1 && slots.last === 512 && slots.sharing === false,
    'Unsupported slot convention',
  )
  requireThat(
    order.keepOrder === true &&
      order.atomic === true &&
      order.allowRepatchAcrossUniverses === false,
    'Unsupported order rule',
  )
  requireThat(
    JSON.stringify(cost.ranking) === '["moves","distance","earliest"]',
    'Unsupported repair ranking',
  )
  requireThat(
    dictionary(modes.widths) &&
      Object.keys(modes.widths).length > 0 &&
      Object.entries(modes.widths).every(([k, w]) => label(k) && integer(w, slots.last)),
    'Invalid mode book',
  )
  requireThat(dictionary(venue.holds) && Object.keys(venue.holds).length > 0, 'No venue universes')
  for (const [key, spans] of Object.entries(venue.holds)) {
    requireThat(
      /^[1-9]\d{0,3}$/.test(key) &&
        Array.isArray(spans) &&
        spans.every(
          (s) =>
            Array.isArray(s) && s.length === 2 && integer(s[0], s[1]) && integer(s[1], slots.last),
        ),
      'Invalid house hold',
    )
  }
}

function parse(rows, book) {
  const ids = new Set()
  requireThat(
    Array.isArray(rows) && rows.length > 0 && rows.length <= 512,
    'Supply 1 to 512 fixture rows',
  )
  return rows.map((r, i) => {
    requireThat(
      dictionary(r) && label(r.id) && !ids.has(r.id),
      'Invalid or duplicate ID on row ' + (i + 1),
    )
    ids.add(r.id)
    requireThat(
      Object.keys(r).every((k) => ['id', 'universe', 'mode', 'start', 'locked'].includes(k)),
      r.id + ' has an unexpected field',
    )
    requireThat(typeof r.locked === 'boolean', r.id + ' needs a boolean lock')
    requireThat(
      integer(r.universe, 9999) && Object.hasOwn(book.venue.holds, r.universe),
      r.id + ' uses an unavailable universe',
    )
    requireThat(integer(r.start, book.slots.last), r.id + ' needs a start within the universe')
    requireThat(
      label(r.mode) && Object.hasOwn(book.modes.widths, r.mode),
      r.id + ' needs a known mode',
    )
    return { ...r, width: book.modes.widths[r.mode] }
  })
}

// Solve one ordered group. A state is the first slot we may still use.
// Each row is one suffix minimum scan. Equal scores favor the earlier start.
export function solve(rows, holds, size) {
  const blocked = new Uint16Array(size + 1)
  for (const [lo, hi] of holds) blocked.fill(1, lo, hi + 1)
  for (let k = 1; k <= size; k++) blocked[k] += blocked[k - 1]
  const fits = (r, s) =>
    (!r.locked || s === r.start) &&
    s + r.width - 1 <= size &&
    blocked[s + r.width - 1] === blocked[s - 1]

  // Earliest placement leaves the most room for the suffix. If even that
  // fails, this row ends an impossible prefix, including any earlier locks.
  let first = 1
  for (const r of rows) {
    while (first <= size && !fits(r, first)) first++
    if (first > size) return { blockedAt: r.id }
    first += r.width
  }

  // One move outweighs every possible address change combined.
  const stride = rows.length * size + 1
  const choices = rows.map(() => new Uint16Array(size + 2))
  let tail = new Float64Array(size + 2)
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]
    const costs = new Float64Array(size + 2).fill(Infinity)
    for (let s = size; s >= 1; s--) {
      costs[s] = costs[s + 1]
      choices[i][s] = choices[i][s + 1]
      if (!fits(row, s)) continue
      const delta = Math.abs(s - row.start)
      const score = tail[s + row.width] + (delta ? stride + delta : 0)
      if (score <= costs[s]) {
        costs[s] = score
        choices[i][s] = s
      }
    }
    tail = costs
  }
  let cursor = 1
  const starts = rows.map((r, i) => {
    const start = choices[i][cursor]
    cursor = start + r.width
    return start
  })
  return { starts }
}

function inspect(group, holds, last) {
  const issues = []
  const end = (r) => r.start + r.width - 1
  group.forEach((r, i) => {
    if (end(r) > last) issues.push(r.id + ' ends at ' + end(r) + ' beyond slot ' + last)
    for (const [lo, hi] of holds) {
      if (lo <= end(r) && r.start <= hi) issues.push(r.id + ' crosses hold ' + lo + '–' + hi)
    }
    if (i && group[i - 1].start > r.start) issues.push(r.id + ' breaks running order')
    for (const other of group.slice(0, i)) {
      if (r.start <= end(other) && other.start <= end(r)) {
        issues.push(other.id + ' and ' + r.id + ' share slot ' + Math.max(r.start, other.start))
      }
    }
  })
  return issues
}

export function plan(input, book) {
  validateBook(book)
  const rows = parse(input, book)
  const targets = new Map()
  const issues = []
  const blockers = []
  for (const u of new Set(rows.map((r) => r.universe))) {
    const group = rows.filter((r) => r.universe === u)
    const holds = book.venue.holds[u]
    issues.push(...inspect(group, holds, book.slots.last).map((s) => 'U' + u + ' · ' + s))
    const result = solve(group, holds, book.slots.last)
    if (result.blockedAt) blockers.push({ universe: u, blockedAt: result.blockedAt })
    else group.forEach((r, i) => targets.set(r.id, result.starts[i]))
  }
  if (blockers.length) return { status: 'HOLD', issues, blockers, rows, sheet: null }
  const sheet = rows.map((r) => ({ ...r, start: targets.get(r.id) }))
  const deltas = rows.map((r, i) => Math.abs(r.start - sheet[i].start))
  const moves = deltas.filter(Boolean).length
  return {
    status: moves ? 'REPATCH' : 'CLEAR',
    issues,
    rows,
    sheet,
    moves,
    distance: deltas.reduce((a, b) => a + b, 0),
  }
}
