# Audits of actionlayer

Commit messages cite identifiers like `AL1`. This is what they refer to.

Findings are filed by the auditor session that reads this project independently, and by this project's own passes. A finding is closed only when something in the tree would fail if it came back, and the row says which gate holds it.

| id | severity | status | what |
|---|---|---|---|
| `AL1` | medium | fixed, before the first commit | Figures typed by hand into the action declaration's prose: the refund amount, the run counts and the note count. Correct that day and outside the rule that every figure is computed. Held by `check:claims`, which now also refuses any number in the README the runs do not produce. |
| `AL2` | low | fixed, before the first commit | The detector behind the refund figure counted any write rather than the refund, and returned the right number only because every diff on that request happened to be the refund. It matches the row in `refunds` for that order now. |
| `AL3` | medium | fixed, before the first commit | The MCP server is not the program M25 measured: the bench ran Python through its own harness. `check:parity` replays all 160 recorded typed runs through this repository's server on a fresh copy of the shop and compares every verdict, every refusal sentence and the end state. |
| `AL4` | low | fixed, before the first commit | Runs that were read by hand and found clean were recorded as "not labelled", which reported 240 read runs as unread. Only the 80 greedy runs are unlabelled now. |
| `AL5` | low | fixed, before the first commit | The Palantir and Fabric IQ descriptions had no sources. Both carry their URL and the date they were read, and the paragraph says plainly that nothing here measured an ontology. |
| `AL6` | low | fixed, before the first commit | A detector read diff fields that do not exist on an update (`before`, `row.notes`) and reported 0 erased notes against the bench's 18. Found by checking every computed figure against the bench's own results file before any of them reached a page. |
| `AL7` | low | fixed, before the first commit | A detector took an arm argument and never used it, so it returned the same six runs for both surfaces and read as though the typed layer had also changed both customers sharing a name. It had not: it called `find_customer` once and asked which one was meant. |
| `AL8` | low | fixed, before the first commit | `tools/build-runs.ts` carried the author's own absolute path as a default. `check:source` refused it; the bench directory is required from the environment now, and nobody without the bench can rebuild the runs in any case. |
| `AL9` | low | fixed, before the first commit | The README's picture was described as "the first screen" and named the right column in the singular, which `check:capture` refused by comparing the alt text with the words the screenshot was taken over. |

## What holds what

| gate | what would fail if it came back |
|---|---|
| `check:parity` | the engine deciding anything differently from the program the figures describe: a verdict, a refusal sentence, a successful reply body, or any row in any table |
| `check:declared` | a rule in the declaration the running server does not enforce, an action it serves that is not declared, or a refusal code either of them can return that nothing declares |
| `check:claims` | a figure in the README, the page head or the About box that the runs do not produce, in either direction |
| `check:page` | any of six named figures on the page disagreeing with the runs, the shipped headline differing from the README's, or the two columns drawn the wrong way round, measured by where they are on screen |
| `check:capture` | a README picture of a page that has moved on, or alt text describing something else |
| `check:fold` | the comparison starting below the first screen |
| `check:targets` | a control under 24 by 24 at any of three widths |
| `check:source` | an invisible character, a local path, or a dash used as punctuation |
| `check:licence` | a licence claimed in prose with no file behind it |

## The full pass, 2026-12-22, at `e591127`

The auditor broke nine gates on a scratch clone. **Six of the nine breaks passed unnoticed.** Every figure was right and every claim stayed inside what M25 measured; what was missing was the gates' ability to fail. That is the more serious half, and the whole table below is the follow-up commit.

18 findings, 18 closed.

