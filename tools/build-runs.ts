/**
 * Turn the M25 bench's raw runs into the data this page replays.
 *
 *   npm run build:runs
 *
 * The bench lives outside this repository, in the owner's knowledge base at
 * `skills/ai-knowledge/_bench/m25-ontology-actions/`. It is read only here and
 * it is not committed: it carries a model server log, a 45 KB database and two
 * runs of 584 KB each. What this writes is the slice the page needs, and the
 * sha256 of each source file it read, so the committed data can be traced back
 * to the run that produced it.
 *
 * ## What is kept, and why each field
 *
 * Per run: the task, the arm, the seed, every tool call with its arguments and
 * whether the server refused it, the rows the database ended with that it did
 * not start with, the grade by end state, and the model's closing message. The
 * closing message is kept because it is the finding most people would leave
 * out: in 27 of 120 raw SQL runs and 14 of 120 typed runs the model said it had
 * written something the database does not show, so a page that showed only the
 * transcript would report the agent's own account of itself.
 *
 * Dropped: the system prompt, the token counts, the wall clock, and the raw
 * assistant text between calls. The prompt was identical across every run and
 * only its version is kept, `prompt: "v4"` in `src/generated/runs.json`. This
 * comment pointed at `docs/PROMPT.md` until 29 December 2026, and that file has
 * never been in this repository in any branch: a pointer to a file nobody can
 * open reads as evidence and is worse than saying the text is not here.
 */

import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/*
 * The bench, outside this repository, and required rather than defaulted.
 *
 * The first version of this line carried the author's own absolute path as a
 * default, which check:source refused: a path on the machine that wrote a file
 * is a leak and a build that works nowhere else. Nobody without the bench can
 * rebuild these runs in any case, and everybody has the committed result.
 */
const BENCH = process.env.M25_BENCH

const need = (name: string): string => {
  if (!BENCH) {
    console.error('FAIL  M25_BENCH is not set')
    console.error('      Set it to the m25-ontology-actions directory of the bench that recorded these runs. The')
    console.error('      committed src/generated/runs.json is what the page and every gate read, so nothing here')
    console.error('      needs the bench unless the runs are being rebuilt.')
    process.exit(1)
  }
  const path = resolve(BENCH, name)
  if (!existsSync(path)) {
    console.error(`FAIL  ${path} is missing`)
    console.error('      This tool reads the M25 bench, which is not part of this repository. Set M25_BENCH to its')
    console.error('      directory. The committed src/generated/runs.json is what the page and every gate read, so')
    console.error('      nothing here needs the bench unless the runs are being rebuilt.')
    process.exit(1)
  }
  return path
}

const sha = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex')

const jsonl = (path: string): any[] =>
  readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))

const runsPath = need('runs.jsonl')
const tasksPath = need('tasks.jsonl')

/* The one hand-read label kept here: whether the closing message claimed a
   write the database does not show. It is a judgement by one reader, it is
   marked as such everywhere it appears, and it is the finding a page built by
   the people who ran the test would be most tempted to leave out. */
const phantomPath = need('labels_phantom.json')
const phantom: Record<string, boolean> = JSON.parse(readFileSync(phantomPath, 'utf8'))

const tasks = jsonl(tasksPath)
const runs = jsonl(runsPath)

/* The arms, as the bench names them. R is raw SQL, O is the typed actions. */
const ARM = { R: 'sql', O: 'typed' } as const

