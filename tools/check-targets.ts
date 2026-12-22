/**
 * Everything a reader can press is big enough to press.
 *
 *   npm run check:targets
 *
 * This page has one control, the request picker, and one link. Both are targets
 * a thumb has to hit, and both are the kind that come out under 24 pixels
 * without anyone deciding they should: a select is as tall as the user agent
 * draws it, and an inline link is as tall as its own line box.
 *
 * Two sibling projects in this workspace were audited for exactly that, one for
 * a 16 pixel slider and one for a 21 pixel link, so this gate is here from the
 * first commit rather than after the finding.
 *
 * WCAG 2.5.8 AA asks for 24 by 24, with an exception where an equivalent
 * control exists elsewhere on the page. Nothing here needs that exception.
 *
 * ## What it asserts
 *
 * Every visible interactive element is at least 24 by 24, at three widths. The
 * widths matter because a target shrinks with its container and with its text,
 * and a gate run at one width would have been wrong about the others.
 *
 * What counts as interactive is listed rather than inferred, and a scroll
 * container with `tabindex` is excluded by name: it is a region a keyboard
 * enters, not a thing a thumb presses.
 */

import { chromium } from 'playwright'
import { serve, useShared } from './serve.ts'

const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]

/* WCAG 2.5.8 AA. agentscope holds its own list to 44, the AAA figure, because
   those rows were built for this finding and could be any size. These are the
   page's own controls and 24 is the rule they have to meet. */
const MIN = 24

const CONTROLS = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="radio"], [role="button"]'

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

    /* The heatmap draws after the first paint, and the controls are laid out
       beside it, so a measurement taken before it has drawn is a measurement
       of a page that is still moving. */
    await page.waitForFunction((selector) => (document.querySelector(selector)?.children.length ?? 0) > 0, '#arms', {
      timeout: 60_000,
    })

    const seen = await page.evaluate(
      ([selector, min]: [string, number]) =>
        [...document.querySelectorAll(selector)]
          .map((e) => {
            const r = e.getBoundingClientRect()
            return {
              what: e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.className ? '.' + String(e.className).split(' ')[0] : ''),
              text: (e.textContent || '').trim().slice(0, 40),
              w: Math.round(r.width * 10) / 10,
              h: Math.round(r.height * 10) / 10,
            }
          })
          .filter((x) => x.w > 0 && x.h > 0)
          .map((x) => ({ ...x, small: x.w < min || x.h < min })),
      [CONTROLS, MIN] as [string, number],
    )

    if (seen.length === 0) {
      fail(
        `at ${viewport.width}x${viewport.height} this gate found no controls at all`,
        'It is reading the wrong page or the wrong selector, which is worse than the finding it holds.',
      )
      await page.close()
      continue
    }

    const small = seen.filter((x) => x.small)
    if (small.length > 0) {
      fail(
        `at ${viewport.width}x${viewport.height}, ${small.length} of ${seen.length} controls are under ${MIN} by ${MIN}`,
        small.map((x) => `${x.what} ${x.w}x${x.h} ${JSON.stringify(x.text)}`).join('; '),
      )
    } else {
      const smallest = seen.reduce((a, b) => (Math.min(b.w, b.h) < Math.min(a.w, a.h) ? b : a))
      console.log(
        `  ok      ${viewport.width}x${viewport.height}  ${seen.length} controls, the smallest ${smallest.what} at ${smallest.w} by ${smallest.h}`,
      )
    }
    await page.close()
  }
} finally {
  await browser.close()
  server.stop()
}

if (failed > 0) {
  console.error('\nA control a thumb cannot hit is a control the page does not have on a phone.')
  process.exit(1)
}

console.log(`targets: every control is at least ${MIN} by ${MIN} at ${SIZES.length} widths`)
