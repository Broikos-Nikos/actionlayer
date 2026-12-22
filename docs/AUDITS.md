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
| `check:parity` | the server deciding anything differently from the program the figures describe |
| `check:declared` | a rule in the declaration the running server does not enforce, or an action it serves that is not declared |
| `check:claims` | a figure in the README the runs do not produce, in either direction |
| `check:page` | a figure on the page the runs do not produce, or the two columns drawn the wrong way round |
| `check:capture` | a README picture of a page that has moved on, or alt text describing something else |
| `check:fold` | the comparison starting below the first screen |
| `check:targets` | a control under 24 by 24 at any of three widths |
| `check:source` | an invisible character, a local path, or a dash used as punctuation |
| `check:licence` | a licence claimed in prose with no file behind it |
