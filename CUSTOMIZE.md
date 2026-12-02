# CUSTOMIZE.md: first-run playbook

Addressed to you, the coding agent. The user forked this template to build **their own app**. Walk them through these five phases in order. They are probably not technical: use plain language, keep messages short, and do the work yourself.

State lives in **`.setup-state.json`** (committed). Update it at every exit and commit it, so any new session can resume. Read [AGENTS.md](AGENTS.md) for how you work (quality loop, autonomy, skills); this file is the order of work.

```json
{
  "phase": "not-started",
  "spec": { "round": 0, "approved": false },
  "accounts": { "bun": false, "git": false, "github": false, "cloudflare": false, "githubOAuth": "skipped", "domain": null, "playwright": false },
  "brand": { "name": null, "pitch": null, "tone": null, "theme": null, "approved": false },
  "build": { "milestone": null },
  "ship": { "url": null, "lastDeploy": null, "feedbackRounds": 0 },
  "decisions": []
}
```

`phase` is one of `not-started`, `spec`, `accounts`, `brand`, `build`, `ship`, `complete`. Only `phase` is required; add the other fields as you go. `decisions` is a list of short strings ("2026-11-28: email sign-in only, no GitHub").

The user starts with something like:

> Let's set up this project.

## Resume

At the start of every session:

1. Read `.setup-state.json`. `not-started`: begin at phase 1. `complete`: ignore this file and work normally from AGENTS.md.
2. Otherwise read what that phase produced so far (`docs/SPEC.md`, `docs/PLAN.md`, `PROGRESS.md`) and `decisions`.
3. Tell the user in one or two lines where you are: "We're in phase 3 (branding). You picked the name Larder; next I'll show you three looks."
4. Re-check anything that can expire (phase 2 accounts: `gh auth status`, `bunx wrangler whoami`) before relying on it.

## Phase 1: Spec

**Entry:** `phase` is `not-started` or `spec`. Set `phase: "spec"`.

**Say:**

> Tell me what you want to build, in your own words. Who is it for, what do they do with it, and why would they come back? Rough is fine; we'll sharpen it together over three short rounds.

Before round 1, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) so you know what the template already has: accounts, author pages with avatars, one content type people write (`post`: title, subtitle, cover image, Markdown body; draft, scheduled or published), a Markdown editor with live preview, a reading view, likes, flat comments, follows between people, full-text search, a Home feed with a Following tab, RSS feeds, share cards and one background job (publishing scheduled posts). Most ideas are this core with the content type renamed and a few fields added.

**Exactly three rounds.** Each round:

1. Restate your understanding in 5 to 10 bullet points (who, what, the core loop, the main screens).
2. Ask only what you are genuinely unclear about: at most 6 questions, grouped by topic, multiple-choice with a recommended default where possible. Example:

   > **Sign-in.** How should people sign in? (a) email and password **(recommended, works with no setup)** (b) also GitHub (c) no accounts at all
   >
   > Reply with the letters, e.g. "1a 2c 3b", or "defaults" to accept all my recommendations.

3. Record `spec.round` and new `decisions`.

If round 3 leaves nothing unclear, say so and write the spec. After round 3, don't ask more: pick defaults and list them as assumptions in the spec.

**Output: `docs/SPEC.md`** with:

