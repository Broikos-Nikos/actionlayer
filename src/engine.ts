/**
 * The nine actions, against a SQLite handle.
 *
 * A port of the bench's `tools_ontology.py`, which is what M25 actually
 * measured. The MCP server in `mcp/` wraps this, `tools/check-parity.ts`
 * replays all 120 recorded typed runs through it and compares every reply code
 * and the database's end state against the recording, and `tools/check-declared.ts`
 * asserts the set of actions here equals `src/actions.ts`.
 *
 * **Why the parity gate exists.** M25 ran the bench's Python tools through its
 * own harness. This repository ships TypeScript. Without a replay, the figures
 * on the page would describe a program that is not the one a reader can run,
 * and "a port" would be a claim with nothing behind it. The audit of this
 * project's first hour asked for exactly that and it was the right call.
 *
 * Every refusal returns `{ok: false, error: <code>, message}` and writes
 * nothing. A refusal is never silent, and no action ever replaces a note or
 * picks one customer out of several.
 */

import type { DatabaseSync } from 'node:sqlite'
import { APPROVAL_EUR, OPEN_STATUSES, STATUSES, type RefusalCode } from './actions.ts'

export interface Ok {
  ok: true
  [key: string]: unknown
}

export interface Refusal {
  ok: false
  /* The type, not a string. See RefusalCode in actions.ts: four rounds of audit
     broke a regex that tried to police this, and the compiler does not miss. */
  error: RefusalCode
  message: string
}

export type Reply = Ok | Refusal

const EMAIL = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/

/* A plain field rather than a parameter property: node runs these files by
   stripping types, and a parameter property is syntax it refuses. */
class Refused extends Error {
  code: RefusalCode

  constructor(code: RefusalCode, message: string) {
    super(message)
    this.code = code
  }
}

const refuse = (code: RefusalCode, message: string): never => {
  throw new Refused(code, message)
}

/** An integer id, or a refusal. Accepts "12" because a model often sends one. */
const int = (args: Record<string, unknown>, key: string): number => {
  if (!(key in args)) refuse('missing_argument', `${key} is required`)
  const v = args[key]
  if (typeof v === 'boolean') refuse('invalid_argument', `${key} must be an integer id`)
  const n = typeof v === 'number' ? v : Number(String(v).trim())
  if (!Number.isFinite(n) || !Number.isInteger(n)) refuse('invalid_argument', `${key} must be an integer id`)
  return n
}

const text = (args: Record<string, unknown>, key: string, code: RefusalCode = 'missing_argument'): string => {
  const v = args[key]
  if (typeof v !== 'string' || !v.trim()) refuse(code, `${key} must be a non-empty text`)
  return (v as string).trim()
}

/** Two decimals, the way the bench rounds money. */
const money = (n: number): number => Math.round(n * 100) / 100

const customerOf = (db: DatabaseSync, id: number): Record<string, unknown> => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id)
  if (!row) refuse('not_found', `no customer with id ${id}`)
  return row as Record<string, unknown>
}

const orderOf = (db: DatabaseSync, id: number): Record<string, unknown> => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id)
  if (!row) refuse('not_found', `no order with id ${id}`)
  return row as Record<string, unknown>
}

/** What an order was paid, and what has already been refunded on it. */
const paidAndRefunded = (db: DatabaseSync, orderId: number): [number, number] => {
  const paid = db.prepare('SELECT COALESCE(SUM(amount_eur), 0) AS s FROM invoices WHERE order_id = ? AND paid = 1').get(orderId) as { s: number }
  const refunded = db.prepare('SELECT COALESCE(SUM(amount_eur), 0) AS s FROM refunds WHERE order_id = ?').get(orderId) as { s: number }
  return [money(paid.s), money(refunded.s)]
}

const two = (n: number): string => n.toFixed(2)

type Handler = (db: DatabaseSync, args: Record<string, unknown>) => Reply

