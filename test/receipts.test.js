import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bind, json, receipt, save } from '../src/book.js'

const image = 'evidence/lantern.v5'
const file = 'evidence/venue.receipt.json'
test('reject a valid but irrelevant receipt from the same image', () => {
  const other = 'evidence/order.receipt.json'
  assert.equal(receipt('verify', other, '--pack', image).ok, true)
  assert.throws(() => bind(json(other), {}, 'LanternVenue'), /Different query/)
})
test('a different retrieved object cannot drive the plan', () => {
  const bundle = json(file)
  const result = bundle.receipt.queryResult
  const hit = { ...result, objectId: 'unrelated' }
  assert.throws(() => bind(bundle, hit, 'LanternVenue'), assert.AssertionError)
})
test('the published CLI rejects modified image bytes and a rewritten query', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'patch-lantern-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const bytes = readFileSync(image)
  bytes[bytes.length - 1] ^= 1
  writeFileSync(join(dir, 'bad.v5'), bytes)
  const bundle = json(file)
  bundle.receipt.query = 'LanternOrder'
  save(join(dir, 'bad.json'), bundle)
  assert.equal(receipt('verify', file, '--pack', image).ok, true)
  for (const [f, p] of [
    [file, join(dir, 'bad.v5')],
    [join(dir, 'bad.json'), image],
  ]) {
    for (const verb of ['verify', 'cite']) {
      assert.throws(
        () => receipt(verb, f, '--pack', p),
        (e) => e.status > 0,
      )
    }
  }
})
