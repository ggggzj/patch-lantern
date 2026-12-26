import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, cpSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { buildBox } from '@knolo/box'
import { withMount } from '../src/mcp.js'
import { json, receipt } from '../src/book.js'
import { plan } from '../src/plan.js'

test('another valid house release changes a live search and invalidates the old receipt', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lantern-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'cards')
  cpSync('cards', source, { recursive: true })
  const file = join(source, 'venue.md')
  const next = readFileSync(file, 'utf8').replace('[[9,12]', '[[1,1],[9,12]')
  writeFileSync(file, next)
  const output = join(dir, 'compiled')
  const pins = await buildBox({
    output,
    grokHome: dir,
    agents: ['desk'],
    agentId: 'desk',
    scopes: {
      files: { roots: [source] },
      skills: { roots: [] },
      memory: { roots: [] },
      transcripts: { roots: [] },
    },
  })
  const { book, cases, pin } = json('evidence/review.json')
  assert.notEqual(pins.scopes.files.stateRoot, pin.stateRoot)
  const image = join(output, 'files.v5')
  const config = join(output, 'knolo-mcp.json')
  await withMount(config, async (call) => {
    const { hits } = await call('knolo_search', { query: 'LanternVenue' })
    assert.equal(hits.length, 1)
    const { imageId, objectId, stateRoot, receiptId } = hits[0]
    const { content } = await call('knolo_get', { imageId, objectId, stateRoot })
    const fresh = join(dir, 'new.json')
    receipt('export', receiptId, '--config', config, '--out', fresh)
    assert.equal(receipt('verify', fresh, '--pack', image).ok, true)
    assert.throws(
      () => receipt('verify', resolve('evidence/venue.receipt.json'), '--pack', image),
      (e) => e.status > 0,
    )
    const venue = JSON.parse(content.split('\nDATA ')[1])
    assert.deepEqual(
      plan(cases.tour, { ...book, venue }).sheet.map((r) => r.start),
      [13, 21, 25, 505],
    )
  })
})
