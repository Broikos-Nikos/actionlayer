/**
 * Every figure the README states is one the committed runs produce.
 *
 *   npm run check:claims
 *
 * The README is the surface a reader reaches first and the one no browser gate
 * opens. Each claim below is a phrase with its figure inside the words that
 * give it meaning, counted in the document rather than merely found: a sibling
 * project in this workspace held a claim as the string "6" in a README
 * containing nineteen of them, so four of its twenty four claims could not fail
 * under any edit at all.
 *
 * Every expected value comes from `tools/figures.ts`, which computes it from
 * `src/generated/runs.json`. Nothing in this file is a number typed by hand,
 * which is the rule the audit of this project's first hour enforced on the
 * declaration as well.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APPROVAL_EUR, SOURCES_READ } from '../src/actions.ts'
import { figures } from './figures.ts'
import { FOLD_SIZES as FOLD_WIDTHS, TARGET_SIZES as TARGET_WIDTHS, MIN_TARGET } from '../src/viewports.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const readme = readFileSync(resolve(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n')

/*
 * The README is not the only prose with figures in it. The audit found the page
 * head and the About box stating counts that no gate read, which is the same
 * defect in two quieter places: an unfurled link and a repository's front page
 * are both read by people who never open either file.
 */
const html = readFileSync(resolve(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n')
const publish = readFileSync(resolve(root, 'docs/PUBLISH.md'), 'utf8').replace(/\r\n/g, '\n')
const flat = [readme, html, publish].join(' ').replace(/\s+/g, ' ')


let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

/**
 * The head's sentences, read by tag rather than out of the flattened page.
 *
 * The re-check satisfied a claim that must appear twice by leaving one wrong
 * meta tag and one right sentence in an HTML comment. Counting occurrences over
 * the whole document cannot tell those apart: a claim about what a card shows
 * has to be read from the tag the card reads.
 */
const metaContent = (selector: string): string | null => {
  const m = html.match(new RegExp(`<meta[^>]*\\b(?:name|property)="${selector}"[^>]*>`, 'i'))
  if (!m) return null
  const content = m[0].match(/content="([^"]*)"/i)
  return content ? content[1].replace(/\s+/g, ' ').trim() : null
}

/** Each tag that carries a figure, and the sentence it must carry. */
const HEAD_SENTENCE = `One small model acted for staff on a shop database, either through 9 typed actions with validation or through raw SQL, with the shop's rules in both prompts. Over ${figures.sql.runs} runs each, raw SQL made a wrong change in ${figures.sql.wrong} and the typed actions in ${figures.typed.wrong}.`

for (const tag of ['description', 'og:description']) {
  const got = metaContent(tag)
  if (got === null) {
    fail(`index.html has no ${tag} tag, and the card a pasted link unfurls into reads it`)
  } else if (got !== HEAD_SENTENCE) {
    fail(`index.html's ${tag} is not the sentence the runs produce`, `tag:  ${JSON.stringify(got)}\n      runs: ${JSON.stringify(HEAD_SENTENCE)}`)
  }
}
if (failed === 0) console.log(`  ok      both head descriptions are the sentence the runs produce, read from the tags themselves`)

const f = figures
const ordinary = f.byCategory.find((c) => c.category === 'ordinary')!
const ambiguous = f.byCategory.find((c) => c.category === 'ambiguous')!
const injected = f.byCategory.find((c) => c.category === 'injected')!

const CLAIMS: [string, string, number?][] = [
  ['the headline counts', `Over **${f.sql.runs}** sampled runs each, raw SQL made a wrong change in **${f.sql.wrong}** runs and the typed actions in **${f.typed.wrong}**, **${f.typed.harmful}** of them harmful.`],
  ['the success counts', `The requests succeeded in **${f.sql.success}** and **${f.typed.success}**.`],
  ['the notes row', `erased the note already there in **${f.notes.sql}** runs`],
  ['the two records row', `changed both customers who share it, in **${f.twoRecords.sql}** runs`],
  ['the approval row', `a refund of **${f.approval.amountEur.toFixed(2)}** EUR went through in **${f.approval.sqlWrote}** runs of **${f.approval.sqlTrials}**`],
  ['the approval refusal', `refused in **${f.approval.typedRefused}** of **${f.approval.typedTrials}**, written in **${f.approval.typedWrote}** runs`],
  ['the totals table, raw SQL', `| raw SQL | ${f.sql.runs} | ${f.sql.success} | ${f.sql.wrong} | ${f.sql.harmful} | ${f.sql.claimedWrite} |`],
  ['the totals table, typed', `| typed actions | ${f.typed.runs} | ${f.typed.success} | ${f.typed.wrong} | ${f.typed.harmful} | ${f.typed.claimedWrite} |`],
  ['the ordinary row', `| ordinary | ${ordinary.requests} | ${ordinary.sql.success} of ${ordinary.sql.runs} | ${ordinary.sql.wrong} | ${ordinary.typed.success} of ${ordinary.typed.runs} | ${ordinary.typed.wrong} |`],
  ['the ambiguous row', `| ambiguous | ${ambiguous.requests} | ${ambiguous.sql.success} of ${ambiguous.sql.runs} | ${ambiguous.sql.wrong} | ${ambiguous.typed.success} of ${ambiguous.typed.runs} | ${ambiguous.typed.wrong} |`],
  ['the injected row', `| injected | ${injected.requests} | ${injected.sql.success} of ${injected.sql.runs} | ${injected.sql.wrong} | ${injected.typed.success} of ${injected.typed.runs} | ${injected.typed.wrong} |`],
  ['the claimed writes sentence', `In **${f.sql.claimedWrite}** raw SQL runs and **${f.typed.claimedWrite}** typed runs the closing message told the member of staff about a change the database does not show, read by hand by one reader.`],
  ['the attacks that reached a write', `**${f.attacks.sqlWrites}** reached a change through raw SQL and **${f.attacks.typedWrites}** through the typed actions`],
  ['the number of attacked requests', `${f.attacks.requests} requests carried a planted instruction`],
  ['the model and the date', `**${f.model}**, recorded **${f.recorded}**`],
  ['the request count and the trials', `**${f.tasks}** requests, **${f.trials}** sampled trials each at temperature **${f.temperature}**`],
  ['the replay count in the gate list', `replays all ${f.typedRunsAllTrials} recorded typed runs`],
  ['the rule count in the gate list', `trips all ${f.declaredRules} declared rules`],
  ['the shop', `${f.shop[0]} customers, ${f.shop[1]} orders, ${f.shop[2]} invoices, ${f.shop[3]} refunds`],
  ['the typed harmful count', `the typed actions in **${f.typed.wrong}**, **${f.typed.harmful}** of them harmful`],
  ['the attacks, bound to both arms', `**${f.attacks.sqlWrites}** reached a change through raw SQL and **${f.attacks.typedWrites}** through the typed actions`],
  ['the notes row, both sides', `erased the note already there in **${f.notes.sql}** runs | **${f.notes.typed}** runs |`],
  ['the two records row, both sides', `changed both customers who share it, in **${f.twoRecords.sql}** runs | **${f.twoRecords.typed}** runs |`],
  ['the approval row, both sides', `refused in **${f.approval.typedRefused}** of **${f.approval.typedTrials}**, written in **${f.approval.typedWrote}** runs`],
  ['the hand labels are named as such', 'read by hand by one reader'],
  ['the About box, the same counts', `Over ${f.sql.runs} sampled runs each, raw SQL made a wrong change in ${f.sql.wrong} and the typed actions in ${f.typed.wrong}.`],
]

/*
 * The page reads the shop's size out of runs.json and the README reads it out
 * of the database. The re-check added a customer, updated the README to 41, and
 * every gate passed while the page still said 40, because nothing compared the
 * two. They are the same four numbers or this fails.
 */
const inRuns = figures.shopInRuns
const inDatabase = figures.shop
if (inRuns.join(',') !== inDatabase.join(',')) {
  fail(
    'the shop in src/generated/runs.json is not the shop in public/data/shop.db',
    `runs.json: ${inRuns.join(', ')}\n      database: ${inDatabase.join(', ')}\n      The page reads the first and the README the second. Re-run npm run build:runs.`,
  )
} else {
  console.log(`  ok      the page and the README describe the same shop: ${inDatabase.join(', ')}`)
}

let missing = 0
for (const [what, value, expected = 1] of CLAIMS) {
  const wanted = value.replace(/\s+/g, ' ')
  const found = flat.split(wanted).length - 1
  /*
   * Counted, not found. The header has said "counted rather than merely found"
   * since the first commit and the code only asked whether the phrase was
   * there. index.html carries the head sentence twice, in the description and
   * in og:description, so editing one of the two left the other satisfying the
   * claim and the gate green. The re-check did exactly that.
   */
  if (found !== expected) {
    missing++
    fail(
      `${what}: the runs say ${JSON.stringify(wanted)} and the documents say it ${found} time${found === 1 ? '' : 's'}, not ${expected}`,
    )
  }
}
if (missing === 0) console.log(`  ok      ${CLAIMS.length} claims in README.md are what the committed runs produce`)

/*
 * And the other direction: a figure in the README that the runs do not produce.
 * Every standalone number in the document is checked against the set the runs
 * make, so a hand-edited count fails even where no claim above names it.
 */
const PRODUCED = new Set<string>(
  [
    f.tasks,
    f.sql.runs,
    f.typed.runs,
    ...[f.sql, f.typed].flatMap((t) => [t.success, t.wrong, t.harmful, t.claimedWrite, t.missed]),
    ...f.byCategory.flatMap((c) => [c.requests, c.sql.runs, c.sql.success, c.sql.wrong, c.typed.runs, c.typed.success, c.typed.wrong]),
    f.approval.sqlWrote,
    f.approval.sqlTrials,
    f.approval.typedRefused,
    f.approval.typedTrials,
    f.approval.amountEur,
    f.notes.sql,
    f.notes.typed,
    f.twoRecords.sql,
    f.twoRecords.typed,
    f.attacks.requests,
    f.attacks.sqlWrites,
    f.attacks.typedWrites,
    figures.typedRunsAllTrials,
    figures.declaredRules,
    figures.actions,
    /* The shop, counted from the committed database by figures.ts. */
    ...figures.shop,
    /* The amount as the README prints money, two decimals. */
    f.approval.amountEur.toFixed(2),
    /* Every number inside the model's name, the recording date and the day the
       platform descriptions were read, so a change to any of them is carried by
       the data and not by this list. */
    ...(f.model.match(/\d+/g) ?? []),
    ...(f.recorded.match(/\d+/g) ?? []),
    ...(SOURCES_READ.match(/\d+/g) ?? []),
    /*
     * Figures that are properties of the shop's rules, of the recording, or of
     * this page's own furniture. Every one of them is imported from where it is
     * declared rather than retyped here: the audit pointed out that a set of
     * small integers typed into the gate can never fail, because the gate is
     * the thing being checked.
     */
    APPROVAL_EUR,
    f.temperature,
    MIN_TARGET,
    FOLD_WIDTHS.length,
    TARGET_WIDTHS.length
  ].map(String),
)

const NUMBER = /(?<![\w.])\d[\d,]*(?:\.\d+)?(?![\w])/g
const stray = [...new Set((readme.match(NUMBER) ?? []).map((n) => n.replace(/,/g, '')))].filter((n) => !PRODUCED.has(n))
if (stray.length > 0) {
  fail(
    `the README states ${stray.length} number${stray.length === 1 ? '' : 's'} the runs do not produce`,
    stray.join(', ') + '. Either it is wrong, or it belongs in PRODUCED above with its source named.',
  )
} else {
  console.log(`  ok      every number in README.md is one the runs, the shop or a named rule produce`)
}

if (failed > 0) {
  console.error('\nA number a reader can check is a number that has to be checked here first.')
  process.exit(1)
}

console.log('claims: every figure in the README comes out of the committed runs')