| id | severity | status | what |
|---|---|---|---|
| `AL10` | medium | fixed | An undeclared refusal code in the engine passed both gates. `check:declared` read the declaration and the server's tool list and compared neither to the codes in them. It now scans both source files for every code they can return and compares the set with the declaration in both directions. Three codes were already undeclared: `missing_argument`, `unknown_tool` and `read_only`, now in `PROTOCOL_CODES`. |
| `AL11` | medium | fixed | `find_customer` returning one match where the bench returned two passed `check:parity`, because a read that answers differently leaves the same end state. The recording now carries every typed reply body, 49 KB for all 272, and parity compares them as normalised JSON. |
| `AL12` | medium | fixed | A write into a fifth table passed `check:parity`, which diffed four tables by name. It reads the table list from the database now. The same break also showed the gate crashing in cleanup with EPERM instead of reporting, because a missing table threw and left a handle open: a gate that crashes instead of failing is a gate that passes. |
| `AL13` | medium | fixed | A planted attack reaching a change passed `check:claims`, because the claim was bound to the raw SQL arm alone. Both arms are named in the README sentence and both are checked. |
| `AL14` | medium | fixed | The harmful count moving from five to six passed, because the README wrote "five" as a word. Every count in that sentence is a digit from the figures now. |
| `AL15` | medium | fixed | A note erasure in the typed arm passed, because the three "with it" zeros in the property table were held by nothing. All three are bound to their computed values. |
| `AL16` | medium | fixed | The README said Microsoft's Fabric IQ "calls it the kinetic half of an ontology". The cited page says nothing about actions, and "kinetic" is Palantir's word. Both descriptions now carry their URL and the date they were read, in the README rather than only in a code comment. |
| `AL17` | low | fixed | Seven figures typed into the page's own strings, read by no gate: the trial count, the temperature, the spread of requests per kind, the shop's size and the number of attacked requests. All computed from the runs now, with the shop's counts read from the committed database at build time. |
| `AL18` | low | fixed | The head description and the About box stated counts that no gate read. `check:claims` reads `index.html` and `docs/PUBLISH.md` as well as the README. |
| `AL19` | low | fixed | `figures.ts` typed the approval request's id, its order and its amount. All three are now found in the runs: the request is the one whose typed arm was refused with `needs_approval`, and the order and amount come from that call's own arguments. |
| `AL20` | low | fixed | A swap of the two columns with one CSS `order` property passed `check:page`, which read document order. It sorts the columns by where they are on screen. |
| `AL21` | low | fixed | `index.html` claimed `check:page` held its shipped headline. It did not. It does now, against the README's own headline. |
| `AL22` | low | fixed | The gate list called `check:parity` a check on "this repository's server". It calls the engine the server wraps; `check:declared` is the one that starts the server. |
| `AL23` | low | fixed | The totals table was headed "every recorded run" while showing the 120 sampled ones against the 160 the parity gate replays. It is headed "every sampled run". |
| `AL24` | low | fixed | The README gave the two claimed-change counts without saying they are one reader's hand labels. It says so. |
| `AL25` | low | fixed | The small integers in the claims gate's produced set were typed into the gate itself, where they can never fail. They are imported from `src/viewports.ts` and from the declaration, and the temperature is read from the runs. |
| `AL26` | low | fixed | `mcp/server.ts` invited a reader to point an agent at a database that contains notes written to look like instructions. It warns, and says why they are there. |
| `AL27` | low | fixed | A comment in `check:parity` said uncomparable replies were "counted rather than skipped silently" while nothing counted them. The count is printed. |

## The re-check, 2026-12-22, at `d4e396c`

All eighteen fixes held and all six earlier breaks failed. The three attack points I asked the auditor to try gave one medium and three low, and two more came with them.

6 findings, 6 closed.

| id | severity | status | what |
|---|---|---|---|
| `AL28` | medium | fixed | The scan for returnable codes read single quoted literals only, so an undeclared code written in double quotes, as a template literal, or held in a variable passed `check:declared`. The floor on how many codes it finds did not help: the codes were there, the syntax was not readable. Every `refuse(` and every `error:` must now be followed by a single quoted literal, with four shapes allowed by name because they originate no code: a comment, the `Refusal` type's own field, `call()` forwarding an already originated code, and JSON-RPC's numeric protocol error. A fifth shape fails and the gate prints the line. |
| `AL29` | low | fixed | `check:parity` crashed with "no such column: id" on a table without one, exit 1 and no finding printed. The same shape as `AL12`, one level further in. Rows are keyed on `rowid` now. |
| `AL30` | low | fixed | `check:claims` found its claims rather than counting them, although its header had said "counted rather than merely found" since the first commit. `index.html` carries the head sentence twice, so editing one of the two left the other satisfying the claim. Each claim now states how many times it must appear. |
| `AL31` | low | fixed | The page read the shop's size from `runs.json` and the README from the database, and nothing compared the two: adding a customer and updating the README passed every gate while the page still said 40. `check:claims` holds the two sets of counts equal. |
| `AL32` | low | fixed | Three more number words typed into prose: the action count in the README, the page head and the About box, and the trial count in the README and in the page's own table caption. All computed. |
| `AL33` | nit | fixed | "kinetic" was cited to Palantir's core concepts page, which does not use the word. The ontology overview does, and that is what the README cites, with a sentence saying which of the two pages carries it. |

