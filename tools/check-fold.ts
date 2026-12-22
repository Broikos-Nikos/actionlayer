/**
 * The comparison begins on the first screen.
 *
 *   npm run check:fold
 *
 * The whole argument of this page is the difference between two columns. A
 * reader who arrives and sees only a headline has been handed a result and
 * asked to take the comparison on trust.
 *
 * This gate is here from the first commit rather than after an audit, because
 * three sibling projects in this workspace shipped the same page shape and had
 * to be fixed later: `promptcost` put its heatmap 1,129 pixels down a 800 pixel
 * screen, `retrievalbench` its document at 1,108, and both needed a pass of
 * their own to bring it back. The masthead here is short on purpose.
 *
 * ## What it asks, and why it is a quantity rather than a yes
 *
 * At both widths the comparison's top is above the fold **and at least 120
 * pixels of it are on the first screen**. A gate that asked only for the top to
 * be above the fold passes on one pixel, which is the same defect with a better
 * number. 120 is the column heading plus the first call of the first run,
 * measured: enough to see that there are two columns and that they differ.
 *
 * It does not ask for the whole thing: the comparison is 1,166 pixels tall on a
 * laptop and 2,290 on a phone, because it holds six transcripts, and no fold
 * holds that. The assertion has to be about what this page's picture is.
 */

import { chromium } from 'playwright'
import { serve, useShared } from './serve.ts'

/* The desktop window the audits use and a phone that is still common. */
const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]

/* Of the comparison, on the first screen. See the header. */
const WANT_VISIBLE = 120

/*
 * The two columns themselves, not the section that contains them. The section
 * is a heading, a request picker and the request before the columns start.
 * promptcost's first version of this gate measured the section and passed while
 * its picture was 86 pixels below the fold.
 */
const PICTURE = '#arms'

const server = process.env.ACTIONLAYER_URL ? await useShared(process.env.ACTIONLAYER_URL) : await serve()
const browser = await chromium.launch()

let failed = 0
const fail = (what: string, detail?: string) => {
  failed++
  console.error(`FAIL  ${what}`)
  if (detail) console.error(`      ${detail}`)
}

try {
  for (const viewport of SIZES) {
    const page = await browser.newPage({ viewport })
    await page.goto(server.url, { waitUntil: 'networkidle' })

    /* The columns are filled from the committed runs after the first paint, and
       a measurement taken before that is a measurement of an empty box. */
    await page.waitForFunction(() => document.querySelectorAll('.run').length > 0, null, { timeout: 60_000 })
    await page.waitForTimeout(300)

    const seen = await page.evaluate((selector) => {
      const picture = document.querySelector(selector)
      if (!picture) return null
      const r = picture.getBoundingClientRect()
      return { fold: window.innerHeight, top: Math.round(r.top + window.scrollY), height: Math.round(r.height) }
    }, PICTURE)

    if (!seen) {
      fail(`at ${viewport.width}x${viewport.height} there is no ${PICTURE} on the page`, 'This gate is reading the wrong element, which is how a sibling project\u2019s first version passed.')
      await page.close()
      continue
    }

    const visible = Math.max(0, seen.fold - seen.top)
    if (visible < WANT_VISIBLE) {
      fail(
        `at ${viewport.width}x${viewport.height} the comparison starts at ${seen.top} against a fold of ${seen.fold}`,
        `${visible} pixels of it are on the first screen and the rule is ${WANT_VISIBLE}. The page is one request answered two ways, and a reader who cannot see both answers has been given the conclusion instead.`,
      )
    } else {
      console.log(
        `  ok      ${viewport.width}x${viewport.height}  the comparison starts at ${seen.top} of ${seen.fold}, ${visible} of its ${seen.height} pixels on the first screen`,
      )
    }
    await page.close()
  }
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA comparison nobody scrolls to is a comparison the argument is missing.')
  process.exit(1)
}

console.log(`fold: the comparison begins on the first screen at ${SIZES.length} widths, with at least ${WANT_VISIBLE} pixels of it showing`)
