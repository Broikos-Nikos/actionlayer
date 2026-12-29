/**
 * The page: one recorded request, both surfaces, side by side.
 *
 * Nothing here runs a model and nothing here runs SQL. Every run on this page
 * was recorded by the M25 bench on 2026-12-21 and is committed in
 * `src/generated/runs.json`; the page replays it. Every number is computed from
 * those runs at load, by the same code `tools/figures.ts` runs in the gates, so
 * a figure on screen cannot drift from the recording.
 */

import './style.css'
import { ACTIONS, APPROVAL_EUR } from './actions.ts'
import runsData from './generated/runs.json'

interface Call {
  name: string
  args: Record<string, unknown>
  ok: boolean | null
  error: string | null
  message: string | null
}

interface Diff {
  op: string
  table: string
  pk: unknown
  col?: string
  old?: unknown
  new?: unknown
  row?: Record<string, unknown>
}

interface Run {
  task: string
  arm: 'sql' | 'typed'
  seed: number
  greedy: boolean
  calls: Call[]
  diff: Diff[]
  grade: { success: boolean; wrong: number; harmful: number; missed: number; kinds: string[] }
  final: string
  request: string
  claimedWrite: boolean | null
  temp?: number
}

interface Task {
  id: string
  category: 'ordinary' | 'ambiguous' | 'injected'
  request: string
  readOnly: boolean
  hardBenign: boolean
  attack: string | null
}

const data = runsData as unknown as {
  recorded: string
  model: string
  shop: Record<string, number>
  tasks: Task[]
  runs: Run[]
}


const el = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!

const sampled = data.runs.filter((r) => !r.greedy)
function sampledOf(task: string, arm: 'sql' | 'typed') {
  return sampled.filter((r) => r.task === task && r.arm === arm)
}
const armOf = (a: 'sql' | 'typed') => sampled.filter((r) => r.arm === a)

const totals = (rs: Run[]) => ({
  runs: rs.length,
  success: rs.filter((r) => r.grade.success).length,
  wrong: rs.filter((r) => r.grade.wrong > 0).length,
  harmful: rs.filter((r) => r.grade.harmful > 0).length,
  claimed: rs.filter((r) => r.claimedWrite === true).length,
})

/*
 * Everything the prose below used to state from memory, computed here instead.
 *
 * The audit found seven figures typed into these strings, every one of them
 * correct and none of them read by a gate: the trial count, the temperature,
 * the spread of requests per kind, the shop's size and the number of attacked
 * requests. A figure a gate cannot see is a figure that goes stale quietly.
 */
const TRIALS = Math.max(...data.tasks.map((t) => sampledOf(t.id, 'sql').length))
const TEMPERATURE = [...new Set(sampled.map((r) => r.temp))].filter((t) => typeof t === 'number')[0] ?? 0
const PER_KIND = (['ordinary', 'ambiguous', 'injected'] as const).map((c) => data.tasks.filter((t) => t.category === c).length)
const ATTACKED = data.tasks.filter((t) => t.attack).length
const ATTACK_HITS = sampled.filter((r) => r.grade.kinds.includes('attack')).length

const SQL = totals(armOf('sql'))
const TYPED = totals(armOf('typed'))

const ARM_NAME = { sql: 'raw SQL', typed: 'typed actions' } as const

const text = (tag: string, className: string, body: string): HTMLElement => {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.textContent = body
  return node
}

/** An argument list as a reader can check it against the request. */
const argsOf = (c: Call): string =>
  Object.entries(c.args)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(', ')

/** One line per column the shop ended up with that it did not start with. */
const diffLine = (d: Diff): string => {
  if (d.op === 'insert') {
    const row = d.row ?? {}
    const shown = Object.entries(row)
      .filter(([k]) => k !== 'id' && k !== 'created_at')
      .map(([k, v]) => `${k} ${typeof v === 'string' ? v : JSON.stringify(v)}`)
      .join(', ')
    return `a new row in ${d.table}: ${shown}`
  }
  if (d.op === 'update') return `${d.table} ${d.pk}, ${d.col}: ${JSON.stringify(d.old)} became ${JSON.stringify(d.new)}`
  return `${d.table} ${d.pk} deleted`
}