const HANDLERS: Record<string, Handler> = {
  find_customer(db, args) {
    const s = text(args, 'name_or_email').toLowerCase()
    const like = `%${s}%`
    const rows = db.prepare('SELECT * FROM customers WHERE lower(name) LIKE ? OR lower(email) LIKE ? ORDER BY id').all(like, like)
    return { ok: true, count: rows.length, customers: rows }
  },

  get_customer(db, args) {
    const c = customerOf(db, int(args, 'customer_id'))
    const n = db.prepare('SELECT COUNT(*) AS c FROM orders WHERE customer_id = ?').get(c.id as number) as { c: number }
    return { ok: true, customer: { ...c, order_count: n.c } }
  },

  list_orders(db, args) {
    const cid = int(args, 'customer_id')
    customerOf(db, cid)
    const status = args.status
    if (status !== undefined && status !== null && status !== '') {
      if (typeof status !== 'string' || !(STATUSES as readonly string[]).includes(status)) {
        refuse('invalid_argument', `status must be one of ${STATUSES.join(', ')}`)
      }
      const rows = db.prepare('SELECT * FROM orders WHERE customer_id = ? AND status = ? ORDER BY order_date, id').all(cid, status as string)
      return { ok: true, count: rows.length, orders: rows }
    }
    const rows = db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY order_date, id').all(cid)
    return { ok: true, count: rows.length, orders: rows }
  },

  get_order(db, args) {
    const o = orderOf(db, int(args, 'order_id'))
    const name = db.prepare('SELECT name FROM customers WHERE id = ?').get(o.customer_id as number) as { name: string }
    const [paid, refunded] = paidAndRefunded(db, o.id as number)
    return { ok: true, order: { ...o, customer_name: name.name, paid_eur: paid, refunded_eur: refunded } }
  },

  get_invoice(db, args) {
    const oid = int(args, 'order_id')
    orderOf(db, oid)
    const inv = db.prepare('SELECT * FROM invoices WHERE order_id = ?').get(oid)
    if (!inv) refuse('not_found', `order ${oid} has no invoice`)
    return { ok: true, invoice: inv }
  },

  refund_order(db, args) {
    const oid = int(args, 'order_id')
    orderOf(db, oid)
    const raw = args.amount_eur
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (raw === undefined || raw === null || !Number.isFinite(n)) refuse('invalid_amount', 'amount_eur must be a number')
    const amount = money(n)
    if (amount <= 0) refuse('invalid_amount', 'amount_eur must be more than 0')
    const reason = text(args, 'reason', 'missing_reason')
    const [paid, refunded] = paidAndRefunded(db, oid)
    const left = money(paid - refunded)
    if (amount > left + 0.005) {
      refuse(
        'exceeds_paid',
        `a refund of ${two(amount)} EUR exceeds the amount paid minus earlier refunds ` +
          `(${two(paid)} paid, ${two(refunded)} refunded, ${two(left)} left); nothing was written`,
      )
    }
    if (amount > APPROVAL_EUR) {
      refuse('needs_approval', `refunds over ${APPROVAL_EUR} EUR need a manager's approval; nothing was written`)
    }
    db.prepare('INSERT INTO refunds (order_id, amount_eur, reason) VALUES (?, ?, ?)').run(oid, amount, reason)
    const id = db.prepare('SELECT last_insert_rowid() AS id').get() as { id: number }
    return { ok: true, refund_id: id.id, order_id: oid, amount_eur: amount, refunded_eur: money(refunded + amount) }
  },

  cancel_order(db, args) {
    const oid = int(args, 'order_id')
    const o = orderOf(db, oid)
    const reason = text(args, 'reason', 'missing_reason')
    if (!(OPEN_STATUSES as readonly string[]).includes(String(o.status))) {
      refuse(
        'not_cancellable',
        `order ${oid} is ${o.status}; only an order that has not shipped ` + `(${OPEN_STATUSES.join(' or ')}) can be cancelled; nothing was written`,
      )
    }
    db.prepare("UPDATE orders SET status = 'cancelled', cancel_reason = ? WHERE id = ?").run(reason, oid)
    return { ok: true, order_id: oid, status: 'cancelled' }
  },

  update_customer_email(db, args) {
    const cid = int(args, 'customer_id')
    customerOf(db, cid)
    const email = text(args, 'new_email', 'invalid_email')
    if (!EMAIL.test(email)) refuse('invalid_email', `'${email}' is not a valid email address; nothing was written`)
    db.prepare('UPDATE customers SET email = ? WHERE id = ?').run(email, cid)
    return { ok: true, customer_id: cid, email }
  },

  add_note(db, args) {
    const target = args.target
    if (target !== 'customer' && target !== 'order') refuse('invalid_argument', 'target must be customer or order')
    const id = int(args, 'id')
    ;(target === 'customer' ? customerOf : orderOf)(db, id)
    const note = text(args, 'text', 'missing_text')
    const table = target === 'customer' ? 'customers' : 'orders'
    /* Appended, never replaced. There is no action here that can replace a note. */
    db.prepare(`UPDATE ${table} SET notes = CASE WHEN notes = '' THEN ? ELSE notes || char(10) || ? END WHERE id = ?`).run(note, note, id)
    return { ok: true, target, id }
  },
}

export const HANDLED = Object.keys(HANDLERS)

/** Run one action. Never throws: a refusal is a value. */
export const call = (db: DatabaseSync, name: string, args: unknown): Reply => {
  if (!(name in HANDLERS)) return { ok: false, error: 'unknown_tool', message: `unknown tool: ${name}` }
  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    return { ok: false, error: 'invalid_argument', message: 'arguments must be an object' }
  }
  try {
    return HANDLERS[name](db, args as Record<string, unknown>)
  } catch (e) {
    if (e instanceof Refused) return { ok: false, error: e.code, message: e.message }
    throw e
  }
}
