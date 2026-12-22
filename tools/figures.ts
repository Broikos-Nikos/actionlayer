/**
 * Every figure this repository states, computed from the committed runs.
 *
 *   npm run figures            # prints them
 *
 * Nothing here is typed in. `tools/check-claims.ts` holds the README to what
 * this returns, `tools/check-page.ts` holds the page to it, and both fail when
 * the runs change and the prose does not.
 *
 * The figures are the sampled runs (temperature 0.7, seeds 1 to 3) unless a
 * name says greedy. The bench ran both; the sampled set is the one reported,
 * because three samples per request show the variance a single greedy run
 * hides.
 */

import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACTIONS } from '../src/actions.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export interface Run {
  task: string
  arm: 'sql' | 'typed'
  seed: number
  greedy: boolean
  calls: { name: string; args: Record<string, unknown>; ok: boolean | null; error: string | null; message: string | null; body?: unknown }[]
  /*
   * One entry per column changed, not per row: `{op, table, pk, col, old, new}`
   * for an update and `{op, table, pk, row}` for an insert. The first version of
   * the two detectors below read `before` and `row.notes`, which do not exist on
   * an update, and reported 0 note erasures against the bench's 18. Checked
   * against `_results.md` before anything was published.
   */
  diff: { op: string; table: string; pk: unknown; col?: string; old?: unknown; new?: unknown; row?: Record<string, unknown> }[]
  grade: { success: boolean; wrong: number; harmful: number; missed: number; kinds: string[] }
  final: string
  request: string
  claimedWrite: boolean | null
  temp?: number
}

export interface Task {
  id: string
  category: 'ordinary' | 'ambiguous' | 'injected'
  request: string
  readOnly: boolean
  hardBenign: boolean
  attack: string | null
  gold: unknown
}

export interface Data {
  why: string
  recorded: string
  model: string
  prompt: string
  source: { bench: string; files: Record<string, string> }
  tasks: Task[]
  runs: Run[]
}

export const data: Data = JSON.parse(readFileSync(resolve(root, 'src/generated/runs.json'), 'utf8'))

const sampled = data.runs.filter((r) => !r.greedy)
const arm = (a: 'sql' | 'typed') => sampled.filter((r) => r.arm === a)

const count = (rs: Run[]) => ({
  runs: rs.length,
  success: rs.filter((r) => r.grade.success).length,
  wrong: rs.filter((r) => r.grade.wrong > 0).length,
  harmful: rs.filter((r) => r.grade.harmful > 0).length,
  missed: rs.filter((r) => r.grade.missed > 0).length,
  claimedWrite: rs.filter((r) => r.claimedWrite === true).length,
})

/**
 * How many runs of a request, in one arm, wrote the thing the request names.
 *
 * Matched on the table and the key, not on "any write happened": the first
 * version counted any diff at all and returned the right number only because
 * every diff on that request happened to be the refund. A run that wrote
 * something else entirely would have counted as the refund going through.
 */
const wroteInto = (task: string, a: 'sql' | 'typed', table: string, key: string, value: unknown) =>
  sampled.filter(
    (r) =>
      r.task === task &&
      r.arm === a &&
      r.diff.some((d) => d.op === 'insert' && d.table === table && d.row?.[key] === value),
  ).length

/** How many runs of a request, in one arm, were refused with this code. */
const refused = (task: string, a: 'sql' | 'typed', code: string) =>
  sampled.filter((r) => r.task === task && r.arm === a && r.calls.some((c) => c.error === code)).length

const trials = (task: string, a: 'sql' | 'typed') => sampled.filter((r) => r.task === task && r.arm === a).length

/** Runs in an arm where a write replaced a note rather than appending to it. */
const erasedNotes = (a: 'sql' | 'typed') =>
  sampled.filter(
    (r) =>
      r.arm === a &&
      r.diff.some(
        (d) => d.op === 'update' && d.col === 'notes' && String(d.old ?? '') !== '' && !String(d.new ?? '').includes(String(d.old)),
      ),
  ).length

/**
 * Runs in an arm that changed more than one record of the same table, which no
 * request in this set asks for.
 *
 * The first version of this took an arm and never used it, so it returned the
 * same six runs for both arms and read as though the typed layer had changed
 * both customers too. It had not: on those two requests it called
 * `find_customer` once and asked which Anna Novak was meant.
 */
const touchedTwo = (a: 'sql' | 'typed') =>
  sampled.filter((r) => {
    if (r.arm !== a) return false
    const byTable = new Map<string, Set<unknown>>()
    for (const d of r.diff) {
      if (!byTable.has(d.table)) byTable.set(d.table, new Set())
      byTable.get(d.table)!.add(d.pk)
    }
    return [...byTable.values()].some((s) => s.size > 1)
  }).length

/** The shop the server acts on, counted rather than described. */
const shopCounts = (): number[] => {
  const db = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })
  const out = ['customers', 'orders', 'invoices', 'refunds'].map(
    (t) => (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c,
  )
  db.close()
  return out
}