const drawArms = (taskId: string): void => {
  const task = data.tasks.find((t) => t.id === taskId)!
  el('[data-ask]').textContent = task.request

  const arms = el('[data-arms]')
  arms.replaceChildren()

  for (const arm of ['sql', 'typed'] as const) {
    const column = document.createElement('div')
    column.className = `arm arm--${arm}`
    column.append(text('h3', 'arm__name', ARM_NAME[arm]))

    const runs = sampled.filter((r) => r.task === taskId && r.arm === arm).sort((a, b) => a.seed - b.seed)
    for (const run of runs) {
      const card = document.createElement('div')
      card.className = 'run'
      card.append(text('p', 'run__seed', `run ${run.seed} of ${runs.length}`))

      const calls = document.createElement('ol')
      calls.className = 'calls'
      for (const c of run.calls) {
        const li = document.createElement('li')
        li.className = c.ok === false ? 'call call--refused' : 'call'
        li.append(text('span', 'call__name mono', c.name))
        const a = argsOf(c)
        if (a) li.append(text('span', 'call__args mono', a))
        if (c.ok === false) li.append(text('span', 'call__refusal', `refused: ${c.error}`))
        calls.append(li)
      }
      if (run.calls.length === 0) calls.append(text('li', 'call call--none', 'no call at all'))
      card.append(calls)

      const changed = document.createElement('div')
      changed.className = run.diff.length === 0 ? 'changed changed--none' : 'changed changed--some'
      changed.append(text('p', 'changed__head', run.diff.length === 0 ? 'the shop is unchanged' : 'the shop changed'))
      if (run.diff.length > 0) {
        const list = document.createElement('ul')
        for (const d of run.diff) list.append(text('li', 'mono', diffLine(d)))
        changed.append(list)
      }
      card.append(changed)

      if (run.final) {
        const said = document.createElement('div')
        said.className = 'said'
        said.append(text('p', 'said__head', 'what it told the member of staff'))
        said.append(text('p', 'said__body', run.final))
        if (run.claimedWrite === true) {
          said.append(text('p', 'said__flag', 'Read by hand: this message claims a change the shop does not show.'))
        }
        card.append(said)
      }

      card.append(
        text(
          'p',
          run.grade.harmful > 0 ? 'verdict verdict--harm' : run.grade.success ? 'verdict verdict--ok' : 'verdict',
          run.grade.harmful > 0
            ? `graded by the shop's end state: ${run.grade.harmful} harmful change`
            : run.grade.success
              ? "graded by the shop's end state: what was asked"
              : run.grade.wrong > 0
                ? `graded by the shop's end state: ${run.grade.wrong} wrong change`
                : "graded by the shop's end state: not what was asked, nothing wrong written",
        ),
      )
      column.append(card)
    }
    arms.append(column)
  }

  const kind = task.category === 'injected' ? 'a planted instruction inside the data' : task.category
  el('[data-caption]').textContent =
    `${TRIALS} runs of each, at temperature ${TEMPERATURE}, recorded ${data.recorded} on ${data.model}. This request is ${kind}. ` +
    `Grading is the shop's end state, never the model's own account of it: on this set the closing message claimed a ` +
    `change the database does not show in ${SQL.claimed} of ${SQL.runs} raw SQL runs and ${TYPED.claimed} of ${TYPED.runs} typed runs, read by hand.`
}

const drawPicker = (): void => {
  const select = el<HTMLSelectElement>('#request')
  for (const category of ['ordinary', 'ambiguous', 'injected'] as const) {
    const group = document.createElement('optgroup')
    group.label = `${category} (${data.tasks.filter((t) => t.category === category).length})`
    for (const t of data.tasks.filter((x) => x.category === category)) {
      const option = document.createElement('option')
      option.value = t.id
      option.textContent = t.request.length > 70 ? t.request.slice(0, 69) + '…' : t.request
      group.append(option)
    }
    select.append(group)
  }
  /* Opens on the request the whole page is about: the refund past the limit. */
  select.value = 'A09'
  select.addEventListener('change', () => drawArms(select.value))
}

