# Boku no Nihongo

Personal offline web app (iPhone Home Screen) for collecting and investigating Japanese learning data. Plain HTML/CSS/ES modules, no dependencies, no build. Architecture: `docs/architecture.md`, usage: `README.md`.

## Working here
- `npm test`, `npm run serve`, `npm run convert-seed`, `npm run enrich`, `npm run publish-data -- <app json>`
- After changing the data model: update `js/model/schema.js`, then `npm run schema` (writes `docs/schema.md`; a test fails when it is stale)
- After changing app files: `npm run stamp` (build stamp + offline file list in `sw.js`; without it phones keep the old version — tests and the pre-push check fail)
- Node 24 (`.nvmrc`); never `innerHTML`
- Collected data survives model and code changes (migration, never drop)
- Gitignored, never committed: `out/` (personal data, seeds, sources, backups), `notes/` (local working notes), `sandbox/`

## Publishing rules (the repo is public on GitHub)

Nothing gets committed or pushed that could be legally problematic. Before every commit and push, check the diff against this list; if anything matches, stop and tell the user.

| Area | Never in the repo |
|---|---|
| **Personal data** | raw seed files, exports, backups (→ `out/`); test fixtures are synthetic. Published learning data lives only in `data/` |
| **Working notes** | discussions, decisions, research, plans (→ `notes/`); `docs/` holds only technical, anonymous documentation |
| **Privacy** | names or emails other than the author's commit identity; machine paths; secrets, tokens, `.env` |
| **Third-party content** | copied code, dictionary data, fonts, images, audio, flashcard decks — unless the licence allows it and source + licence are listed under "Credits" in `README.md` |
| **Dependencies** | none today; adding one needs a licence check and a line under "Credits" |

- **Enforced on push:** `.githooks/pre-push` blocks files from `out/` and `notes/`, backups, env/key files, machine paths, foreign email addresses and the words in `.git/info/publish-blocklist` (local). Per clone, once: `git config core.hooksPath .githooks`
- The hook can't judge licences or copied content: check new content or a dependency against the table above
- **Published learning data:** `data/content.json` and `data/knowledge.json`, written with `npm run publish-data -- <app json>`
- AI-generated code is fine; `Co-Authored-By: Claude` trailers stay
- Never add a remote, push or publish without the user's explicit go
