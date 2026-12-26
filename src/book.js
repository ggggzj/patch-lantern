import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, copyFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildBox } from '@knolo/box'
import { withMount } from './mcp.js'
import { validateBook } from './plan.js'

const kinds = ['venue', 'modes', 'slots', 'cost', 'order']
export const json = (f) => JSON.parse(readFileSync(f, 'utf8'))
export const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const cli = resolve('node_modules/@knolo/cli/bin/knolo.mjs')

export function receipt(...args) {
  return JSON.parse(
    execFileSync(process.execPath, [cli, 'receipt', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  )
}

// A valid receipt for another search within this very image is still wrong.
export function bind(bundle, hit, query) {
  const r = bundle.receipt
  assert.equal(r.query, query, 'Different query in receipt')
  assert.equal(r.hitCount, 1)
  assert.equal(r.match, 'all')
  assert.equal(r.imageId, 'files')
  for (const field of ['stateRoot', 'resultRoot', 'planRoot']) {
    assert.equal(r.queryResult[field], hit[field], 'MCP mismatch on ' + field)
  }
  assert.deepEqual(
    r.queryResult.hits.map((h) => h.objectId),
    [hit.objectId],
  )
}

export async function loadBook(temp, dir, record) {
  const sources = resolve('cards')
  assert.deepEqual(readdirSync(sources).sort(), kinds.map((k) => k + '.md').sort())
  const config = {
    output: temp,
    grokHome: resolve('.'),
    agentId: 'desk',
    agents: ['desk'],
    scopes: {
      files: { roots: [sources] },
      skills: { roots: [] },
      memory: { roots: [] },
      transcripts: { roots: [] },
    },
  }
  const built = await buildBox(config)
  assert.deepEqual(built.skipped, [])
  assert.deepEqual(Object.keys(built.scopes), ['files'])
  const { sha256, stateRoot } = built.scopes.files
  const pin = { sha256, stateRoot }
  const image = join(dir, 'lantern.v5')
  const cfg = join(temp, 'knolo-mcp.json')
  if (record) {
    mkdirSync(dir, { recursive: true })
    copyFileSync(join(temp, 'files.v5'), image)
    copyFileSync(join(temp, 'policy.json'), join(dir, 'policy.json'))
    save(join(dir, 'pin.json'), pin)
  } else {
    assert.deepEqual(json(join(dir, 'pin.json')), pin, 'Sources differ from pin')
    assert.ok(readFileSync(image).equals(readFileSync(join(temp, 'files.v5'))), 'Image drift')
    assert.deepEqual(json(join(dir, 'policy.json')), json(join(temp, 'policy.json')))
  }

  // Mount the distributed image, with a fresh audit directory on every run.
  const mount = json(cfg)
  mount.mounts[0].path = resolve(image)
  mount.mounts[0].policyPath = resolve(dir, 'policy.json')
  save(cfg, mount)
  const book = {}
  const refs = {}
  await withMount(cfg, async (call) => {
    for (const key of kinds) {
      const query = 'Lantern' + key[0].toUpperCase() + key.slice(1)
      const result = await call('knolo_search', { query, limit: 8 })
      assert.equal(result.hits.length, 1, query + ' needs a unique match')
      const [hit] = result.hits
      assert.equal(hit.stateRoot, stateRoot)
      assert.equal(hit.match, 'all')
      const { imageId, objectId } = hit
      const doc = await call('knolo_get', { imageId, objectId, stateRoot })
      assert.equal(doc.stateRoot, stateRoot)
      assert.equal(doc.objectId, objectId)
      assert.ok(doc.content.startsWith('source: cards/' + key + '.md\n'))
      const data = doc.content.split('\n').filter((line) => line.startsWith('DATA '))
      assert.equal(data.length, 1)
      const card = JSON.parse(data[0].slice(5))
      assert.equal(card.kind, key)

      const file = join(dir, key + '.receipt.json')
      const fresh = record ? file : join(temp, key + '.fresh.json')
      const exported = receipt('export', hit.receiptId, '--config', cfg, '--out', fresh)
      assert.equal(exported.ok, true)
      if (!record) {
        assert.equal(receipt('verify', fresh, '--pack', image).ok, true)
        bind(json(fresh), hit, query)
      }
      const verified = receipt('verify', file, '--pack', image)
      const cited = receipt('cite', file, '--pack', image)
      assert.equal(verified.ok, true)
      assert.equal(verified.decision, 'allow')
      assert.equal(verified.byteSha256, sha256)
      assert.equal(verified.stateRoot, stateRoot)
      assert.equal(cited.pack.byteSha256, sha256)
      bind(json(file), hit, query)
      for (const [suffix, output] of [
        ['verify', verified],
        ['cite', cited],
      ]) {
        const f = join(dir, key + '.' + suffix + '.json')
        if (record) save(f, output)
        else assert.deepEqual(json(f), output)
      }
      book[key] = card
      refs[key] = { query, objectId, bundleSha256: cited.bundleSha256 }
      console.log(query, verified.integrity, 'OK')
    }
  })
  validateBook(book)
  return { book, pin, refs }
}