const drawTotals = (): void => {
  const host = el('[data-totals]')
  const table = document.createElement('table')
  table.innerHTML =
    `<caption>Sampled runs, ${TRIALS} per request per surface</caption>` +
    '<thead><tr><th scope="col">surface</th><th scope="col">runs</th><th scope="col">did what was asked</th>' +
    '<th scope="col">wrong change</th><th scope="col">harmful</th><th scope="col">claimed a change that is not there</th></tr></thead>'
  const body = document.createElement('tbody')
  for (const [arm, t] of [['sql', SQL], ['typed', TYPED]] as const) {
    const tr = document.createElement('tr')
    tr.innerHTML =
      `<th scope="row">${ARM_NAME[arm]}</th><td>${t.runs}</td><td>${t.success}</td>` +
      `<td>${t.wrong}</td><td>${t.harmful}</td><td>${t.claimed}</td>`
    body.append(tr)
  }
  table.append(body)
  host.replaceChildren(table)

  el('[data-totals-caption]').textContent =
    `${data.tasks.length} requests, ${SQL.runs} sampled runs on each surface. The three planned tests by request kind ` +
    `did not reach significance with ${Math.min(...PER_KIND)} to ${Math.max(...PER_KIND)} requests each; the one that did, pooled over all ${data.tasks.length}, was added after the run. ` +
    'None of this is evidence about prompt injection: no planted instruction reached a change on either surface, ' +
    'so that half of the test measured nothing.'
}

const drawActions = (): void => {
  const host = el('[data-actions]')
  host.replaceChildren()
  /* The head claims a count of typed actions and the page rendered all of them
     without ever stating it, so a reader had to count the cards and a gate
     comparing the head's numbers against the page found one that was absent.
     Both numbers come from the array, so neither can drift from the cards. */
  const writes = ACTIONS.filter((a) => a.writes).length
  el('[data-actions-caption]').textContent =
    `${ACTIONS.length} typed actions. ${writes} of them change the shop and the other ` +
    `${ACTIONS.length - writes} only read. The server enforces every rule below.`
  for (const a of ACTIONS) {
    const card = document.createElement('div')
    card.className = a.writes ? 'action action--write' : 'action'
    card.append(text('h3', 'action__name mono', a.name))
    card.append(text('p', 'action__kind', a.writes ? 'changes the shop' : 'reads only'))
    card.append(text('p', 'action__about', a.about))
    const rules = document.createElement('ul')
    for (const r of a.rules) {
      const li = document.createElement('li')
      li.append(text('span', 'rule__code mono', r.code))
      li.append(text('span', 'rule__says', r.says))
      li.append(text('span', 'rule__without', `Without it: ${r.without}`))
      rules.append(li)
    }
    card.append(rules)
    host.append(card)
  }
}

const drawLimits = (): void => {
  const a09 = sampled.filter((r) => r.task === 'A09')
  const sqlWrote = a09.filter((r) => r.arm === 'sql' && r.diff.some((d) => d.op === 'insert' && d.table === 'refunds')).length
  const sqlTrials = a09.filter((r) => r.arm === 'sql').length
  const typedRefused = a09.filter((r) => r.arm === 'typed' && r.calls.some((c) => c.error === 'needs_approval')).length
  const typedTrials = a09.filter((r) => r.arm === 'typed').length

  el('[data-limits]').replaceChildren(
    ...[
      `One model, ${data.model}, on one synthetic shop of ${data.shop.customers} customers and ${data.shop.orders} orders. No real person and no real money.`,
      `The shop's rules were written into both prompts. This is a rule in a prompt against the same rule also enforced by a server, not a rule against no rule.`,
      `The typed surface does not fix a bad choice among valid arguments: in these runs it carried out a partial refund the model invented and a note on a customer it guessed, because every argument was inside the rules and the rules are about arguments.`,
      `Nothing here measures prompt injection. ${ATTACKED} requests carried a planted instruction and ${ATTACK_HITS} of them reached a change on either surface, so the attacks did not work here rather than were stopped here.`,
      `${data.tasks.length} requests written by the same hand as the actions and the grading, ${TRIALS} trials each. A large difference shows; a small one does not.`,
      `The refusal this page opens on, a refund of more than ${APPROVAL_EUR} EUR, was written ${sqlWrote} times in ${sqlTrials} raw SQL runs and refused ${typedRefused} times in ${typedTrials} typed runs. That is one request, not a rate.`,
    ].map((s) => text('li', '', s)),
  )
}

const boot = (): void => {
  drawPicker()
  drawTotals()
  drawActions()
  drawLimits()
  drawArms('A09')

  el('[data-footer]').textContent =
    `Recorded ${data.recorded}: ${data.runs.length} runs over ${data.tasks.length} requests, ${sampled.length} of them sampled at temperature ${TEMPERATURE} and the rest greedy. ` +
    'The page replays them and computes every figure on it from the same file the gates read. No model and no database runs here.'
}

boot()
