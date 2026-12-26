import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { once } from 'node:events'

export async function withMount(config, task) {
  const proc = spawn(
    process.execPath,
    [resolve('node_modules/@knolo/mcp/bin/knolo-mcp.mjs'), '--config', config],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  )
  const closed = once(proc, 'close')
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]()
  let seq = 0
  function send(message) {
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
  }
  async function rpc(method, params) {
    const id = ++seq
    send({ id, method, params })
    for (;;) {
      const line = await lines.next()
      if (line.done) throw Error('MCP ended before ' + method)
      const msg = JSON.parse(line.value)
      if (msg.id !== id) continue
      if (msg.error) throw Error(msg.error.message)
      return msg.result
    }
  }
  const timer = setTimeout(() => proc.kill(), 30000)
  try {
    await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'patch-lantern', version: '1.0.0' },
    })
    send({ method: 'notifications/initialized' })
    return await task(async (name, args) => {
      const out = await rpc('tools/call', { name, arguments: args })
      if (out.isError) throw Error(out.content[0].text)
      return out.structuredContent ?? JSON.parse(out.content[0].text)
    })
  } finally {
    proc.stdin.end()
    await closed
    clearTimeout(timer)
  }
}
