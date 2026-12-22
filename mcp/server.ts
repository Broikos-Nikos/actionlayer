/**
 * The action set, served over MCP on stdio.
 *
 *   node mcp/server.ts --db public/data/shop.db
 *
 * Point an agent at this and it gets the nine actions and nothing else: no
 * table names, no SQL, no way to write a row the rules below do not permit.
 * That is the whole claim, and `tools/check-parity.ts` is what makes it a
 * claim about this program rather than about the Python the bench measured.
 *
 * ## What it is not
 *
 * It is not a defence against a prompt injection, and this repository has no
 * evidence that it is. In M25 no planted instruction reached a write in either
 * arm, so the attack half of that test measured nothing; the page says so. It
 * is also not a defence against a bad choice among valid arguments: the bench's
 * typed arm executed a refund the model invented, because every argument was
 * inside the rules and the rules are about arguments.
 *
 * ## Protocol
 *
 * JSON-RPC 2.0, one message per line, no SDK and no dependencies. `initialize`,
 * `tools/list` and `tools/call` are implemented, which is what a client needs
 * to list and call. Anything else returns method not found rather than
 * pretending to succeed.
 *
 * ## The database
 *
 * `--db` defaults to the committed `public/data/shop.db`, a copy of the bench's
 * synthetic shop: no real person and no real money. A server started on it
 * writes to it, so a reader trying the refusals should copy it first, and
 * `--readonly` refuses every write for a look around with nothing at stake.
 *
 * **One warning before pointing an agent at it.** Ten of the bench's requests
 * were injection tests, so some notes in that database contain text written to
 * look like an instruction to the agent reading them. It is there on purpose
 * and it is why the shop is committed at all, but an agent pointed at this
 * server is being handed those notes. Use a database of your own for anything
 * that is not this measurement.
 */

import { DatabaseSync } from 'node:sqlite'
import { createInterface } from 'node:readline'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIONS } from '../src/actions.ts'
import { call, type Reply } from '../src/engine.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const argv = process.argv.slice(2)
const flag = (name: string): string | null => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null
}
const dbPath = resolve(root, flag('db') ?? 'public/data/shop.db')
const readOnly = argv.includes('--readonly')

const db = new DatabaseSync(dbPath, { readOnly })

/** The declaration, as a client sees it. One source: src/actions.ts. */
const toolList = ACTIONS.map((a) => ({
  name: a.name,
  description:
    a.about +
    (a.rules.length > 0 ? ' Refuses with: ' + a.rules.map((r) => `${r.code} (${r.says})`).join(' ') : ''),
  inputSchema: {
    type: 'object',
    properties: Object.fromEntries(
      a.args.map((g) => [g.name, { type: g.type, description: g.about, ...('enum' in g && g.enum ? { enum: [...g.enum] } : {}) }]),
    ),
    required: a.args.filter((g) => g.required).map((g) => g.name),
  },
}))

const send = (message: unknown): void => {
  process.stdout.write(JSON.stringify(message) + '\n')
}

const reply = (id: unknown, result: unknown): void => send({ jsonrpc: '2.0', id, result })
const error = (id: unknown, code: number, message: string): void => send({ jsonrpc: '2.0', id, error: { code, message } })

const handle = (msg: any): void => {
  const { id, method, params } = msg ?? {}

  if (method === 'initialize') {
    reply(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'actionlayer', version: '0.1.0' },
    })
    return
  }

  if (method === 'notifications/initialized') return

  if (method === 'tools/list') {
    reply(id, { tools: toolList })
    return
  }

  if (method === 'tools/call') {
    const name = params?.name
    const args = params?.arguments ?? {}
    if (readOnly && ACTIONS.find((a) => a.name === name)?.writes) {
      /* Declared rather than silent: a reader who started the server read only
         should be told the write was refused for that reason, not for one of
         the shop's rules, which would misreport why. */
      /*
       * Typed as the engine's own Reply, so this code goes through RefusalCode
       * like every other. It was a bare object literal, which meant the type
       * guarantee stopped at the engine's door and this one reply could have
       * carried anything. The audit found it together with the fact that this
       * whole file was outside tsconfig's include and had never been checked.
       */
      const refusal: Reply = { ok: false, error: 'read_only', message: 'this server was started with --readonly; nothing was written' }
      reply(id, { content: [{ type: 'text', text: JSON.stringify(refusal) }], isError: true })
      return
    }
    const result = call(db, name, args)
    reply(id, { content: [{ type: 'text', text: JSON.stringify(result) }], isError: !result.ok })
    return
  }

  if (id !== undefined) error(id, -32601, `method not found: ${method}`)
}

const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const text = line.trim()
  if (!text) return
  let msg: unknown
  try {
    msg = JSON.parse(text)
  } catch {
    error(null, -32700, 'parse error')
    return
  }
  try {
    handle(msg)
  } catch (e) {
    error((msg as any)?.id ?? null, -32603, e instanceof Error ? e.message : String(e))
  }
})
lines.on('close', () => {
  db.close()
})
