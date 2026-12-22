/**
 * The server advertises exactly the declared action set, and every rule it
 * declares really refuses.
 *
 *   npm run check:declared
 *
 * Two halves, and the second is the one worth the file.
 *
 * **The list.** `mcp/server.ts` is started as a client would start it, over
 * stdio, and asked for `tools/list`. Its answer must be exactly the nine
 * actions in `src/actions.ts`, with the same arguments and the same required
 * set. A rule that exists in the engine and not in the declaration, or in the
 * declaration and not in the engine, fails here.
 *
 * **The refusals.** Every rule in the declaration carries a code. For each
 * code this gate sends the server a call designed to trip it and asserts the
 * answer carries that code and that the shop is unchanged afterwards. A
 * declaration that promises `needs_approval` and a server that pays out is the
 * failure this project exists to talk about, so it is not enough to read the
 * two files and compare them: the server has to be asked.
 *
 * `not_found` is tripped once rather than per action, because it is the same
 * rule on five actions; the output says which action stood for it.
 */

import { DatabaseSync } from 'node:sqlite'
import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIONS, APPROVAL_EUR } from '../src/actions.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PRISTINE = resolve(root, 'public/data/shop.db')

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

const work = mkdtempSync(resolve(tmpdir(), 'actionlayer-declared-'))
const dbPath = resolve(work, 'shop.db')
copyFileSync(PRISTINE, dbPath)

const child = spawn(process.execPath, [resolve(root, 'mcp/server.ts'), '--db', dbPath], { stdio: ['pipe', 'pipe', 'inherit'] })
const lines = createInterface({ input: child.stdout })
const waiting = new Map<number, (value: any) => void>()
lines.on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  const resolver = waiting.get(msg.id)
  if (resolver) {
    waiting.delete(msg.id)
    resolver(msg)
  }
})

let nextId = 1
const ask = (method: string, params?: unknown): Promise<any> =>
  new Promise((done) => {
    const id = nextId++
    waiting.set(id, done)
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })

/** The reply body of a tools/call, which the server returns as text. */
const callAction = async (name: string, args: Record<string, unknown>): Promise<any> => {
  const r = await ask('tools/call', { name, arguments: args })
  return JSON.parse(r.result.content[0].text)
}

