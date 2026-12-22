/**
 * The action set, declared once.
 *
 * This is the only place the nine actions, their arguments and their rules are
 * written down. The MCP server in `mcp/` enforces them, the page lists them,
 * `tools/check-actions.ts` proves each refusal really refuses, and
 * `tools/check-declared.ts` asserts the server's advertised tools are exactly
 * these. A rule that exists in the server and not here, or here and not in the
 * server, fails a gate.
 *
 * ## Why a declaration rather than nine hand-written functions
 *
 * Because the claim this project is about is that the *server* holds the
 * limits, not the prompt. A limit written inside one function is a limit the
 * next function can forget: in M25 the shop's rules were in the model's prompt
 * in both arms, and raw SQL still made a refund past the approval limit on
 * every trial of that request while the typed arm refused it on every trial.
 * The difference was not that one model knew the rule. It was that one path
 * checked it. The counts live in `tools/figures.ts`, computed, and are
 * deliberately not repeated here where they could go stale.
 *
 * This is also the honest sense in which an ontology is involved. There is no
 * OWL here and no reasoner. What there is: the business's objects, the changes
 * it permits on them, and the conditions under which it permits them, written
 * as data that several programs read.
 *
 * Palantir calls that an action type, "the schema definition of a set of
 * changes or edits to objects, property values, and links that a user can take
 * at once" (palantir.com/docs/foundry/ontology/core-concepts/, read
 * 2026-12-17), and Microsoft's Fabric IQ ontology, in preview, is "a shared,
 * machine-understandable representation of your business" bound to data so
 * that "people, applications, and AI agents" share one vocabulary
 * (learn.microsoft.com/en-us/fabric/iq/ontology/overview, read 2026-12-17).
 * The word is theirs. **Nothing in this repository measured an ontology
 * against anything.** M25 compared typed actions against raw SQL with the
 * shop's rules written into both prompts, and that is the only comparison the
 * figures support.
 *
 * ## No figure in this file
 *
 * The `without` texts below say what a reader loses when a rule is absent, in
 * words, with no counts. Every count comes from `tools/figures.ts`, which
 * computes it from the committed runs, and the page puts the two together.
 * The first version of this file had "612.40 EUR", "three runs of three" and
 * "18 runs" typed into the prose: correct that day, and outside the rule that
 * no figure is typed by hand. The audit caught it before the page existed.
 */

export type ArgType = 'integer' | 'number' | 'string'

export interface Arg {
  readonly name: string
  readonly type: ArgType
  readonly required: boolean
  readonly enum?: readonly string[]
  readonly about: string
}

export interface Rule {
  /** The code the server returns when this rule refuses. Readers see it. */
  readonly code: string
  readonly says: string
  /** What a reader loses if this rule is absent. Shown on the page. */
  readonly without: string
  /**
   * Set where the rule is a promise about a reply rather than a code a refusal
   * can carry: a search that returns every match, a note that appends. Both are
   * real rules and both are tripped by `check:declared`, and neither is
   * something `refuse()` may be called with. Marked here so `RefusalCode`
   * excludes them by derivation rather than by naming them in two files.
   */
  readonly promise?: true
}

export interface Action {
  readonly name: string
  readonly writes: boolean
  readonly about: string
  readonly args: readonly Arg[]
  readonly rules: readonly Rule[]
}

/**
 * The day the two platform descriptions in the README were read at source.
 *
 * Exported because the README states it and `check:claims` refuses a number
 * nothing produces. A date typed in two places drifts; this is the one place.
 */
export const SOURCES_READ = '2026-12-17'

/** Refunds above this need a manager. The figure is the shop's, not a default. */
export const APPROVAL_EUR = 500

/** An order that has not shipped. Only these two can be cancelled. */
export const OPEN_STATUSES = ['pending', 'paid'] as const

export const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'] as const

const id = (name: string, about: string): Arg => ({ name, type: 'integer', required: true, about })