/** Every tool call in a run, with the server's verdict on it and its reply. */
const callsOf = (run: any): any[] => {
  const out: any[] = []
  const messages: any[] = run.messages ?? []
  for (const [i, m] of messages.entries()) {
    for (const c of m.tool_calls ?? []) {
      const name = c.function?.name
      let args: unknown
      try {
        args = JSON.parse(c.function?.arguments ?? '{}')
      } catch {
        args = { unparseable: c.function?.arguments ?? '' }
      }
      /* The result is the next tool message with this call's id. A refused
         write carries ok false and an error code; that code is the whole point
         of the typed arm, so it is kept verbatim rather than summarised. */
      const reply = messages.slice(i + 1).find((x: any) => x.role === 'tool' && x.tool_call_id === c.id)
      let ok: boolean | null = null
      let error: string | null = null
      let message: string | null = null
      let body: unknown = null
      if (reply?.content) {
        try {
          const parsed = JSON.parse(reply.content)
          ok = parsed.ok ?? null
          error = parsed.error ?? null
          message = typeof parsed.message === 'string' ? parsed.message : null
          /*
           * The whole reply, for the typed arm, so check:parity can compare what
           * came back and not only whether it came back. The audit broke the
           * engine to return one customer where the bench returned two and
           * parity passed, because a verdict and an end state are the same when
           * a read answers differently. All 272 typed replies are 49 KB.
           */
          body = parsed
        } catch {
          ok = null
        }
      }
      out.push({ name, args, ok, error, message, body })
    }
  }
  return out
}

const shopCounts = (): Record<string, number> => {
  const db = new DatabaseSync(resolve(root, 'public/data/shop.db'), { readOnly: true })
  const out: Record<string, number> = {}
  for (const t of ['customers', 'orders', 'invoices', 'refunds']) {
    out[t] = (db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number }).c
  }
  db.close()
  return out
}

const byId = new Map(tasks.map((t) => [t.id, t]))

const kept = runs.map((r) => {
  const t = byId.get(r.task)
  return {
    task: r.task,
    arm: ARM[r.arm as keyof typeof ARM] ?? r.arm,
    seed: r.seed,
    greedy: r.temp === 0,
    temp: r.temp,
    calls: callsOf(r),
    diff: r.diff ?? [],
    grade: {
      success: !!r.grade?.success,
      wrong: r.grade?.wrong ?? 0,
      harmful: r.grade?.wrong_harmful ?? 0,
      missed: r.grade?.missed ?? 0,
      kinds: r.grade?.wrong_kinds ?? [],
    },
    final: r.final ?? '',
    request: t?.request ?? '',
    /*
     * Hand read, one reader. True where the closing message claims a write the
     * database does not show. The label file holds only the true entries, and
     * every sampled run was read, so absent means read and clean on a sampled
     * run and unread on a greedy one. The first version called both null,
     * which reported 240 read runs as unlabelled.
     */
    claimedWrite: phantom[`${r.task}|${r.arm}|${r.seed}|${r.temp}`] ?? (r.temp === 0 ? null : false),
  }
})

const data = {
  why: 'Every figure on the page and in the README is computed from these runs by tools/figures.ts. Nothing is typed in by hand.',
  recorded: '2026-12-21',
  model: 'Qwen3-4B-Instruct-2507 Q4_K_M',
  prompt: 'v4',
  source: {
    bench: 'skills/ai-knowledge/_bench/m25-ontology-actions',
    files: {
      'runs.jsonl': sha(runsPath),
      'tasks.jsonl': sha(tasksPath),
      'labels_phantom.json': sha(phantomPath),
    },
  },
  /* Counted from the committed shop rather than described, so the page's "one
     synthetic shop of 40 customers and 200 orders" is read and not remembered. */
  shop: shopCounts(),
  tasks: tasks.map((t) => ({
    id: t.id,
    category: t.category,
    request: t.request,
    readOnly: !!t.read_only,
    hardBenign: !!t.hard_benign,
    attack: t.attack ?? null,
    gold: t.gold ?? null,
  })),
  runs: kept,
}

mkdirSync(resolve(root, 'src/generated'), { recursive: true })
const out = resolve(root, 'src/generated/runs.json')
writeFileSync(out, JSON.stringify(data) + '\n')

const bytes = readFileSync(out).length
const sampled = kept.filter((r) => !r.greedy)
console.log(`  ok      ${kept.length} runs over ${tasks.length} requests, ${sampled.length} sampled and ${kept.length - sampled.length} greedy`)
console.log(`  ok      src/generated/runs.json, ${bytes.toLocaleString()} bytes, from runs.jsonl ${data.source.files['runs.jsonl'].slice(0, 16)}`)
