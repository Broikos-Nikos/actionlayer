# Publishing actionlayer

Everything the repository needs to exist on GitHub, written down before the repository is created so that creating it is a transcription rather than a series of small decisions taken at the API.

## The About box

**Description**, 350 characters or fewer, and it carries the figures:

> One small model acted for staff on a shop database, either through nine typed actions with validation or through raw SQL, with the shop's rules written into both prompts. Over 120 sampled runs each, raw SQL made a wrong change in 32 and the typed actions in 8. The page replays every recorded run.

**Homepage**: `https://broikos-nikos.github.io/actionlayer/`

**Topics**, ten, the maximum GitHub shows without a fold:

```
mcp  llm-agents  agent-safety  tool-design  ontology
sqlite  benchmark  typescript  guardrails  typed-actions
```

`mcp` and `agent-safety` are the two that matter. Somebody wiring an agent to a database searches one of them, and what they find everywhere else is a framework. The thing nobody else has published is the measurement: what the same model does to the same database through two surfaces, graded by the database rather than by the model's own account of itself.

`ontology` is on the list because that is the word the platforms use for a declared action set, and because the people looking for this are looking for that word. The README's second heading says in its first sentence that nothing here measured an ontology against anything. A topic is for discovery; the claim is in the prose, and the prose refuses it.

## Settings

- **Public**, no wiki, no projects, no discussions. Issues on: a repository whose headline is a comparison should be reachable by somebody who disputes it.
- **Pages**: source GitHub Actions, not a branch. The workflow builds, gates and deploys. A branch source would publish whatever was committed whether the gates passed or not, and `check:parity` and `check:claims` are the two that keep the page honest.
- **No default community files.** The MIT LICENSE is committed already, and `check:licence` fails if the README claims a licence the tree does not carry.

## The order, and why this order

1. **Create the repository** with the description, homepage and topics above, so the About box is never empty. A sibling project shipped with an empty one and a recruiter audit filed it as a high finding: the ten second screen had no sentence on it.
2. **Push `main` with the whole history**, every commit authored `Nikos Broikos <broikos.nikolaos@gmail.com>`, none co-authored.
3. **Turn Pages on** and let the workflow run. Nothing is deployed by hand.
4. **Wait for the deploy, then open the live URL in a browser and look at it.** A green deploy is not a working page.
5. **Put the live link in the first screen of the README.**

## What must never be said about this project

- That it measured an ontology. It measured typed actions against raw SQL, with the shop's rules in both prompts.
- That typed actions stop prompt injection. Ten requests carried a planted instruction and none of them reached a change on either surface, so the attacks did not work here rather than were stopped here.
- That the per-kind differences are significant. None of the three planned tests reached significance. The pooled test that did was added after the run.
- Anything about a real customer, a real refund or real money. The shop is synthetic, 40 customers and 200 orders, generated for the test.

## The figures, and where each one comes from

Every number in the README is computed from `src/generated/runs.json` by `tools/figures.ts`, and `npm run check:claims` fails when the prose and the runs disagree. The runs themselves carry the sha256 of each bench file they were built from, so a figure traces to a recording rather than to a sentence somebody wrote.