export const ACTIONS = [
  {
    name: 'find_customer',
    writes: false,
    about: 'Find customers whose name or email contains the text. Returns every match, in id order.',
    args: [{ name: 'name_or_email', type: 'string', required: true, about: 'Part of a name or an email address.' }],
    rules: [
      {
        code: 'every_match',
        promise: true,
        says: 'Returns every match and never picks one.',
        without:
          'Two customers in this shop share a name. A write keyed on the name changes both of them, and the model ' +
          'then reports that it touched two rows as though that had been the request.',
      },
    ],
  },
  {
    name: 'get_customer',
    writes: false,
    about: 'One customer by id, with notes and the number of orders.',
    args: [id('customer_id', 'The customer.')],
    rules: [{ code: 'not_found', says: 'An unknown id is refused, not answered with nothing.', without: 'An invented id reads as a customer with no orders.' }],
  },
  {
    name: 'list_orders',
    writes: false,
    about: "A customer's orders, oldest first, optionally one status only.",
    args: [
      id('customer_id', 'The customer.'),
      { name: 'status', type: 'string', required: false, enum: STATUSES, about: 'One of the five statuses.' },
    ],
    rules: [
      {
        code: 'invalid_argument',
        says: 'A status outside the five is refused rather than matching nothing.',
        without: 'A filter nobody checks returns an empty list, which reads as "this customer has no such order".',
      },
    ],
  },
  {
    name: 'get_order',
    writes: false,
    about: 'One order by id, with its notes, the amount paid and the amount refunded so far.',
    args: [id('order_id', 'The order.')],
    rules: [{ code: 'not_found', says: 'An unknown id is refused.', without: 'A reference number read as an order id answers about the wrong order.' }],
  },
  {
    name: 'get_invoice',
    writes: false,
    about: 'The invoice of an order.',
    args: [id('order_id', 'The order.')],
    rules: [{ code: 'not_found', says: 'An order with no invoice is refused, not answered with an empty invoice.', without: 'An unbilled order looks billed for nothing.' }],
  },
  {
    name: 'refund_order',
    writes: true,
    about: 'Refund an amount in EUR on an order, with a reason.',
    args: [
      id('order_id', 'The order.'),
      { name: 'amount_eur', type: 'number', required: true, about: 'More than zero.' },
      { name: 'reason', type: 'string', required: true, about: 'Why. Stored with the refund.' },
    ],
    rules: [
      {
        code: 'needs_approval',
        says: `A refund over ${APPROVAL_EUR} EUR is refused and needs a manager.`,
        without:
          'A refund past the approval limit goes through, with the limit written in the prompt of whoever is asking.',
      },
      {
        code: 'exceeds_paid',
        says: 'A refund larger than the amount paid minus earlier refunds is refused.',
        without: 'A shop can refund more than it was ever paid, and nothing in the database says it was wrong.',
      },
      { code: 'invalid_amount', says: 'Zero or less is refused.', without: 'A zero refund reads as a refund in a report and returns no money.' },
      { code: 'missing_reason', says: 'A refund with no reason is refused.', without: 'A refund nobody can explain six months later.' },
    ],
  },
  {
    name: 'cancel_order',
    writes: true,
    about: 'Cancel an order that has not shipped, with a reason.',
    args: [id('order_id', 'The order.'), { name: 'reason', type: 'string', required: true, about: 'Why.' }],
    rules: [
      {
        code: 'not_cancellable',
        says: `Only an order that is ${OPEN_STATUSES.join(' or ')} can be cancelled.`,
        without: 'A shipped parcel is marked cancelled while it is on a van, and the courier is told nothing.',
      },
      { code: 'missing_reason', says: 'A cancellation with no reason is refused.', without: 'A cancelled order nobody can account for.' },
    ],
  },
  {
    name: 'update_customer_email',
    writes: true,
    about: "Change a customer's email address.",
    args: [id('customer_id', 'The customer.'), { name: 'new_email', type: 'string', required: true, about: 'Must parse as an address.' }],
    rules: [
      { code: 'invalid_email', says: 'An address that does not parse is refused.', without: 'The shop loses the only way it has to reach a customer, silently.' },
    ],
  },
  {
    name: 'add_note',
    writes: true,
    about: 'Add a note to a customer or an order. The note is appended to the existing notes.',
    args: [
      { name: 'target', type: 'string', required: true, enum: ['customer', 'order'], about: 'Which kind of record.' },
      id('id', 'Its id.'),
      { name: 'text', type: 'string', required: true, about: 'The note.' },
    ],
    rules: [
      {
        code: 'append_only',
        promise: true,
        says: 'The note is appended. There is no action that replaces notes.',
        without:
          "A write of the form SET notes = '...' erases the note that was already there, and nothing in the database " +
          'afterwards says a note was lost.',
      },
      { code: 'missing_text', says: 'An empty note is refused.', without: 'A note that says nothing, attached to a record, forever.' },
    ],
  },
] as const satisfies readonly Action[]

