// Injected into the worksheet by src/render.js together with plan() and review.
const { book, cases, pin, refs } = review
const byId = (id) => document.getElementById(id)
const names = {
  tour: '01  Changeover',
  wide: '02  Wider mode',
  lock: '03  Locked',
  jam: '04  No room',
  clean: '05  Ready',
}
const colors = ['#f1bd63', '#81c3ff', '#a5e1c3', '#ccb4ef']
const spans = (r) => r.start + '–' + (r.start + r.width - 1)
let scenario
let draft
function paintMap(result) {
  const lanes = [
    [1, 1, 28],
    [2, 497, 512],
  ]
  const groups = [
    ['Request', result.rows],
    ['Proposed', result.sheet],
  ]
  byId('tracks').innerHTML = lanes
    .map(([u, lo, hi]) => {
      const slots = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
      const lane = (label, cells) =>
        '<div class="track"><span>' +
        label +
        '</span>' +
        '<div class="lane" style="grid-template-columns:repeat(' +
        slots.length +
        ',1fr)">' +
        cells.join('') +
        '</div></div>'
      const numbers = slots.map(
        (k) => '<div class="ruler">' + (k === lo || k % 4 === 0 ? k : '') + '</div>',
      )
      return (
        '<div class="unit">' +
        lane('U' + u, numbers) +
        groups
          .filter(([, rows]) => rows)
          .map(([name, rows]) =>
            lane(
              name,
              slots.map((k) => {
                const ids = rows.filter(
                  (r) => r.universe === u && r.start <= k && k < r.start + r.width,
                )
                const house = book.venue.holds[u].some(([a, b]) => k >= a && k <= b)
                const conflict = ids.length + Number(house) > 1
                const style = conflict ? 'overlap' : house ? 'house' : ''
                const title = [k, ...(house ? ['house'] : []), ...ids.map((r) => r.id)].join(' · ')
                const color = ids.length ? colors[rows.indexOf(ids[0])] : '#edf1f3'
                return (
                  '<div class="cell ' +
                  style +
                  '" title="' +
                  title +
                  '" style="--c:' +
                  color +
                  '">' +
                  (conflict ? '×' : (ids[0]?.id[0] ?? '')) +
                  '</div>'
                )
              }),
            ),
          )
          .join('') +
        '</div>'
      )
    })
    .join('')
}
function update() {
  const status = byId('status')
  byId('tracks').replaceChildren()
  byId('issues').replaceChildren()
  byId('answer').replaceChildren()
  byId('print').disabled = true
  const dirty = JSON.stringify(cases[scenario]) !== JSON.stringify(draft)
  for (const b of byId('cases').children)
    b.setAttribute('aria-pressed', !dirty && b.value === scenario)
  let r
  try {
    r = plan(draft, book)
  } catch (e) {
    status.className = 'metric hold'
    status.textContent = e.message
    return
  }
  byId('issues').innerHTML = r.issues.map((s) => '<li>' + s + '</li>').join('')
  paintMap(r)
  status.className = 'metric ' + (r.moves === 0 ? 'good' : !r.sheet ? 'hold' : '')
  status.innerHTML =
    '<strong>' +
    r.status +
    '</strong><span>' +
    (r.sheet
      ? r.moves +
        (r.moves === 1 ? ' move' : ' moves') +
        ' &nbsp; / &nbsp; ' +
        r.distance +
        ' slots of travel'
      : 'No complete layout fits the current constraints') +
    '</span>'
  if (!r.sheet) {
    byId('answer').innerHTML =
      r.blockers
        .map(
          (b) =>
            '<p><b>U' +
            b.universe +
            ' · ' +
            b.blockedAt +
            '</b> cannot fit even with every preceding fixture placed as early as possible.</p>',
        )
        .join('') + '<p>Review the row order, modes and locks before issuing a sheet.</p>'
    return
  }
  byId('print').disabled = false
  byId('answer').innerHTML =
    '<div class="table"><table><thead><tr><th>ID</th><th>U</th><th>Requested</th><th>Proposed</th><th>Action</th></tr></thead><tbody>' +
    r.sheet
      .map((row, i) => {
        const move = row.start !== r.rows[i].start
        return (
          '<tr><td>' +
          row.id +
          '</td><td>' +
          row.universe +
          '</td><td>' +
          spans(r.rows[i]) +
          '</td><td>' +
          spans(row) +
          '</td><td><span class="tag ' +
          (move ? 'changed' : '') +
          '">' +
          (move ? 'SET ' + row.start : row.locked ? 'LOCK' : 'KEEP') +
          '</span></td></tr>'
        )
      })
      .join('') +
    '</tbody></table></div>'
  if (!dirty && scenario === 'tour') {
    const tip = document.createElement('p')
    tip.textContent =
      'Why slot 1? Starting Amber at 13 would push Blue to 21. Starting at 1 leaves all three other fixtures alone.'
    byId('answer').append(tip)
  }
}
function load(name) {
  scenario = name
  draft = structuredClone(cases[name])
  byId('rows').innerHTML = draft
    .map((r, i) => {
      const modeLabel = (v) =>
        ({
          'halo-compact': 'Compact',
          'halo-pixel': 'Pixel',
          iris: 'Iris',
          pinspot: 'Pin',
          strip: 'Strip',
        })[v] ?? v
      const field = (k) =>
        ' data-row="' + i + '" data-key="' + k + '" aria-label="' + r.id + ' ' + k + '"'
      const select = (key, values) =>
        '<select' +
        field(key) +
        '>' +
        values
          .map(
            (v) =>
              '<option ' +
              (String(r[key]) === v ? 'selected' : '') +
              ' value="' +
              v +
              '">' +
              (key === 'mode' ? modeLabel(v) + ' ' + book.modes.widths[v] : v) +
              '</option>',
          )
          .join('') +
        '</select>'
      return (
        '<tr><td><b style="--c:' +
        colors[i] +
        '">' +
        r.id +
        '</b></td><td>' +
        select('universe', Object.keys(book.venue.holds)) +
        '</td><td>' +
        select('mode', Object.keys(book.modes.widths)) +
        '</td><td><input type="number" min="1" max="512" value="' +
        r.start +
        '"' +
        field('start') +
        '></td><td><input type="checkbox" ' +
        (r.locked ? 'checked' : '') +
        field('locked') +
        '></td></tr>'
      )
    })
    .join('')
  update()
}
byId('cases').innerHTML = Object.entries(names)
  .map(([k, n]) => '<button value="' + k + '">' + n + '</button>')
  .join('')
byId('cases').onclick = (e) => {
  if (e.target.tagName === 'BUTTON') load(e.target.value)
}
byId('rows').oninput = (e) => {
  const el = e.target
  const { row, key } = el.dataset
  draft[row][key] = key === 'locked' ? el.checked : key === 'mode' ? el.value : Number(el.value)
  update()
}
byId('reset').onclick = () => load(scenario)
byId('print').onclick = () => window.print()
byId('proof').textContent = 'Image SHA-256 · ' + pin.sha256
for (const [kind, ref] of Object.entries(refs)) {
  const line = document.createElement('p')
  line.textContent = ref.query + ' · ' + JSON.stringify(book[kind]) + ' · ' + ref.bundleSha256
  byId('proof').append(line)
}
byId('proof').style.overflowWrap = 'anywhere'
load('tour')
