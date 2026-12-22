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
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIONS, ALL_RULES, APPROVAL_EUR, PROTOCOL_CODES } from '../src/actions.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PRISTINE = resolve(root, 'public/data/shop.db')

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/*
 * Two entries in the declaration are promises about a reply rather than codes
 * the server returns: find_customer returning every match, and a note being
 * appended. Both are tripped below, with a case of their own.
 */
const NOT_A_CODE = new Set<string>(ALL_RULES.filter((r) => r.promise).map((r) => r.code))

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

/*
 * Every code the engine and the server can return, read out of their source.
 *
 * The audit of the first build broke this gate by adding a refusal code to the
 * engine that no action declares, and it passed: the gate read both files and
 * compared neither to the codes inside them. Three codes were already in that
 * state, which is how a reader finds out the check was never there.
 *
 * A static scan, and getting it right took three goes, each failing in the way
 * this workspace keeps naming: a detector that cannot see its own subject.
 *
 *   1. One line only, so every refusal that wraps was invisible: 6 of 11.
 *   2. Newlines allowed, so `missing_reason` and `missing_text` were reported
 *      as declared and unreachable. They reach a refusal through the `text`
 *      helper's third argument, not through `refuse` directly.
 *   3. Both, plus the assertion below that the scan found something at all.
 *
 * That last line is the one that makes the rest trustworthy. A scan whose
 * pattern stops matching returns an empty set, and an empty set agrees with
 * nothing being undeclared, so a broken scan reads exactly like a clean repo.
 */
const returnableCodes = (): Set<string> => {
  /* Normalised, because global core.autocrlf is true on the machine this was
     written on: a fresh clone arrives CRLF, and a pattern anchored with $ then
     misses the line it was written for. CI is LF, so this failed only locally,
     in the preflight, which is the one place a red gate looks like a real
     finding. */
  const src = (readFileSync(resolve(root, 'src/engine.ts'), 'utf8') + readFileSync(resolve(root, 'mcp/server.ts'), 'utf8')).replace(/\r\n/g, '\n')
  const codes = new Set<string>()
  /* refuse('code', ...), with or without a newline after the bracket. */
  for (const m of src.matchAll(/refuse\(\s*'([a-z_]+)'/g)) codes.add(m[1])
  /* A reply object built by hand: { ok: false, error: 'code', ... }. */
  for (const m of src.matchAll(/error:\s*'([a-z_]+)'/g)) codes.add(m[1])
  /* The helper that refuses on the caller's behalf, in its three argument form
     only: text(args, 'reason', 'missing_reason'). The two argument form's
     second argument is the field's name, not a code, and a looser pattern
     pulled in customer_id, order_id, id and name_or_email as refusal codes. */
  for (const m of src.matchAll(/\btext\(\s*\w+\s*,\s*'[a-z_]+'\s*,\s*'([a-z_]+)'\s*\)/g)) codes.add(m[1])
  /* A default in a helper's signature, which is a code it can return. */
  for (const m of src.matchAll(/code\s*=\s*'([a-z_]+)'/g)) codes.add(m[1])

  if (codes.size < 8) {
    console.error(`FAIL  the scan for returnable codes found only ${codes.size}, which is fewer than this engine has`)
    console.error('      A pattern that has stopped matching reports nothing undeclared, which reads exactly like a clean repository.')
    process.exit(1)
  }

  /*
   * And every place a code is produced is one this scan can read.
   *
   * The floor above protects against a pattern that stops matching. It does
   * nothing about a code written in a shape the pattern was never going to
   * match, which the re-check demonstrated three ways: double quotes, a
   * template literal, and a variable holding the code. All three passed.
   *
   * So the rule is now a syntax rule the repository keeps: every `refuse(` and
   * every `error:` is followed by a single quoted literal. That is checkable by
   * counting, it is a rule a reader can follow, and a code assembled at run time
   * cannot satisfy it.
   */
  /*
   * Four shapes name a code without originating one, and each is allowed here
   * by name with its reason. A fifth shape fails, which is the point: the list
   * is short, it is structural, and it cannot grow without this gate saying so.
   */
  const ALLOWED: [RegExp, string][] = [
    [/^\s*\*/, 'a comment'],
    [/^\s*error:\s*(string|RefusalCode)$/, "the Refusal type's own field"],
    [/error:\s*e\.code/, 'call() forwarding a code that was already originated'],
    [/const error = \(id: unknown, code: number/, "JSON-RPC's numeric protocol error, which is not a refusal code"],
    [/refuse\(code,/, 'the text helper, which refuses with the code its caller passed as a literal'],
  ]

  const lines = src.split('\n')
  const unreadable: string[] = []
  for (const [i, line] of lines.entries()) {
    if (!/\brefuse\(|\berror:/.test(line)) continue
    /* A refusal whose literal is on the next line, which several of them are. */
    const here = line + '\n' + (lines[i + 1] ?? '')
    if (/\brefuse\(\s*'[a-z_]+'/.test(here) || /\berror:\s*'[a-z_]+'/.test(here)) continue
    if (ALLOWED.some(([shape]) => shape.test(line))) continue
    unreadable.push(`${i + 1}: ${line.trim()}`)
  }

  if (unreadable.length > 0) {
    console.error(`FAIL  ${unreadable.length} place${unreadable.length === 1 ? '' : 's'} producing a refusal code that this scan cannot read`)
    for (const u of unreadable) console.error(`      ${u}`)
    console.error("      A code in double quotes, in a template literal, or held in a variable is a code this scan reports as declared.")
    console.error("      Write it as 'code' at the call, or add its shape to ALLOWED with the reason it originates nothing.")
    process.exit(1)
  }

  return codes
}

try {
  await ask('initialize', {})

  /* ---- every code that can come back is a code somebody declared ---- */
  const returnable = returnableCodes()
  const allDeclared = new Set<string>([...ACTIONS.flatMap((a) => a.rules.map((r) => r.code)), ...PROTOCOL_CODES.map((r) => r.code)])
  const undeclared = [...returnable].filter((c) => !allDeclared.has(c)).sort()
  const neverReturned = [...allDeclared].filter((c) => !returnable.has(c) && !NOT_A_CODE.has(c as string)).sort()
  if (undeclared.length > 0) {
    fail(
      `${undeclared.length} code${undeclared.length === 1 ? '' : 's'} the server can return ${undeclared.length === 1 ? 'is' : 'are'} declared nowhere: ${undeclared.join(' ')}`,
      'A refusal a caller can receive and no document mentions is a rule nobody agreed to. Declare it on the action it belongs to, or in PROTOCOL_CODES.',
    )
  }
  if (neverReturned.length > 0) {
    fail(
      `${neverReturned.length} declared code${neverReturned.length === 1 ? '' : 's'} nothing can return: ${neverReturned.join(' ')}`,
      'A rule in a declaration that no code path produces is a promise with nothing behind it.',
    )
  }
  if (undeclared.length === 0 && neverReturned.length === 0) {
    console.log(`  ok      ${returnable.size} returnable codes and ${allDeclared.size - NOT_A_CODE.size} declared ones, the same set both ways`)
  }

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