- Problem (two or three sentences) and users
- Core flows (numbered steps from the user's point of view)
- Screens (route, purpose, main content, main action)
- Data model sketch **mapped onto the template core**: for each table and feature, keep, rename, extend or remove. Example for a recipe app: "`post` becomes `recipe` (add `minutes`, `servings`; the Markdown body holds the method); drafts and publishing stay; `post_like` stays (a heart = "made it"); `comment` stays; `follow` stays; RSS stays; the scheduled-publish cron stays." Example for a newsletter: "`post` stays as `issue`; add an `email` table; the cron also sends due issues." Name new tables only for what the core cannot hold.
- Non-goals
- v1 scope: what ships first, what waits

**Ask:**

> Here's the spec: docs/SPEC.md. Does it match what you want? Say "approved", or tell me what to change.

**Exit:** the user approves. Set `spec.approved: true`, `phase: "accounts"`, commit.

## Phase 2: Accounts and tools

**Entry:** spec approved. The user does every login and OAuth click themselves; you never handle passwords or tokens. First ask which computer they use:

> Are you on a Mac or Windows? I'll give you the right commands. You'll paste them into **Terminal** (Mac: press Cmd+Space, type "Terminal") or **PowerShell** (Windows: press Start, type "PowerShell").

Check each tool yourself first and only ask the user to install what's missing.

| Tool       | macOS (Terminal)                                                                                  | Windows (PowerShell)                            | You verify with  |
| ---------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------- |
| Homebrew   | `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"` | (winget ships with Windows 11)                  | `brew --version` |
| Bun        | `brew install oven-sh/bun/bun`                                                                    | `powershell -c "irm bun.sh/install.ps1 \| iex"` | `bun --version`  |
| Node 22+   | `brew install node`                                                                               | `winget install OpenJS.NodeJS.LTS`              | `node --version` |
| Git        | `brew install git`                                                                                | `winget install Git.Git`                        | `git --version`  |
| GitHub CLI | `brew install gh`                                                                                 | `winget install GitHub.cli`                     | `gh --version`   |

Node is only for the local dev server (`vite dev` and `vite preview` need it to talk to the local Cloudflare runtime); everything else runs on Bun.

After installing on Windows, close and reopen PowerShell so the new commands are found. Then:

1. **GitHub.** Ask the user to run `gh auth login` (GitHub.com, HTTPS, log in with a web browser) and follow the browser steps. You verify: `gh auth status`.
2. **Cloudflare.** Ask the user to run `bunx wrangler login` (a free Cloudflare account is enough; it opens the browser). You verify: `bunx wrangler whoami`. If several accounts are listed, ask which one and set `account_id` in `wrangler.jsonc`.
3. **Project.** Run `bun install`, `bun run setup`, `bunx playwright install chromium`, then `bun run verify` to confirm the template works on this machine before you change anything.
4. **GitHub sign-in (optional, only if the spec wants it).** Guide the user to github.com › Settings › Developer settings › OAuth Apps › New OAuth App, homepage `http://localhost:5173`, callback `http://localhost:5173/api/auth/callback/github`. Ask them to paste the Client ID and generate a secret **into `.dev.vars` themselves** (`GITHUB_CLIENT_ID=…`, `GITHUB_CLIENT_SECRET=…`). Production gets a second OAuth app in phase 5, set with `bunx wrangler secret put`.
5. **Domain (optional).** Ask if they own one or want one. If it's on Cloudflare, note it for phase 5; buying one costs money, so it is their decision. The free `*.workers.dev` URL is fine for v1.
6. **Browser automation (Playwright MCP, extension mode).** This lets you drive the user's real Chrome to click through the app. Setup:

   1. The user installs the **Playwright Extension** from the Chrome Web Store: https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm
   2. Add the MCP server with the `--extension` flag:

      **Codex**: in `~/.codex/config.toml`

      ```toml
      [mcp_servers.playwright]
      command = "npx"
      args = ["@playwright/mcp@latest", "--extension"]
      ```

      **Claude Code**:

      ```bash
      claude mcp add playwright -- npx @playwright/mcp@latest --extension
      ```

   3. Restart the agent session so it loads the server. On the first connection Chrome opens an approval page where the user picks which tabs you may control. To skip that prompt each time, the user can click the extension icon, copy `PLAYWRIGHT_MCP_EXTENSION_TOKEN`, and add it to the server's env (Codex: `env = { PLAYWRIGHT_MCP_EXTENSION_TOKEN = "…" }` under the same table; Claude Code: `claude mcp add playwright -e PLAYWRIGHT_MCP_EXTENSION_TOKEN=… -- npx @playwright/mcp@latest --extension`). The token is tied to their browser profile; it stays out of the repo.
   4. You verify: start `bun run dev`, navigate to `http://localhost:5173` through the MCP and take a screenshot.

   Without the extension, plain `npx @playwright/mcp@latest` launches its own browser; that is an acceptable fallback. Source: [microsoft/playwright-mcp README](https://github.com/microsoft/playwright-mcp) and the [extension README](https://github.com/microsoft/playwright/tree/main/packages/extension).

**Record:** each `accounts.*` as you verify it. **Exit:** bun, git, github, cloudflare and playwright verified (or the user chose to skip one and you noted it in `decisions`). Set `phase: "brand"`, commit.

## Phase 3: Branding

**Ask (one message):**

> Let's give it an identity. (1) Name? (2) One-line pitch: what it does for whom? (3) Domain idea, if any? (4) Tone: (a) calm and minimal **(recommended)** (b) warm and friendly (c) bold and playful (d) professional. If you're unsure about the name, I'll suggest five.

Then:

1. `bun run dev`, open `/canvas`. Prepare **2 or 3 theme directions** from the panel presets or by editing `src/client/styles/tokens.css` (colors light and dark, font, radius, density, type scale). For each, run `bun run shots:canvas` and copy the board into `docs/design/brand/<direction>.png`.
2. Show them with a one-line description each and a recommendation. The user picks (or mixes: "A's colors, B's font").
3. Save the chosen tokens (`tokens.css`). Check the theme panel shows no contrast warnings.
4. Set the name everywhere: `package.json` (`name`, `description`), `wrangler.jsonc` (`name`, `database_name`, `bucket_name`, `APP_NAME`), the name, tagline and description in `src/shared/page.ts` (titles, meta and server SEO use them), share cards, `public/manifest.webmanifest`, the favicon and icons (`public/favicon.svg` as a simple lettermark or shape in the accent color, then export `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), the default OG image (`public/og.jpg`). The placeholder name is `Starter` (`starter`, `starter-db`, `starter-files`); find the rest with a case-insensitive search for it; lint rule ids are already generic (`app/…`). Regenerate `public/og.jpg` with `bun seed/og-default.ts --name <Name> --tagline "<pitch>"`.
5. Update `README.md`'s top section with the new name and pitch.
6. `bun run verify`, then `bun run shots:canvas` again.

**Exit:** the user approves the canvas screenshots in the chosen brand. Record `brand.*` (`approved: true`), set `phase: "build"`, commit.

## Phase 4: Build independently

**Entry:** brand approved.

1. Turn `docs/SPEC.md` into **`docs/PLAN.md`**: 4 to 8 milestones, each a user-visible result with checkbox tasks and a "done when" line. First milestone is usually "remove or rename what the spec drops" so the app is clean before adding. Follow the feature recipe in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#how-to-add-a-feature-recipe).
2. Tell the user the plan in a few lines and start; don't wait for approval of the plan unless it changes the spec.
3. For each milestone: build, then run the quality loop from AGENTS.md (`check` after each change, `verify` at the end, canvas shots, real screenshots at phone and desktop, a browser click-through of the new flows). Tick the boxes. Commit.
4. Keep **`PROGRESS.md`** at the repo root: a dated log (what changed, what you verified, decisions) and a **Questions** list. For non-blocking questions, proceed with your recommended default and write "went with X; easy to change".
5. At each milestone post a short update:

   > Milestone 2 of 5 done: people can create and share lists. Screenshots: phone, desktop. I chose public-by-default lists (easy to change). Two questions when you have a moment: …

6. Stop and ask only for irreversible, costly or account-level decisions (deleting real data, paid services, a domain purchase, adding a third-party account).

Record `build.milestone` after each one. **Exit:** every v1 milestone is ticked and `bun run verify` passes. Set `phase: "ship"`, commit.

## Phase 5: Ship v1 and the feedback loop

**Pre-deploy checklist:**

- [ ] `bun run verify` passes on a clean tree
- [ ] No secrets in git (`git grep -i secret`, `.dev.vars` ignored)
- [ ] `wrangler.jsonc` names are the project's, no `database_id`
- [ ] SEO: titles, descriptions and share cards show the new name
- [ ] Empty states read well on a brand-new database (no demo data in production)
- [ ] If GitHub sign-in: a production OAuth app with callback `https://<url>/api/auth/callback/github`, and the user sets `bunx wrangler secret put GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` themselves

Then:

1. `bun run deploy`. Record `ship.url` and `ship.lastDeploy`.
2. **Auto-deploy on push (Workers Builds).** After the first CLI deploy succeeds, walk the user through connecting the repo so every push to `main` deploys by itself. The user clicks; you give one step at a time:
   1. In the Cloudflare dashboard open **Workers & Pages**, pick this worker, then **Settings > Builds > Connect**.
   2. Choose GitHub, authorize Cloudflare if asked, and select this repository.
   3. Production branch `main` (or the repo's default branch); build command `bun run build`; deploy command `bun scripts/deploy.ts` (it migrates the remote D1, then deploys). Save.

   You verify: push a trivial commit (for example a `PROGRESS.md` line), then confirm a new build appears under the worker's **Deployments** (ask the user, or `bunx wrangler deployments list`) and the live URL still answers `/api/health`. Record `ship.autoDeploy: true`.

3. Smoke-test the live URL with browser automation at phone and desktop width: sign up, the core flow from the spec, sign out. Fix anything and redeploy.
4. Custom domain, if chosen: see [docs/ARCHITECTURE.md › Custom domain](docs/ARCHITECTURE.md#custom-domain).
5. Share the URL and ask for structured feedback:

   > It's live: <url>. Try it on your phone and computer, maybe send it to a friend. Then tell me: (1) What was confusing? (2) What's missing that you expected? (3) What would you cut?

6. Triage the answers into a new milestone in `docs/PLAN.md`, build it through the same loop, redeploy, increment `ship.feedbackRounds`.
7. Template updates later: the recipe in [AGENTS.md › Pulling template updates](AGENTS.md#pulling-template-updates).

**Exit:** the user is happy with v1. Set `phase: "complete"`, commit. From now on, work from AGENTS.md.