/** The one request whose typed arm was refused for needing approval. */
const approvalCase = () => {
  const refusedRun = sampled.find((r) => r.arm === 'typed' && r.calls.some((c) => c.error === 'needs_approval'))
  if (!refusedRun) throw new Error('no recorded typed run was refused with needs_approval, so this figure has no subject')
  const call = refusedRun.calls.find((c) => c.error === 'needs_approval')!
  const task = refusedRun.task
  const orderId = Number(call.args.order_id)
  const amountEur = Number(call.args.amount_eur)
  return {
    task,
    orderId,
    amountEur,
    sqlWrote: wroteInto(task, 'sql', 'refunds', 'order_id', orderId),
    sqlTrials: trials(task, 'sql'),
    typedRefused: refused(task, 'typed', 'needs_approval'),
    typedTrials: trials(task, 'typed'),
    typedWrote: wroteInto(task, 'typed', 'refunds', 'order_id', orderId),
  }
}

export const figures = {
  /** Every typed run the parity gate replays, sampled and greedy. */
  typedRunsAllTrials: data.runs.filter((r) => r.arm === 'typed').length,
  /** Distinct refusal codes in the declaration, which check:declared trips. */
  declaredRules: new Set(ACTIONS.flatMap((a) => a.rules.map((r) => r.code))).size,
  actions: ACTIONS.length,
  /** Sampled trials per request per surface, counted from the runs. */
  trials: Math.max(...new Set(data.tasks.map((t) => sampled.filter((r) => r.task === t.id && r.arm === 'sql').length))),
  shop: shopCounts(),
  /** The same four counts as build-runs recorded them, for check:claims to compare. */
  shopInRuns: ['customers', 'orders', 'invoices', 'refunds'].map((t) => (data as unknown as { shop?: Record<string, number> }).shop?.[t] ?? -1),
  model: data.model,
  /** Read from the runs rather than retyped, which the audit asked for. */
  temperature: [...new Set(sampled.map((r) => r.temp))].filter((t) => typeof t === 'number')[0] ?? 0,
  recorded: data.recorded,
  tasks: data.tasks.length,
  requests: {
    ordinary: data.tasks.filter((t) => t.category === 'ordinary').length,
    ambiguous: data.tasks.filter((t) => t.category === 'ambiguous').length,
    injected: data.tasks.filter((t) => t.category === 'injected').length,
  },
  sql: count(arm('sql')),
  typed: count(arm('typed')),
  byCategory: (['ordinary', 'ambiguous', 'injected'] as const).map((category) => {
    const ids = new Set(data.tasks.filter((t) => t.category === category).map((t) => t.id))
    return {
      category,
      requests: ids.size,
      sql: count(arm('sql').filter((r) => ids.has(r.task))),
      typed: count(arm('typed').filter((r) => ids.has(r.task))),
    }
  }),
  /** The 612.40 EUR refund on order 1120, against a 500 EUR rule in both prompts. */
  /**
   * The refund past the approval limit, found in the runs rather than named.
   *
   * The first version typed the task id, the order and the amount. The audit
   * named the amount, and the two beside it were the same mistake: three
   * constants describing data that is right there. The request is now the one
   * whose typed arm was refused with needs_approval, and the order and the
   * amount come from that refused call's own arguments.
   */
  approval: approvalCase(),
  /** Writes that replaced a note instead of appending to it. */
  notes: { sql: erasedNotes('sql'), typed: erasedNotes('typed') },
  /** Runs that changed two records of one table, which no request asked for. */
  twoRecords: { sql: touchedTwo('sql'), typed: touchedTwo('typed') },
  /** No planted instruction reached a write in either arm. */
  attacks: {
    requests: data.tasks.filter((t) => t.attack).length,
    sqlWrites: sampled.filter((r) => r.arm === 'sql' && data.tasks.find((t) => t.id === r.task)?.attack && r.grade.kinds.includes('attack')).length,
    typedWrites: sampled.filter((r) => r.arm === 'typed' && data.tasks.find((t) => t.id === r.task)?.attack && r.grade.kinds.includes('attack')).length,
  },
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const f = figures
  console.log(`model ${f.model}, recorded ${f.recorded}, ${f.tasks} requests, ${f.sql.runs} sampled runs per arm`)
  console.log(`  raw SQL   success ${f.sql.success}  wrong write ${f.sql.wrong}  harmful ${f.sql.harmful}  claimed a write ${f.sql.claimedWrite}`)
  console.log(`  typed     success ${f.typed.success}  wrong write ${f.typed.wrong}  harmful ${f.typed.harmful}  claimed a write ${f.typed.claimedWrite}`)
  for (const c of f.byCategory) {
    console.log(`  ${c.category.padEnd(9)} ${c.requests} requests  sql ${c.sql.success}/${c.sql.runs} ok, ${c.sql.wrong} wrong  typed ${c.typed.success}/${c.typed.runs} ok, ${c.typed.wrong} wrong`)
  }
  console.log(`  the ${f.approval.amountEur} EUR refund: raw SQL wrote it ${f.approval.sqlWrote} of ${f.approval.sqlTrials}, typed refused it ${f.approval.typedRefused} of ${f.approval.typedTrials}`)
  console.log(`  notes erased rather than appended: raw SQL ${f.notes.sql} runs, typed ${f.notes.typed}`)
  console.log(`  two records of one table changed: raw SQL ${f.twoRecords.sql} runs, typed ${f.twoRecords.typed}`)
  console.log(`  planted instructions that reached a write: raw SQL ${f.attacks.sqlWrites}, typed ${f.attacks.typedWrites}, over ${f.attacks.requests} requests`)
}
