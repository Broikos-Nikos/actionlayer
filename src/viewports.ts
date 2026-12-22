/**
 * The widths the browser gates measure at, and the target size they hold to.
 *
 * A module with no side effects, because three files need these numbers and
 * two of them are gates that launch a browser on import. `check:claims` first
 * imported the widths straight from `check-fold.ts` and `check-targets.ts`, and
 * ran both of them as a side effect of asking how many widths there are.
 *
 * The numbers live here rather than in the gate that uses them so that
 * `check:claims` can state how many widths the project measures at without
 * retyping it. The audit's point was that a constant typed into the gate that
 * checks it can never fail.
 */

/** The desktop window the audits use, and a phone that is still common. */
export const FOLD_SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const

/** The same two, plus the narrowest phone still worth holding a layout at. */
export const TARGET_SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
] as const

/**
 * WCAG 2.5.8 AA. A sibling project in this workspace holds its own list to 44,
 * the AAA figure, because those rows were built for the finding and could be
 * any size. These are the page's own controls and 24 is the rule they meet.
 */
export const MIN_TARGET = 24

/** Of the comparison, on the first screen. The reasoning is in check-fold.ts. */
export const MIN_VISIBLE = 120