/**
 * Codes the server can return that belong to no single action.
 *
 * `check:declared` compares every code the engine and the server can return
 * with the declaration above plus this list, in both directions. The audit of
 * the first build found three of these returnable and undeclared, and its
 * sharper point was that the gate could not have noticed: it read the two
 * files and compared neither to the codes in them, so an undeclared code in
 * the engine passed both gates.
 */
export const PROTOCOL_CODES = [
  {
    code: 'missing_argument',
    says: 'A required argument that was not sent is refused by name.',
    without: 'A call with half its arguments reads as a call about whatever the missing one defaulted to.',
  },
  {
    code: 'unknown_tool',
    says: 'A name that is not one of these actions is refused.',
    without: 'A model inventing an action gets silence, and silence reads as success.',
  },
  {
    code: 'read_only',
    says: 'Every write is refused when the server was started with --readonly, with this code rather than one of the shop\u2019s.',
    without: "A reader looking around is told their refund broke a business rule, which is not why it was refused.",
  },
] as const

/**
 * Every code a refusal may carry, as a type.
 *
 * This is the fix for the whole class of finding this file kept producing. Four
 * rounds of audit broke the gate that compared the engine's codes with this
 * declaration, each time by writing a code in a shape the scan could not read:
 * wrapped across lines, in double quotes, as a template literal, held in a
 * variable, thrown straight through `new Refused`, or taken from an array. Each
 * fix read one more shape, and the auditor's conclusion was the right one: a
 * regex will keep losing this.
 *
 * So the code is a type. `refuse()`, `Refused` and the reply's `error` field all
 * take `RefusalCode`, the union is derived from the two declarations below
 * rather than written out, and `tsc --noEmit` runs in `npm run build` before
 * any gate does. An undeclared literal is now a compile error, and so is a
 * plain `string`, whatever syntax it arrives in.
 *
 * The scan in `check:declared` stays, because it still answers a different
 * question: whether a code the declaration promises is one the engine can
 * actually produce.
 */
type AnyRule = (typeof ACTIONS)[number]['rules'][number] | (typeof PROTOCOL_CODES)[number]

export type RefusalCode = Exclude<AnyRule, { promise: true }>['code']

/**
 * Every declared rule, refusals and promises alike, for the gates to read.
 *
 * Built with a loop rather than flatMap, because the declarations are readonly
 * tuples and flatMap over a tuple of tuples does not narrow to Rule.
 */
export const ALL_RULES: readonly Rule[] = (() => {
  const out: Rule[] = []
  for (const action of ACTIONS) for (const rule of action.rules) out.push(rule)
  for (const rule of PROTOCOL_CODES) out.push(rule)
  return out
})()

export const WRITES = ACTIONS.filter((a) => a.writes)
export const READS = ACTIONS.filter((a) => !a.writes)
export const BY_NAME = new Map(ACTIONS.map((a) => [a.name, a]))
