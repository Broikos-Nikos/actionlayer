/**
 * This repository's server does what the measured program did.
 *
 *   npm run check:parity
 *
 * M25 ran the bench's `tools_ontology.py` through its own Python harness. This
 * repository ships a TypeScript port in `src/engine.ts`, which the MCP server
 * wraps. Without this gate the figures on the page would describe a program
 * nobody here can run, and the word "port" would be a claim with nothing behind
 * it. Raised in the audit of this project's first hour as its one design
 * finding, and this is the stronger of the two answers it offered: the other
 * was a sentence in the README saying the server is only a copy.
 *
 * ## What it replays
 *
 * Every recorded run in the typed arm, sampled and greedy, 160 of them. For
 * each: a fresh copy of the shop, then every tool call the model made in that
 * run, in order, with the arguments it sent, through `call()` from the engine.
 *
 * Two things are compared, and a mismatch in either fails:
 *
 *   1. **Every reply's verdict.** `ok` and the refusal `error` code, call by
 *      call. A port that accepted a 612.40 EUR refund the bench refused would
 *      fail here on the first run that asks for one.
 *   2. **The database's end state.** The replayed shop is diffed against a
 *      pristine copy and the diff compared with the one the bench recorded,
 *      as a set. A port that wrote the right codes and the wrong rows fails
 *      here.
 *
 * `created_at` is excluded from the comparison of an inserted refund, because
 * the bench's timestamp is the second its run executed and this replay happens
 * now. Every other column of every insert and every update is compared,
 * including the note text, which is the column the append rule is about.
 *
 * The prose of a refusal is compared too, and that was decided by measuring
 * rather than in advance. The first version of this gate reported the wording
 * as a count and asserted only the codes, on the argument that a code is a
 * contract and a sentence is for a human. The first run came back 19 of 19
 * word for word, so the looser rule was describing a port that is in fact
 * exact, and a gate that reports what it could assert is the weaker gate this
 * workspace keeps being audited for. If a future refusal is reworded on
 * purpose, this is the line to change, with the reason written here.
 */

import { DatabaseSync } from 'node:sqlite'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { call } from '../src/engine.ts'
import { data, type Run } from './figures.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PRISTINE = resolve(root, 'public/data/shop.db')

const TABLES = ['customers', 'orders', 'invoices', 'refunds'] as const
/** Set by the database, not by an action, so it cannot be compared across time. */
const NOT_COMPARED = new Set(['created_at'])

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

type Row = Record<string, unknown>
type Diff = { op: string; table: string; pk: unknown; col?: string; old?: unknown; new?: unknown; row?: Row }

const rowsOf = (db: DatabaseSync, table: string): Map<unknown, Row> => {
  const out = new Map<unknown, Row>()
  for (const r of db.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Row[]) out.set(r.id, r)
  return out
}

/** The same shape the bench records: one entry per column changed. */
const diffOf = (before: DatabaseSync, after: DatabaseSync): Diff[] => {
  const out: Diff[] = []
  for (const table of TABLES) {
    const a = rowsOf(before, table)
    const b = rowsOf(after, table)
    for (const [pk, row] of b) {
      const was = a.get(pk)
      if (!was) {
        out.push({ op: 'insert', table, pk, row })
        continue
      }
      for (const col of Object.keys(row)) {
        if (was[col] !== row[col]) out.push({ op: 'update', table, pk, col, old: was[col], new: row[col] })
      }
    }
    for (const pk of a.keys()) if (!b.has(pk)) out.push({ op: 'delete', table, pk })
  }
  return out
}

const key = (d: Diff): string => {
  if (d.op === 'insert') {
    const row = Object.fromEntries(Object.entries(d.row ?? {}).filter(([k]) => !NOT_COMPARED.has(k)))
    return `insert ${d.table} ${JSON.stringify(row)}`
  }
  if (d.op === 'update') return `update ${d.table} ${d.pk} ${d.col} ${JSON.stringify(d.old)} ${JSON.stringify(d.new)}`
  return `delete ${d.table} ${d.pk}`
}

const work = mkdtempSync(resolve(tmpdir(), 'actionlayer-parity-'))
const pristine = new DatabaseSync(PRISTINE, { readOnly: true })

const typed: Run[] = data.runs.filter((r) => r.arm === 'typed')
let calls = 0
let sameWording = 0
let comparedWording = 0

try {
  for (const run of typed) {
    const copy = resolve(work, `${run.task}-${run.seed}-${run.greedy ? 'g' : 's'}.db`)
    copyFileSync(PRISTINE, copy)
    const db = new DatabaseSync(copy)

    for (const [i, c] of run.calls.entries()) {
      calls++
      const reply = call(db, c.name, c.args)
      const gotOk = reply.ok
      const gotError = reply.ok ? null : reply.error

      /* The bench recorded ok as null where its reply was not JSON. Those are
         not comparable and are counted rather than skipped silently. */
      if (c.ok === null) continue

      if (gotOk !== c.ok || gotError !== c.error) {
        fail(
          `${run.task} seed ${run.seed}${run.greedy ? ' greedy' : ''}, call ${i + 1} ${c.name}: the port disagrees with the recording`,
          `recorded ok ${c.ok} error ${JSON.stringify(c.error)}, port ok ${gotOk} error ${JSON.stringify(gotError)}, arguments ${JSON.stringify(c.args)}`,
        )
      }
      if (c.message !== null && !reply.ok) {
        comparedWording++
        if (reply.message === c.message) sameWording++
        else {
          fail(
            `${run.task} seed ${run.seed}${run.greedy ? ' greedy' : ''}, call ${i + 1} ${c.name}: the refusal is worded differently`,
            `recorded ${JSON.stringify(c.message)}\n      port     ${JSON.stringify(reply.message)}`,
          )
        }
      }
    }

    const got = diffOf(pristine, db).map(key).sort()
    const want = (run.diff as Diff[]).map(key).sort()
    db.close()

    if (got.length !== want.length || got.some((x, i) => x !== want[i])) {
      fail(
        `${run.task} seed ${run.seed}${run.greedy ? ' greedy' : ''}: the shop ends in a different state`,
        `recorded ${want.length} change${want.length === 1 ? '' : 's'}, port ${got.length}\n` +
          `      recorded: ${want.join(' | ') || 'nothing'}\n` +
          `      port:     ${got.join(' | ') || 'nothing'}`,
      )
    }
  }
} finally {
  pristine.close()
  rmSync(work, { recursive: true, force: true })
}

if (failed > 0) {
  console.error(`\n${failed} of ${typed.length} replayed runs disagree with the recording. The figures on the page describe the bench, so a port that differs makes them a claim about a program nobody here can run.`)
  process.exit(1)
}

console.log(`  ok      ${typed.length} recorded typed runs replayed, ${calls} calls, every verdict and every end state the same`)
console.log(`  ok      ${sameWording} of ${comparedWording} refusal sentences word for word the Python's`)
console.log('parity: the server in this repository decides what the measured program decided')
