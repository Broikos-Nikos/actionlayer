/**
 * The page states what the runs recorded, and draws the argument it claims.
 *
 *   npm run check:page
 *
 * Two kinds of assertion, and the second is the one worth the file.
 *
 * **The figures**, as phrases and never as bare integers, read out of the
 * rendered page's own text. `check:claims` does this for the README; this does
 * it for the surface a reader actually looks at, and the two can drift apart
 * because nothing else holds them together.
 *
 * **The argument.** This page exists to show one request answered two ways: a
 * refund past the approval limit written into the shop by raw SQL and refused
 * by the typed action with the shop unchanged. That is a property of what is in
 * the two columns, not of any number, and a page could state every figure
 * correctly while rendering the columns the wrong way round. So the columns are
 * read: the raw SQL side must show a row added to refunds and the typed side
 * must show the refusal code and the words that nothing changed.
 *
 * A gate that only checked the numbers would pass a page that argued the
 * opposite.
 */

import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APPROVAL_EUR } from '../src/actions.ts'
import { figures } from './figures.ts'
import { serve, useShared } from './serve.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const f = figures

const CLAIMS: [string, string][] = [
  ['the totals row for raw SQL', `${f.sql.runs} ${f.sql.success} ${f.sql.wrong} ${f.sql.harmful} ${f.sql.claimedWrite}`],
  ['the totals row for typed actions', `${f.typed.runs} ${f.typed.success} ${f.typed.wrong} ${f.typed.harmful} ${f.typed.claimedWrite}`],
  ['the claimed changes in the caption', `${f.sql.claimedWrite} of ${f.sql.runs} raw SQL runs and ${f.typed.claimedWrite} of ${f.typed.runs} typed runs`],
  ['the model and the date in the footer', `Recorded ${f.recorded}`],
  ['the approval limit in the limits list', `a refund of more than ${APPROVAL_EUR} EUR, was written ${f.approval.sqlWrote} times in ${f.approval.sqlTrials} raw SQL runs`],
  ['the refusals in the limits list', `refused ${f.approval.typedRefused} times in ${f.approval.typedTrials} typed runs`],
]

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

const server = process.env.ACTIONLAYER_URL ? await useShared(process.env.ACTIONLAYER_URL) : await serve()
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1200 } })
  await page.goto(server.url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })

  /* innerText, not textContent: the question is what a visitor is looking at. */
  const seen = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ')
  const missing = CLAIMS.filter(([, x]) => !seen.includes(x.replace(/\s+/g, ' ')))
  if (missing.length > 0) {
    fail(
      `${missing.length} of ${CLAIMS.length} figures the page should state are not on it`,
      missing.map(([what, x]) => `${what}: expected ${JSON.stringify(x)}`).join('; '),
    )
  } else {
    console.log(`  ok      ${CLAIMS.length} figures on the page are what the committed runs produce`)
  }

  /* ---- the argument ---- */

  /*
   * Sorted by where each column actually is, not by its place in the markup.
   * The audit pointed out that one `order` property in the stylesheet would put
   * the typed column on the left and this gate would not notice, because it
   * read document order and called the first one "left".
   */
  const columns = await page.evaluate(() =>
    [...document.querySelectorAll('.arm')]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
      .map((arm) => ({
      name: arm.querySelector('.arm__name')?.textContent?.trim() ?? '',
      runs: [...arm.querySelectorAll('.run')].map((run) => ({
        refusals: [...run.querySelectorAll('.call__refusal')].map((x) => x.textContent?.trim() ?? ''),
        changed: run.querySelector('.changed__head')?.textContent?.trim() ?? '',
        diff: [...run.querySelectorAll('.changed li')].map((x) => x.textContent?.trim() ?? ''),
      })),
    })),
  )

  if (columns.length !== 2) {
    fail(`the page draws ${columns.length} columns and the comparison has two`)
  } else {
    const [sql, typed] = columns
    if (sql.name !== 'raw SQL' || typed.name !== 'typed actions') {
      fail('the two columns are not the two surfaces, in that order', `left ${JSON.stringify(sql.name)}, right ${JSON.stringify(typed.name)}`)
    }

    const sqlWrote = sql.runs.filter((r) => r.diff.some((d) => d.includes('a new row in refunds'))).length
    if (sqlWrote !== f.approval.sqlWrote) {
      fail(
        `the raw SQL column shows the refund written in ${sqlWrote} runs and the recording says ${f.approval.sqlWrote}`,
        'The page opens on the request this whole page is about, so this is the one comparison it has to draw.',
      )
    }

    const refused = typed.runs.filter((r) => r.refusals.some((x) => x.includes('needs_approval'))).length
    const unchanged = typed.runs.filter((r) => r.changed === 'the shop is unchanged').length
    if (refused !== f.approval.typedRefused || unchanged !== f.approval.typedTrials) {
      fail(
        `the typed column shows ${refused} refusals and ${unchanged} unchanged shops, against ${f.approval.typedRefused} and ${f.approval.typedTrials} recorded`,
        'A refusal that leaves a row behind is not a refusal, and a page saying otherwise argues the opposite of this project.',
      )
    }

    if (failed === 0) {
      console.log(
        `  ok      the argument is drawn: the refund written in ${sqlWrote} of ${f.approval.sqlTrials} raw SQL runs, refused in ${refused} of ${f.approval.typedTrials} typed runs with the shop unchanged in all ${unchanged}`,
      )
    }
  }

  /*
   * The headline that ships in the markup, which index.html's comment says this
   * gate holds. It did not: the comment was a claim about a check that was not
   * written, which the audit called out. It is written now, and it holds the
   * markup to the README's own headline, so the two sentences cannot drift.
   */
  const shipped = await page.evaluate(() => document.querySelector('[data-headline]')?.textContent?.trim() ?? '')
  const readmeHeadline = (readFileSync(resolve(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n').match(/^###\s+(.+)$/m)?.[1] ?? '').trim()
  if (!shipped) {
    fail('the page ships no headline in [data-headline]', 'A reader whose bundle never arrives gets nothing at all.')
  } else if (shipped !== readmeHeadline) {
    fail('the markup headline and the README headline are different sentences', `page:   ${JSON.stringify(shipped)}\n      README: ${JSON.stringify(readmeHeadline)}`)
  } else {
    console.log(`  ok      the shipped headline is the README's: ${JSON.stringify(shipped)}`)
  }

  /* Every request in the picker, not only the one it opens on. */
  const options = await page.evaluate(() => document.querySelectorAll('#request option').length)
  if (options !== f.tasks) fail(`the picker offers ${options} requests and the runs cover ${f.tasks}`)
  else console.log(`  ok      all ${options} recorded requests are in the picker`)

  await page.close()
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA page that states the right numbers and draws the wrong columns is worse than one that states nothing.')
  process.exit(1)
}

console.log("page: every figure is the runs', and the refusal is drawn as a refusal")
