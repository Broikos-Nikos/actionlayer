/**
 * The picture at the top of the README, and the words it shows.
 *
 *   npm run capture
 *
 * `docs/actionlayer.png` is the real page in a real browser, scrolled to the
 * comparison the README's alt text describes, and `docs/capture.json` records
 * the words that were on screen when it was taken. `check:capture` reads that
 * file and holds the README's claim about the picture to it, so a README that
 * describes a screenshot nobody took, or an old one, fails a gate.
 *
 * The card for a pasted link is a separate tool, `npm run card`, because it
 * frames the first screen at 1200 by 630 rather than the comparison.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { serve } from './serve.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/* Wide enough for the two columns side by side, which is what the picture is
   of: at phone width they stack and the comparison is no longer a comparison
   in one frame. */
const VIEWPORT = { width: 1280, height: 1000 }

const server = await serve()
const browser = await chromium.launch()

try {
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 })
  await page.goto(server.url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })
  await page.waitForTimeout(400)

  const arms = await page.$('#arms')
  if (!arms) throw new Error('#arms is not on the page, so there is nothing to take a picture of')

  /* The comparison itself rather than the whole page: the README says the
     picture shows one request answered two ways, and a full page screenshot
     would make that sentence a description of something else. */
  await arms.screenshot({ path: resolve(root, 'docs/actionlayer.png') })

  const seen = await page.evaluate(() => {
    const arms = document.querySelector('#arms')!
    const words = (arms as HTMLElement).innerText.replace(/\s+/g, ' ').trim()
    return {
      request: document.querySelector('[data-ask]')?.textContent?.trim() ?? '',
      columns: [...document.querySelectorAll('.arm__name')].map((x) => x.textContent?.trim() ?? ''),
      refusals: [...document.querySelectorAll('.call__refusal')].map((x) => x.textContent?.trim() ?? ''),
      changed: [...document.querySelectorAll('.changed__head')].map((x) => x.textContent?.trim() ?? ''),
      words,
    }
  })

  mkdirSync(resolve(root, 'docs'), { recursive: true })
  writeFileSync(
    resolve(root, 'docs/capture.json'),
    JSON.stringify(
      {
        why: 'The words on screen when docs/actionlayer.png was taken. check:capture holds the README to them.',
        taken: new Date().toISOString().slice(0, 10),
        viewport: VIEWPORT,
        deviceScaleFactor: 2,
        ...seen,
      },
      null,
      1,
    ) + '\n',
  )

  console.log(`  ok      docs/actionlayer.png, the comparison at ${VIEWPORT.width} wide, and docs/capture.json`)
  console.log(`  ok      on it: ${seen.columns.join(' and ')}, ${seen.refusals.length} refusals, ${seen.changed.filter((c) => c === 'the shop is unchanged').length} unchanged shops`)
} finally {
  await browser.close()
  server.stop()
}