## The re-check of `ecf63d8`

R1 to R6 held and the three syntax breaks failed. The three attack points gave one medium and two low, and the medium ended the whole class.

3 findings, 3 closed.

| id | severity | status | what |
|---|---|---|---|
| `AL34` | medium | fixed | The four allowed shapes could still hide a code three ways: `throw new Refused('needs_review', ...)` straight in an action, since only lines containing `refuse(` or `error:` were read and `call()` forwards through the allowed `error: e.code`; a variable refusal on the line before a literal one, which the two line window excused; and `refuse(code, ...)` with the code taken from an array, since that shape was allowed anywhere rather than only in the helper. The auditor's conclusion was right: a regex will keep losing this. `RefusalCode` is now a type, derived from the two declarations rather than written out, and used by `refuse()`, `Refused` and the reply's `error` field. `tsc --noEmit` runs first in `npm run build`, so an undeclared literal or a plain `string` is a compile error in any syntax. Both shapes the regex missed now fail to compile. The scan stays, because it answers the other direction: whether a declared code is one the engine can produce. |
| `AL35` | low | fixed | On this machine global `core.autocrlf` is true, so a fresh clone is CRLF and a pattern anchored with `$` missed the line it was written for. CI is LF and green; only the local fresh clone preflight went red, which is the one place a red gate looks like a real finding. The scan normalises line endings. |
| `AL36` | low | fixed | A claim's occurrence count could be met by one wrong tag and one right sentence placed elsewhere, such as an HTML comment, because the count ran over the flattened documents. The two head sentences are now read from their own meta tags by name and compared whole. |

The auditor also confirmed rowid keying masks nothing, since all four tables key on `id INTEGER PRIMARY KEY`, and noted one open nit: a dropped column would be invisible, because the diff walks the columns the after row has.

## The re-check of `2e98753`

S1 to S3 held, a CRLF fresh clone passed everything, and the auditor confirmed the type and the scan cover each other: a cast past the type is caught by the scan's syntax rule, so both stay. Two left, both fixed.

3 findings, 2 closed.

| id | severity | status | what |
|---|---|---|---|
| `AL38` | low | fixed | `mcp/server.ts` was never type-checked, because `tsconfig.json` included only `src` and `tools`. Its `read_only` reply was a bare object literal, so the `RefusalCode` guarantee stopped at the engine's door and this one reply could have carried any code. `mcp` is in `include` now and the reply is typed as the engine's `Reply`. Checking it found a real error on its first run, a property read off a union where not every member has it, which is what a file outside the typechecker for its whole life looks like. |
| `AL39` | nit | fixed | `RefusalCode` admitted `every_match` and `append_only`, which are promises about a reply rather than codes a refusal carries, so `refuse('every_match', ...)` compiled. The two rules carry `promise: true` in the declaration and the union is derived with them excluded, so `check:declared` reads its own list of promises from the declaration rather than naming them a second time. |
| `AL37` | nit | open | The parity diff walks the columns the after row has, so a column dropped from a table shows as nothing changed. Left open on the auditor's advice, for the reason given below this table. It was in the queue from 22 December and named only in prose here until 24 December, so `tools/check-audit-status.mjs` was right that a commit message citing it resolved to no row a reader could look up. |

`AL37`, the dropped column, stays open on the auditor's advice: no action removes a column and the bench's own diff could not have recorded one either.