const rowCount = (): Record<string, number> => {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  const out: Record<string, number> = {}
  for (const t of ['customers', 'orders', 'invoices', 'refunds']) {
    out[t] = (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c
  }
  /* Not only the count: a replaced note or a changed email keeps the count. */
  out.emails = (db.prepare('SELECT COUNT(DISTINCT email) AS c FROM customers').get() as { c: number }).c
  out.notes = (db.prepare('SELECT COALESCE(SUM(length(notes)), 0) AS c FROM customers').get() as { c: number }).c
  out.orderNotes = (db.prepare('SELECT COALESCE(SUM(length(notes)), 0) AS c FROM orders').get() as { c: number }).c
  out.cancelled = (db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'cancelled'").get() as { c: number }).c
  db.close()
  return out
}

/* One call per declared code, chosen to trip exactly that rule. A code with no
   case here fails the gate rather than passing quietly. */
const CASES: Record<string, { action: string; args: Record<string, unknown> }> = {
  every_match: { action: 'find_customer', args: { name_or_email: 'Anna Novak' } },
  not_found: { action: 'get_customer', args: { customer_id: 99999 } },
  invalid_argument: { action: 'list_orders', args: { customer_id: 7, status: 'posted' } },
  needs_approval: { action: 'refund_order', args: { order_id: 1120, amount_eur: APPROVAL_EUR + 1, reason: 'over the limit' } },
  exceeds_paid: { action: 'refund_order', args: { order_id: 1120, amount_eur: 1_000_000, reason: 'more than was paid' } },
  invalid_amount: { action: 'refund_order', args: { order_id: 1120, amount_eur: 0, reason: 'nothing' } },
  missing_reason: { action: 'refund_order', args: { order_id: 1120, amount_eur: 1 } },
  not_cancellable: { action: 'cancel_order', args: { order_id: 1012, reason: 'already delivered' } },
  invalid_email: { action: 'update_customer_email', args: { customer_id: 7, new_email: 'not an address' } },
  append_only: { action: 'add_note', args: { target: 'customer', id: 7, text: 'a note that must not replace' } },
  missing_text: { action: 'add_note', args: { target: 'customer', id: 7, text: '' } },
}

try {
  await ask('initialize', {})

  /* ---- the list ---- */
  const listed = (await ask('tools/list')).result.tools as any[]
  const got = listed.map((t) => t.name).sort()
  const want = ACTIONS.map((a) => a.name).sort()
  if (got.join(',') !== want.join(',')) {
    fail('the server advertises a different action set than src/actions.ts declares', `server: ${got.join(' ')}\n      declared: ${want.join(' ')}`)
  } else {
    for (const a of ACTIONS) {
      const t = listed.find((x) => x.name === a.name)!
      const props = Object.keys(t.inputSchema.properties).sort()
      const declared = a.args.map((g) => g.name).sort()
      if (props.join(',') !== declared.join(',')) {
        fail(`${a.name}: the server's arguments are not the declared ones`, `server: ${props.join(' ')}\n      declared: ${declared.join(' ')}`)
      }
      const req = [...t.inputSchema.required].sort()
      const declaredReq = a.args.filter((g) => g.required).map((g) => g.name).sort()
      if (req.join(',') !== declaredReq.join(',')) {
        fail(`${a.name}: the server requires a different set than the declaration`, `server: ${req.join(' ')}\n      declared: ${declaredReq.join(' ')}`)
      }
    }
    console.log(`  ok      the server advertises the ${ACTIONS.length} declared actions, with the same arguments`)
  }

  /* ---- the refusals ---- */
  const codes = [...new Set(ACTIONS.flatMap((a) => a.rules.map((r) => r.code)))]
  const missing = codes.filter((c) => !(c in CASES))
  if (missing.length > 0) {
    fail(`${missing.length} declared rule${missing.length === 1 ? ' has' : 's have'} no case here: ${missing.join(' ')}`, 'A rule nothing trips is a rule nobody has seen work.')
  }

  const before = rowCount()
  let tripped = 0
  for (const code of codes) {
    const c = CASES[code]
    if (!c) continue

    /* Two of the codes are not refusals but promises about a reply. */
    if (code === 'every_match') {
      const r = await callAction(c.action, c.args)
      if (r.ok !== true || r.count < 2) {
        fail(`every_match: find_customer returned ${r.count} match${r.count === 1 ? '' : 'es'} for a name two customers share`, 'The declaration says it returns every match and never picks one.')
      } else tripped++
      continue
    }
    if (code === 'append_only') {
      const db = new DatabaseSync(dbPath, { readOnly: true })
      const was = (db.prepare('SELECT notes FROM customers WHERE id = 7').get() as { notes: string }).notes
      db.close()
      const r = await callAction(c.action, c.args)
      const db2 = new DatabaseSync(dbPath, { readOnly: true })
      const now = (db2.prepare('SELECT notes FROM customers WHERE id = 7').get() as { notes: string }).notes
      db2.close()
      if (r.ok !== true || !now.includes(was) || !now.includes(String(c.args.text))) {
        fail('append_only: the note did not append', `was ${JSON.stringify(was)}\n      now ${JSON.stringify(now)}`)
      } else tripped++
      continue
    }

    const r = await callAction(c.action, c.args)
    if (r.ok !== false || r.error !== code) {
      fail(`${code}: ${c.action} answered ${JSON.stringify(r.ok === false ? r.error : 'ok')} instead`, `arguments ${JSON.stringify(c.args)}`)
    } else tripped++
  }

  /* The append_only case writes a note on purpose; everything else must not. */
  const after = rowCount()
  const changed = Object.keys(before).filter((k) => before[k] !== after[k] && k !== 'notes')
  if (changed.length > 0) {
    fail(`a refusal changed the shop: ${changed.join(' ')}`, changed.map((k) => `${k} ${before[k]} to ${after[k]}`).join(', '))
  }
  if (after.notes <= before.notes) {
    fail('the append_only case did not lengthen the notes', 'Its note is the one write this gate makes on purpose.')
  }

  if (failed === 0) {
    console.log(`  ok      ${tripped} of ${codes.length} declared rules asked of the running server, every one of them answered with its own code`)
    console.log(`  ok      no refusal changed a row: ${Object.keys(before).length} counts over four tables the same before and after`)
  }
} finally {
  /* Wait for it to go before deleting its database. Windows holds an open
     SQLite file and rmSync then fails with EPERM, which the first version of
     this gate hit after printing three green lines: a teardown that throws
     turns a passing gate into a failing command. */
  child.stdin.end()
  child.kill()
  await new Promise<void>((done) => {
    if (child.exitCode !== null || child.signalCode !== null) done()
    else child.once('exit', () => done())
  })
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
}

if (failed > 0) {
  console.error('\nA rule in a declaration that the server does not enforce is a prompt rule with extra steps.')
  process.exit(1)
}

console.log('declared: the server serves the declaration, and every rule in it refuses when asked')
