# Operations: running Follow and Contribute (M3b)

Reading the site needs nothing on this page. Follow (email and Telegram alerts),
Contribute (reader submissions) and the editors' triage need a database, a mail
sender, a Telegram bot and a few secret keys. Locally, all of it runs without
accounts: an in-process database, mail written to a table, Telegram messages
captured. This page is the production setup, in the order to do it.

Everything below needs an account in the owner's name. Claude does not create
accounts or handle the keys; it wrote the code that reads them from environment
variables (`apps/web/.env.example` lists them all).

## Where the data lives

| Thing | Provider | Region | What is stored |
|---|---|---|---|
| Subscriptions, submissions, counts | Neon Postgres | AWS eu-west-2 (London) | Encrypted addresses, followed ids, submissions; no IPs, no names |
| Alert and receipt emails | Resend (or Amazon SES) | Resend: eu-west-1 (Ireland); SES: eu-west-2 (London) | Nothing kept beyond the provider's own sending logs; no open or click tracking |
| Telegram alerts | Telegram Bot API | Telegram's servers | Chat id (encrypted on our side) |
| App and API (including the public `/api/v1`) | Vercel | Functions in `lhr1` (London) | Nothing; stateless. `/api/v1` is built from committed files at deploy and serves no database rows |
| Alerts job | GitHub Actions | GitHub | Nothing; reads secrets, talks to Neon, the mail provider and Telegram |
| Page view counts (`/method/numbers`, `/views.json`) | Upstash Redis | The region chosen when it was connected | One number per page per UTC day (`ledgergov:views:<date>` → path → count); nothing about the reader |

## 1. Keys you generate yourself

Run each once, keep the output in a password manager, then paste it into Vercel
(Project → Settings → Environment Variables, Production) **and** GitHub
(repo → Settings → Secrets and variables → Actions).

```bash
openssl rand -base64 32
```

Use that command three times, for `LEDGER_ENCRYPTION_KEY`, `LEDGER_LOOKUP_PEPPER` and `ALTCHA_HMAC_KEY`.

```bash
openssl rand -hex 32
```

Use that for `TELEGRAM_WEBHOOK_SECRET` (Telegram accepts only letters, digits, `_` and `-`).

**Do not lose or change `LEDGER_ENCRYPTION_KEY` or `LEDGER_LOOKUP_PEPPER`.**
Losing the first makes every stored address unreadable, so nobody gets alerts
until they follow again. Changing the second breaks "is this address already
subscribed", which creates duplicates. Rotating them needs a migration; ask
before doing it.

## 2. Database: Neon (London)

1. Create a Neon project in region **AWS Europe West 2 (London)**.
2. Create a database `ledger`. Copy the **pooled** connection string (host contains `-pooler`).
3. Set `DATABASE_URL` in Vercel and GitHub. Tables are created automatically on
   first use (migrations in `packages/server/src/migrations`).
4. Turn on Neon's point-in-time restore (on by default on paid plans) and note
   the retention.

## 3. Mail: Resend (recommended) or Amazon SES

Mail needs a domain you own, for example `alerts@<your-domain>`: neither provider can send from `*.vercel.app`.

**Resend** (`MAIL_PROVIDER=resend`). It's simpler, and the owner already uses it on other projects.

1. In Resend, add the sending **domain** in the **EU region (eu-west-1, Ireland)**, and publish the DNS records it gives you (DKIM, SPF via a `send` subdomain, and a DMARC record: `p=quarantine` once mail flows cleanly).
2. On the domain, turn **open tracking and click tracking off**. Our mail is plain text with no images or rewritten links, and tracking would break the privacy promise.
3. Create an API key with **sending access** to that domain only.
4. Set `MAIL_PROVIDER=resend`, `RESEND_API_KEY`, `MAIL_FROM` (e.g. `LedgerGov.UK <alerts@your-domain>`) and optionally `MAIL_REPLY_TO`, in Vercel and, for alerts, in GitHub Actions secrets.
5. **Bounces and complaints.** In Resend, *Webhooks → Add endpoint*: URL `https://<your-domain>/api/mail/resend`, events `email.bounced` and `email.complained`. Copy the endpoint's signing secret (`whsec_…`) into Vercel as `RESEND_WEBHOOK_SECRET` (Production, sensitive) and redeploy. A permanent bounce or a spam complaint then deletes that address's alert subscription at once; temporary bounces change nothing. Without the secret the endpoint answers 404.

**Amazon SES** (`MAIL_PROVIDER=ses`): keeps mail in London, at the cost of more setup.

1. In the AWS console switch to **eu-west-2 (London)**, open SES.
2. Verify the sending **domain** (not a single address): add the three DKIM
   CNAME records it gives you; set a custom MAIL FROM subdomain; publish SPF and
   a DMARC record (`p=quarantine` once mail flows cleanly).
3. Request **production access** (leave the sandbox). Describe the mail as
   "double opt-in alerts about public political promises, plain text, one-click
   unsubscribe, low volume".
4. Do **not** enable open or click tracking (no configuration set with tracking).
   Our mail is plain text with no images, so there is nothing to track anyway.
5. Create an IAM user (or, later, an OIDC role) allowed only `ses:SendEmail` on
   that identity. Put its keys in `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`.
6. Set `MAIL_PROVIDER=ses`, `MAIL_FROM` (e.g. `LedgerGov.UK <alerts@your-domain>`),
   optionally `MAIL_REPLY_TO`.

## 4. Telegram bot

1. In Telegram, message **@BotFather** → `/newbot`. Note the token and the
   username. Set `/setdescription` and `/setabouttext` to say what it stores
   (the chat id and what you follow, encrypted; `/stop` deletes it).
2. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`.
3. After the site is deployed, register the webhook once (replace the three values):

```bash
curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" -d "url=https://YOUR-SITE/api/telegram" -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" -d 'allowed_updates=["message","callback_query"]'
```

## 5. Claude API (submission pre-fill)

Create a key in the Anthropic Console, set a monthly spend limit, and set
`ANTHROPIC_API_KEY`. Without it, submissions still work; editors just don't get
suggested fields. The model's output is a suggestion for editors and never
changes a card.

## 6. Editors' triage (`/admin`)

* Interim: set `ADMIN_USER` and `ADMIN_PASSWORD` (long, random). With either
  unset, `/admin` returns 404. After 10 failed sign-ins in a UTC day, a
  connection gets 429 until the next day, even with the right password
  (counted by salted IP hash, deleted daily; `adminGateLimited`).
* **Before launch**, put real sign-in in front: Vercel Authentication (Vercel
  plan with deployment protection for a path) or Cloudflare Access (free for
  small teams; email one-time codes or Google/Microsoft accounts).
* For draft pull requests from triage, create a **fine-grained** GitHub token for
  this repository only, with Contents and Pull requests read/write, and set
  `GITHUB_TOKEN`. Without it, triage shows the YAML to copy.

## 7. Vercel project

* Root directory `apps/web`; install with pnpm (corepack); Node 22.
* Functions region **London (`lhr1`)** so personal data is processed in the UK.
* Environment: `LEDGER_ENV=production`, `SITE_URL`, and every variable above.
  With `LEDGER_ENV=production`, the app refuses to start if a required secret is
  missing, rather than running with development defaults.
* Uptime check: `GET /api/health` returns `{"ok":true}` when the database answers.

## 8. Alerts job (GitHub Actions)

`.github/workflows/alerts.yml` runs:

* on every push to `main` that changes `content/` → detects changes and sends
  instant alerts (a few minutes end to end; the target is 15);
* weekly digest every Monday 07:00 UTC (08:00 BST; 07:00 GMT after the clocks
  go back on 2026-10-25). In the first week of a UK month the same run sends
  deadline-window followers the month's list of promises coming due;
* daily maintenance: deletes unconfirmed sign-ups after 7 days, delivery
  records after 35 days, yesterday's rate-limit salts and buckets.

**Data alerts** (contracts behind promises; new editions of the headline
figures, which go only to people who follow everything) come from `data/build`.
The push run and the daily maintenance run both announce data changes since the
last commit already announced, which the database remembers (`alert_cursor`).
A nightly data refresh that touches nothing in `content/` does not trigger the
push run, so its changes go out with the next daily run (03:30 UTC), within a
day. The first run on a new database announces nothing and starts from there.
To check by hand: `pnpm alerts -- data --dry-run --before <sha> --after <sha>`;
`pnpm alerts -- due --dry-run` lists what each deadline window would send.

Without `DATABASE_URL` set as a secret, the job logs "Alerts not configured" and
succeeds, so it is safe to merge before setup.

**Setting it up:** once mail works on the site (§3), run `scripts/github-secrets.sh`
from the repository folder. It copies the settings the job needs from Vercel
(Production) into GitHub Actions secrets without printing them: the database
address, the encryption and lookup keys, the site address, the mail sender and
key, and Telegram if set. It also sets the `MAIL_PROVIDER` repository variable
(`resend`, `ses` or `off`). Run it again whenever one of those changes in Vercel.

## 9. Before going public (not code)

* **DPIA** (data protection impact assessment) for follows, which are special
  category data under UK GDPR Article 9.
* **Legal review** of the consent text (`packages/server/src/follow/consent.ts`)
  and the privacy notice.
* ICO registration (data protection fee) for the controller.
* Editors and a lawyer read the cards (see `docs/reviews/`).

## 10. Intake: daily promise drafts (GitHub Actions)

`.github/workflows/harvest.yml` runs every day at 06:15 UTC (07:15 BST; 06:15
GMT after the clocks go back on 2026-10-25), and by hand from the Actions tab
with an optional date. It reads the previous day's Commons statements, PMQs,
written ministerial statements, GOV.UK press releases, and (since 19 October
2026) GOV.UK policy papers and consultation outcomes: each HTML document first
published that day, up to ten a day; Claude proposes candidate promises; only
quotes found word for word in the source are kept, and process steps and
grants are dropped (the model labels them, and fixed rules in
`packages/server/src/harvest/rules.ts` catch the common cases). Each day with
candidates becomes one **draft** pull request labelled `intake`, on a branch
`intake/<date>`, with one YAML per source and speaker in
`content/drafts/<date>/` (the speaker's other commitments in that source under
`also`) and the source texts beside them (`content/README.md`, "Drafts").

* **Set up:** add the `ANTHROPIC_API_KEY` secret in GitHub (repo → Settings →
  Secrets and variables → Actions); the same key as §5 works, but a separate
  key with its own monthly spend limit shows intake costs on their own.
  Optionally set the repository *variable* `INTAKE_MODEL` to change the model.
  Without the key the job logs "Intake not configured" and succeeds.
* **The guarantee:** before the pull request opens, `pnpm validate` re-checks
  every draft's quote against its stored source, character for character. If
  that fails, no pull request opens and the run fails. CI on the pull request
  does the same check after every push.
* **CI on the pull request:** GitHub does not start workflows for pull requests
  opened by a workflow's own token, so CI first runs when an editor pushes to
  the branch.
* **Never merged automatically.** Editors turn each draft into a card or
  delete it; the drafts folder must be gone before merge, and one editor's
  approval is enough (since 17 October 2026; it was two before).
  `.github/workflows/intake-merge.yml` needs one, fixed in the file; it no
  longer reads the repository variable `INTAKE_APPROVALS`, which can be deleted.
* **Batch API** (since January 2027): Claude reads the day as one batch, at
  half the price (`askBatch` in `packages/server/src/harvest/extract.ts`). Most
  batches end within an hour, so the run takes longer than before. What the
  batch has not answered after 55 minutes, and every source it refused or
  failed, is asked again live, so a day is as complete as before. The log says
  how many were asked live. `--live` skips the batch; `upload` never uses it.
* **PDFs** (since January 2027): a policy paper first published that day with
  no HTML version is read from its PDFs, up to 300 pages each
  (`packages/server/src/harvest/sources/pdf.ts`). Lines are joined into
  paragraphs, and running headers, page numbers and footnote marks are left
  out; a word the PDF splits with a hyphen at a line end keeps the hyphen. A
  scan without text, or a longer PDF, is an error in the pull request.
* **Source errors:** each request is tried again after 5, 20 and 60 seconds
  on HTTP 429, 5xx, a timeout or a network failure (since December 2026: on
  12 November GOV.UK search answered 503 and the run stayed green with the
  day's releases unread). A source that still fails is a `::warning::` on the
  run and a "Read again" line in the pull request's Errors section; there is
  no command to read one source alone, so run the day with `--dry-run`
  locally (below) and add what is missing by hand or with `pnpm harvest -- upload`.
* **Days missed:** each run reads every day since the last successful
  scheduled run, up to seven (since January 2027). GitHub starts scheduled
  runs hours late; in December 2026 two slipped past midnight, and 30 November
  and 13 December were never read while every run was green. A failed run is
  made up the same way. Older days are a `::warning::`: run the workflow by
  hand with each date.
* **Running a day again:** the job never overwrites an existing `intake/<date>`
  branch (it may hold editors' work). Close the pull request and delete the
  branch first, then run the workflow with that date.
* **Old branches:** the same workflow's `old-branches` job runs
  `pnpm harvest -- stale` every day, with or without the key. It names, as a
  warning on the run, every intake branch more than seven days old while
  `main` has no desk run file for its day (`docs/desk/runs/<date>.yaml`):
  "not triaged" while it still holds drafts, and (since 1 December 2026)
  "waiting for approval" once the desk's run file is on the branch but the
  branch is not merged into `main`. A day whose run file is on `main` stays
  quiet, even when its branch is left unmerged on purpose. It never fails the
  run; the weekly desk sweeps every untriaged branch and lists the same lines
  in its report, and a branch waiting for approval needs an editor.
* **Locally** (needs `ANTHROPIC_API_KEY` in your shell to extract):
  `pnpm harvest -- day --date 2026-10-06 --dry-run` prints the day's report and
  writes nothing; without `--dry-run` it writes the drafts and
  `content/drafts/<date>/PR.md` (the pull request text, not committed).
  `pnpm harvest -- upload …` does the same for a transcript or a YouTube
  video's captions. `pnpm harvest -- stale` (after `git fetch origin`) names
  the old intake branches.
* **The weekly editor's desk** (since 13 October 2026): every Monday at 10:00
  UK time a Claude cloud routine sorts every open intake branch, whatever its
  date (since 19 October 2026), into at most 30 cards, then checks the week's
  GOV.UK documents for commitments the daily intake missed. It follows `docs/desk/ROUTINE.md`
  on `main`, never approves or merges, and records each run's numbers in
  `docs/desk/runs/`. An editor approves each pull request; the intake merge
  job then merges it. Change what it does by changing that file.

## 11. OBR data by hand

OBR's website refuses GitHub's servers (its Cloudflare answers 403), so
the nightly data job reads OBR's pages and workbooks through the Internet
Archive instead (`etl/wayback.py`). It asks the
archive to capture each OBR address now ("Save Page Now") and reads the
archive's unmodified copy. Nothing changes for readers: the numbers still
cite obr.uk. The data pull request lists every file read this way, with the
time the archive captured it and the archive address it came from, under
**Read through the Internet Archive**. A landing page (where new editions are
found) must have been captured in the last 20 hours, so an old copy can never
hide a new edition.

The archive is not always available. When it can't supply a fresh copy, the
run keeps the committed OBR data and says so: a `fetch` warning on
`obr_databank`, `obr_efo`, `obr_fiscal_targets` or `obr_monthly_profiles` ending "run `pnpm etl` on your own machine…", and,
once the edition is overdue, a staleness warning and then an error. Then
refresh OBR from your own connection after each OBR release: the EFO arrives
with each Budget and Spring Statement (next: the Budget, expected November
2026); the databank about two working days after each monthly public sector
finances release; the monthly profiles (the path /borrowing compares with) a
few weeks after each EFO, on https://obr.uk/monthly-public-finances-briefing/.

1. Once per machine, set up the ETL environment (Python 3.14):

```bash
python3.14 -m venv etl/.venv && etl/.venv/bin/pip install -r etl/requirements.txt
```

2. Start from an up-to-date `main` on a new branch (use today's date):

```bash
git switch main && git pull --ff-only && git switch -c data/obr-2026-11-26
```

3. Run every source. OBR answers a home connection, so no archive is involved:

```bash
pnpm etl && pnpm backtest
```

`pnpm backtest` records the new edition's forecasts (the site will show
them) and scores anything whose outturn is now out (docs/MODEL.md "Backtest").
CI runs it too and fails if you forget.

4. Check that the run ends with `ok` and no `fetch` warnings for OBR, and that
   `data/build/observations/obr_efo/` (or `obr_databank/`) has the new
   edition's file. Then commit and open the pull request:

```bash
git add data/build && git commit -m "Data refresh: OBR, new edition"
```

```bash
git push -u origin HEAD && gh pr create --base main --title "Data refresh: OBR, new edition" --body "$(etl/.venv/bin/python -m etl.summary)"
```

Review the Statement diffs as for a nightly pull request. CI rebuilds from
the committed observations and fails if they don't reproduce the committed
bundle.

## 11. Merging when CI is green

The repository is private on GitHub's free plan, so `main` cannot require checks. Instead, label a pull request **`merge-when-green`**: `.github/workflows/merge-when-green.yml` merges it once the CI checks `app` and `data` are both green on its latest commit (never a newer, unchecked commit), and starts the alerts run when content changed. Vercel deploys the merge as usual. A pull request that changes `.github/workflows/` is the exception: GitHub does not let a workflow merge workflow changes, so the job leaves one comment asking for a hand merge (`gh pr merge <number> --repo xternal/ledgergov.uk --merge`). Intake pull requests follow their own rule (approvals plus green CI, `.github/workflows/intake-merge.yml`). GitHub starts no workflow when an editor approves a pull request a workflow opened, so a sweep every 3 hours (17 minutes past 00, 03 … 21 UTC; an hour later in BST) merges approved intake pull requests; run the workflow by hand to merge one sooner.

```bash
gh pr edit <number> --repo xternal/ledgergov.uk --add-label merge-when-green
```

## 12. GitHub Actions: GitHub's machines only

The repository is public, so every job runs on GitHub's own machines (`runs-on: ubuntu-latest`), free and without an Actions budget. There is no self-hosted runner and there must never be one: on a public repository anyone's pull request could run code on it. (Until October 2026, while the repository was private, a Mac could stand in when the budget ran out; it was removed before the repository went public.)

Pull requests from people outside the repository run their workflows only after an owner approves them (Settings → Actions → General → "Require approval for all external contributors"). They never get the repository's secrets. Labels (`merge-when-green`, `intake`) and the approvals the intake merge counts come only from people with write access.

**Uptime.** `.github/workflows/uptime.yml` checks `/api/health`, `/` and `/promises` every 15 minutes. Two failures a minute apart open one issue labelled `uptime`, which GitHub emails to the owner; the first good check after that closes it. It reads public pages only and needs no secrets.

## 13. Search engines and AI assistants

What the site publishes for them, all built from the same content as the pages:

* `/sitemap.xml` (every public page with the date it last changed) and `/robots.txt` (search and AI crawlers welcome; forms, tokens, `/admin`, `/alpha` and `/api/` other than `/api/v1/` kept out).
* Each card's `<title>` is `<headline> – <speaker> promise, <status> | LedgerGov.UK` (the site name drops when the title would pass about 70 characters) and its description starts with the facts: status, cost a year, who pays, who promised it and when. Headlines are in the card files (`content/README.md`).
* JSON-LD on every public page: a card is a WebPage about its policy area whose main entity is the quote, spoken by a Person or Organization with `sameAs` links (UK Parliament page from `parliament_member_id`, plus the actor's checked `same_as` pages); `/promises` and each `/promises/area/<area>` page are a CollectionPage with an ItemList of headlines; actor pages are ProfilePages. Shapes are checked by `packages/server/test/seo.test.ts`.
* For AI assistants: `/llms.txt` (a guide to the site), `/llms-full.txt` (every card in Markdown with the method in short and the licences) and `/promise/<id>.md` (one card; each card page links to it with `<link rel="alternate" type="text/markdown">`).

**IndexNow** tells Bing and the other engines that use it (Yandex, Seznam, Naver, Yep) which pages changed, so they re-read them in minutes. The key is public by design and lives in `apps/web/public/<key>.txt`, which the site serves at `https://ledgergov.uk/<key>.txt`. After every content change on `main`, the alerts job (§8) waits until the live site shows the new version of each changed card (up to 6 minutes, reading `/promise/<id>.md`), then submits the card, its Markdown, `/promises`, its area page, its speaker's and party's pages and `/llms-full.txt`. It runs only with `LEDGER_ENV=production` and a public https `SITE_URL`, never fails the job, and `INDEXNOW=off` turns it off. By hand:

```bash
SITE_URL=https://ledgergov.uk pnpm indexnow -- --all --dry-run       # list every sitemap URL
SITE_URL=https://ledgergov.uk pnpm indexnow -- --all                 # first run, or after a big change
SITE_URL=https://ledgergov.uk pnpm indexnow -- --before <sha> --after <sha>   # cards changed between two commits
SITE_URL=https://ledgergov.uk pnpm indexnow -- https://ledgergov.uk/promises  # these URLs
```

To change the key, replace the file with a new `<32 hex>.txt` holding its own name; nothing else changes.

**Google Search Console and Bing Webmaster Tools** need the owner's accounts (once):

1. Google: [search.google.com/search-console](https://search.google.com/search-console) → Add property → **Domain** → `ledgergov.uk`, and add the TXT record it shows to the domain's DNS (Vercel → Domains, if Vercel holds the DNS). Then Sitemaps → submit `https://ledgergov.uk/sitemap.xml`, and URL inspection → Request indexing for `/`, `/promises` and one card.
2. Bing: [bing.com/webmasters](https://www.bing.com/webmasters) → **Import from Google Search Console** (brings the verified site and its sitemap), or add `https://ledgergov.uk` and verify by DNS. Then run `pnpm indexnow -- --all` once; Bing's IndexNow page shows the submissions.
3. A week later, check Pages (Google) and Site Explorer (Bing) for pages not indexed, and Enhancements → Breadcrumbs for structured data errors.

## 14. Parity check: proof that a change serves the same site

For a change that must not change what readers and machines get, such as the move to the OpenPromises engine, `scripts/parity.ts` builds the site for production, serves it on a free local port and compares what it serves with a baseline. Run it from the repository root:

```bash
pnpm parity:snapshot    # on the commit the change starts from, e.g. main: writes .parity/baseline
pnpm parity:check       # on the change: writes .parity/current, compares, exits 1 on any difference
```

* **What it compares, byte for byte:** every `/api/v1` endpoint as JSON and CSV (each card and each year too), every feed (`all`, `updates`, deadlines, and one per area, actor and promise), `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt` and every card's `.md`; the status code and content type of each.
* **And each page's metadata:** for every page in the sitemap, every actor page and each route type (home, `/promises`, areas, actors, cards, `/budget` and its topics, `/method`, `/people`, `/editors`, `/feeds`, `/privacy`, `/mp`), the title, description, canonical, robots, alternates, Open Graph, Twitter tags and JSON-LD, as a share crawler sees them. MP pages are a sample of three, because each one asks UK Parliament's API when it is first served.
* **The same settings both times:** `SITE_URL=https://ledgergov.uk`, the alpha gate off, and the clock pinned to the moment the baseline was taken (`scripts/parity-clock.cjs`, loaded only into `next build` and `next start`), so a check run days later still compares like with like.
* **Normalised, because it must vary:** the API's `data_build` stamp, and the time an MP page read Parliament's data (its JSON-LD `dateModified`). Nothing else.
* **The result:** a diff grouped by file, with JSON pretty-printed, on screen and in `.parity/report.txt`. `.parity/` is gitignored.
* **Time:** about 10 seconds for each command on a laptop once Next.js has compiled the app here before; the first build in a fresh checkout takes longer.
* **Things to know:** it runs `next build`, so it replaces `apps/web/.next`. Take the baseline from the commit the change starts from: a newer `data/build` (the nightly data job) shows up as differences. MP pages need Parliament's API to answer; if it doesn't, those three pages differ, so run the check again. `--no-build` reuses the existing build, which only matches when it was built by this script.

## 15. The OpenPromises check

LedgerGov.UK's cards are in the format of the open-source OpenPromises engine ([github.com/xternal/openpromises](https://github.com/xternal/openpromises), its `docs/MIGRATING.md`) since 12 October 2026; the site reads them into its own shape (`packages/schema/src/v1.ts`), so nothing readers see changed. The engine is pinned at 0.16.1 (since 9 November 2026; 0.16.1 only changes how RussiaLedger.com's older card format is read, decision 37, so nothing here changes. Before that 0.16.0, since 22 October 2026; 0.16.0 adds the forecast at the time and a circumstances-changed event, decision 36, which this site's own card format has no place for yet, so nothing readers see changes): `@openpromises/cli` and `@openpromises/core` as dev dependencies for the check, `@openpromises/core`, `@openpromises/files` and `@openpromises/publish` as dependencies of `packages/schema` for the verification label, what each card says of its quote, the home page's promises and the actor pages' promises by area below, and `@openpromises/react` in `apps/web` for the home page's promises. `openpromises.config.ts` at the repository root describes the site, and CI runs the engine's check after our own one. Since the switch on 12 October 2026 it blocks a merge like any other check; on a fork's pull request, which gets no secrets and so no editors list, it runs as a report only.

```bash
pnpm exec openpromises validate --no-base   # everything the engine would object to today
pnpm exec openpromises validate             # the same, plus its own append-only check against the base branch
```

Locally, point it at your own copy of the editors list: `OPENPROMISES_EDITORS=~/path/editors.yaml pnpm exec openpromises validate`.

### New releases install at once, with a provenance check (since 19 October 2026)

OpenPromises' packages install as soon as a release is published (OpenPromises decision 32; docs/DECISIONS.md). `pnpm-workspace.yaml` has one line for it, `minimumReleaseAgeExclude: ["@openpromises/*"]`; every other package still waits pnpm's 1,440 minutes. If `pnpm install` adds anything else to that file, take it out. In exchange, CI checks where the packages came from, right after installing and before any of their code runs:

```bash
npm audit signatures                        # at the root, and again in apps/web (the only place @openpromises/react is reached)
pnpm openpromises:provenance                # every @openpromises/* package in pnpm-lock.yaml
```

`npm audit signatures` verifies the registry's signatures and attestations. `pnpm openpromises:provenance` (`scripts/openpromises-provenance.ts`, from RussiaLedger.com's) checks that each package was built by `.github/workflows/release.yml` in github.com/xternal/openpromises from `refs/tags/v<version>`, that its provenance covers the tarball the registry serves (the attestation's sha512 is the registry's `dist.integrity`), and that `pnpm-lock.yaml` pins that same tarball. A failure names the package and what was wrong: do not merge, and tell Pavel.

To adopt a release, take a parity baseline on main (§14), move every package together, read the changelog's "Upgrading" notes for each version passed, then run the checks:

```bash
pnpm parity:snapshot                        # on main, before the change
pnpm up -r "@openpromises/*@<version>"
pnpm openpromises:provenance && pnpm test && pnpm typecheck && pnpm parity:check
```

The list is a YAML file in the engine's format (OpenPromises `docs/FORMAT.md` §12): a top-level `editors:` with one entry per editor (`handle`, `since`, `party`). Check it locally first, then set the secret from the file, never by pasting at the prompt, which keeps only one line:

```bash
OPENPROMISES_EDITORS=~/path/editors.yaml pnpm exec openpromises validate --no-base
gh secret set OPENPROMISES_EDITORS --repo xternal/ledgergov.uk < ~/path/editors.yaml
```

If CI shows `editors.yaml  should be a set of fields  (schema)`, the secret holds something other than that file: set it again from the file.

Editors record approvals on the cards now, before the move, with `pnpm review` (docs/EDITORS.md, "Recording your approval on the card"); the engine counts them, so the approvals errors fall as reviews land. The command writes LedgerGov.UK's own format because the engine's `openpromises review` only writes converted cards.

Since 12 October 2026 every card and actor is in OpenPromises format v1 and the check passes: 0 errors, 0 warnings. It reads every card's editors' approvals against the private editors list (the repository secret `OPENPROMISES_EDITORS`, never committed; automated reviews never count), every cost's quality label, and history against the base branch. Any error means a change the engine would refuse: fix it before merging.

### Publishing by checks (since 0.6.0)

`openpromises.config.ts` sets `editorial.publish: "checked"` (OpenPromises decision 22). A card whose `origin` is `manual` or `llm_intake` is published once every automatic check passes; editors' approvals no longer hold it back, they become its verification label. A reader's submission (`origin: reader_submission`), or a card that does not say its origin, still needs an editor's approval (invariant 8). Pavel decided on 17 October 2026 that one is enough: `editorial.approvals` is 1 since the site moved to OpenPromises 0.10.0 on 19 October 2026 (0.7.0 was the first release to accept it, decision 27), so the engine's check asks for one on these cards, as the site's own `APPROVALS_NEEDED` does.

A card no editor has approved yet must have its words matched by a machine: a stored-source span, or an archive check that found them exactly. An editor's `quote_checked_on` counts only once an editor has approved the card. To check a new card's quote against a saved copy of its source, save the page (its HTML, or its text) and run:

```bash
curl -sL "<the card's source_url>" -o /tmp/source.html
pnpm exec openpromises check-quote <card id> --html /tmp/source.html            # exact, close or none
pnpm exec openpromises check-quote <card id> --html /tmp/source.html --record   # writes the result to content/quotes.json
```

Commit `content/quotes.json` with the card. Only `exact` lets a card without approvals through; `close` or `none` means the quote is not the source's words: fix the quote, or wait for editors.

### What each card says of its quote (since 0.15.0)

Beside the date the promise was made, every card page says what was checked of its quote, and so does the "Quote source" line of its Markdown (OpenPromises decision 35), in the engine's words, the strongest check that holds:

* "Quote checked word for word at its source on 20 October 2026": an editor checked it there (`quote_checked_on`);
* else "Quote matches a stored copy of its source word for word": an `exact` archive check in `content/quotes.json`, or a stored-source span;
* else "Quote not yet checked against its source".

`packages/schema/src/quotes.ts` (`withQuoteChecks`) asks the engine, with its own key into `content/quotes.json`, so the page agrees with the check above. On 21 October 2026 all 175 cards had an editor's check. An editor's check made after a card was published can be recorded once, with no correction, by `pnpm exec openpromises review <card id> --by "<editor>" --quote-checked --on YYYY-MM-DD`, in a pull request of its own; both the engine's check and `pnpm validate` accept it (`quote_checked_on` is a late field, `LATE_FIELDS` in `packages/schema/src/content.ts`). Changing a day once recorded is a correction.

### The target and the forecast at the time (since 23 October 2026)

A card may record the target its words set, as a number (`versions[n].parameters.metric`: series, figure, `at_least` / `at_most` / `below`, unit, date), and what an official or independent forecaster expected for that measure, published before the promise (`versions[n].parameters.baseline`: value, unit, the date it is for, `by: { kind: official | independent, name }`, `published_on`, `source`, an optional `note`). This is OpenPromises decision 36, the answer to "promised 3%, got 5%, but without it 12%": a forecast published before the promise can be checked; a counterfactual offered afterwards cannot. Never a party's figure or our own; a target only when the speaker named one.

* **The page** shows both under "At a glance" and, above "What has happened", one scale with the target's zone and the forecast's mark, and the gap in words ("The forecast at the time already met the target." or "The target is 1.6 percentage points below the forecast at the time."). The site never scores a promise against the forecast.
* **The Markdown** and llms-full.txt list "Target" and "Forecast at the time"; **the share image** shows the scale in place of the cost; **the API** has `target` and `forecast_at_the_time` on each promise, and the CSV ten columns at the end (`target_*`, and the engine's `baseline_*`).
* All three take their numbers and words from `forecastGap()` in `packages/schema/src/forecast.ts`.
* **On a published card**, a forecast is a late field (`LATE_FIELDS`), added once with no correction. A target is not: adding one changes how the promise is read, so it comes with a correction (`path: versions[0].parameters.metric`, `was: null`), which the card shows. The engine's check needs the `metrics` module, on in `openpromises.config.ts`.
* The first card with both is `uk-halve-inflation-2023`: at most 5.25% by December 2023 (half of 10.5%), against the OBR's November 2022 forecast of 3.75% for the end of 2023.

### The verification label and the editors list on Vercel

Every card shows how far it has been verified (decision 23): "Verified by Pavel Guzhikov and 1 independent editor", "Checked automatically by AI Journalist, not yet verified by an editor", or "Not yet verified by an editor". Since 0.7.0 (decision 27) the label names the automated checker too when a card has both an editor's approval and AI Journalist's review: "Verified by Pavel Guzhikov, checked by AI Journalist". Where the site adds the day of the approval, it gets a clause of its own, so it is not read as the checker's: "Verified by Pavel Guzhikov, checked by AI Journalist; approved on 12 October 2026". It appears on the card page, as the tick in the promise list, in the card's Markdown and llms-full.txt, and as `verification` on each card in `/api/v1/promises`. The engine counts it from the approvals on the card and the private editors list: an editor is named if their entry says `named: true`, and counted otherwise.

The build reads the list from `OPENPROMISES_EDITORS_YAML` (the file's text: Vercel, and CI's build step) or else `OPENPROMISES_EDITORS` (a path: a laptop). Set it on Vercel for production and preview, from the file, never by pasting:

```bash
vercel env add OPENPROMISES_EDITORS_YAML production < ~/.config/openpromises/editors.yaml
vercel env add OPENPROMISES_EDITORS_YAML preview < ~/.config/openpromises/editors.yaml
```

Without the list the site keeps the wording it had before 0.6.0 ("Checked by Pavel Guzhikov and 1 independent editor", from `NAMED_EDITORS` in `packages/schema/src/approvals.ts`) and the API's `verification` is `null`, so a deploy without the variable is safe. A list that is not in the engine's shape stops the build, saying where but never what it holds. When the list changes (a new editor, someone choosing to be named), update the GitHub secret and both Vercel variables from the same file, then redeploy.

### Promises on the home page (since 0.10.0)

The home page shows the engine's `PromiseSpotlight` second, after the site's own opening and before the budget statement (OpenPromises decision 30; docs/DECISIONS.md): how many promises are tracked and where they stand, the three latest changes and the three open promises due next, each a link to its card ending "Open the promise →", then "All promises →". The opening ends with "N promises tracked →". The engine picks the cards by its rule (`spotlight()`), never by hand, from the cards /promises lists (`packages/schema/src/spotlight.ts` reads them in format v1 with `openpromises.config.ts`). The page is built for its build day, like /promises, so a new deploy refreshes the choice. Its look is the site's (`.op-spotlight` in `apps/web/app/globals.css`), not the engine's stylesheet, whose dark mode is navy; where a party stands reads as on the site's own lists ("in government"), from `standing.*` in the configuration's `messages`. Every row of the site's own promise list ends "Open the promise →" too.

### Promises by area on actor pages (since 0.12.0)

Every actor's page (`/actor/<id>`) has a "Promises by area" table after its track record (OpenPromises decision 33; docs/DECISIONS.md, 20 October 2026): every area the site lists, in the configuration's order, with how many published promises the actor has in it and where they stand, and "None recorded" for an area with none. The rows come from the engine's `areaCoverage()` (`areaCoverageFor` in `packages/schema/src/spotlight.ts`), over the same cards the page lists (a party's with its people's), so the list is the same for every actor (invariant 6). The table is the site's own markup, in its type and tokens, not the engine's `AreaCoverage` component. A line under it says that "None recorded" means nothing is on the ledger yet, not that nothing was promised: an empty area is a prompt to check the intake.

### An actor's page as one story (since 0.14.0)

Every actor's page tells their promises as one story, the same for every actor (OpenPromises decision 34; docs/DECISIONS.md, 20 October 2026; the layout Pavel chose is the "Chosen" artboard on https://claude.ai/artifact/2rAuASPyGcT6ZYs1cLSys7). From the top: the official portrait (§18) beside the name and role; how many promises are on the ledger and when the first was made; delivered, in progress, and not met or undone, as large numbers; how many have a yearly cost, name their funding and have a deadline to come; the ten area tiles ("None recorded" dashed); the engine's `KeyPromises` (the home page's rule: due next with the days left, then the latest changes), `ActorTimeline` (time runs upwards: deadlines to come above "Today", what happened below, undated promises beside it) and `PromisesByMonth` (a bar per month, with a table); what was delivered; the contracts; and every promise. The three engine components are styled in `apps/web/app/globals.css` (`.op-key`, `.op-actor-timeline`, `.op-months`) in the site's own look, light and dark brown, not by the engine's stylesheet.


## 16. Page view counts (Upstash Redis)

`/method/numbers` shows which pages readers open most over the last 7 and 30 days, and `/views.json` serves the last 30 days' totals; both are public and ask the counter again at most every ten minutes. The count is made in `apps/web/proxy.ts` (`@ledger/server/views`): a reader's GET of one of the site's reading pages adds one to `ledgergov:views:<UTC date>` → `<path>`, after the page is sent. It stores the path and the date only. It reads the user agent and fetch headers to skip crawlers, link previews, AI fetchers and prefetches, and stores neither. A reader's own links (`/s/<code>`, `/budget/predict/r/<code>`), the API, admin, forms and files are never counted. A slow or failing counter never delays or breaks a page.

**Setting it up (owner, once):** in the Vercel project, Storage → Marketplace → Upstash → Redis, free plan, connected to this project for **Production** only. Vercel then sets `KV_REST_API_URL`, `KV_REST_API_TOKEN` and `KV_REST_API_READ_ONLY_TOKEN`; redeploy. Without them (previews, laptops) nothing is counted and `/method/numbers` says so. The key prefix keeps the counts apart if the database is shared with another site.

**Check after the deploy:** open a page in a browser, wait ten minutes, and `curl -s https://ledgergov.uk/views.json` lists it under today's date.

## 17. Borrowing so far this year (/borrowing)

/borrowing compares borrowing so far this financial year (ONS public sector finances, published monthly at 07:00 UK time) with the OBR's month-by-month path for its latest forecast. It needs no secrets and no workflow of its own: the nightly data job (§8, 04:30 UTC) reads the ONS file and the release calendar entry (`etl/sources/ons_psf.py`) and the OBR's monthly profiles (`etl/sources/obr_monthly_profiles.py`), and writes `data/build/borrowing.json` (`etl/borrowing.py`).

* **A new ONS release** (next: Wednesday 21 October 2026, 07:00 BST) is read by the next nightly run, early the following morning, which opens the usual data pull request (`data/build/observations/ons_psf/PSF-<yyyy-mm>.csv` and `borrowing.json` change). The page changes when that pull request is merged and Vercel deploys. The page itself re-renders hourly, so its "next release" line turns into "was due" on the day without a deploy.
* **A late release** changes nothing: the page keeps the last release and says when the next one was due. The staleness check warns 31 days after the last release and fails CI 10 days later.
* **A changed ONS file** (a renamed series, a moved file) makes `ons_psf` fail to parse; the run keeps the committed release and logs a `fetch` warning, so no data pull request opens. If no data pull request appears the morning after a release, run `etl/.venv/bin/python -m etl.build --only ons_psf` locally and read the warning.
* **A new OBR forecast** (the Budget) moves the whole-year figure at once (`obr_efo`); the page says the comparison still uses the older monthly path until the OBR publishes the new one, which `obr_monthly_profiles` then picks up.
* **The tests** (`etl/tests/test_borrowing.py`) check exact figures on one pinned release (PSF-2026-12) and only consistency on the newest one, so a new release needs no edit to them. They fail if the monthly path is still older than the newest OBR forecast 75 days after it, counted to the latest ONS release: the parser has probably stopped reading the OBR file.

## 18. Official portraits on actor pages

An MP's page shows UK Parliament's official portrait, the same rule for every MP (Pavel's decision, 20 October 2026). Parliament releases them under CC BY 3.0 and asks for a credit per portrait, listed on its [official portraits copyright page](https://www.parliament.uk/site-information/copyright-parliament/use-of-parliamentary-photographic-images/official-portraits-copyright-information/). The page shows "Official portrait: ©House of Commons/…, CC BY 3.0, cropped", linking the credit to the portrait's page on Parliament's site and the licence to its text.

* **Credits:** `data/portraits.json`, one entry per `parliament_member_id`, copied by hand from that list (its pages refuse scripts; read it in a browser), as Parliament names the member there. A member with no official portrait gets `missing` with the reason.
* **An older official portrait Parliament no longer serves:** `from` gives the copy to fetch (`image`), the page the credit links to (`page`), the year it was taken (`taken`, shown as "Official portrait, 2017") and why. Only for a portrait Parliament itself published under the same licence and still credits. Rishi Sunak: the Members API has no full-size portrait for him and his portrait page says he "does not currently have an official portrait", but his 2017 portrait (Chris McAndrew, CC BY 3.0) is still the thumbnail the API gives for him and Parliament's credit list still names him; the full-size file is the copy of Parliament's original on Wikimedia Commons (20 October 2026).
* **Images:** `pnpm portraits` fetches Parliament's 3:4 crop from the Members API and saves it resized to 560×747 as `apps/web/public/portraits/<member id>.jpg` (macOS `sips`; `--refresh` to fetch again). The site serves its own copies, so a reader's browser never asks Parliament for them.
* **A new MP on the ledger:** add the credit, run `pnpm portraits`, commit both. Until then the MP's page shows no photo, and `packages/schema/test/portraits.test.ts` lists them as waiting without failing, so a card by a new minister is never held back or credited to a department instead (AI Journalist backtest, 1 November 2026). It fails when a credited portrait has no image.
* **Not MPs** (parties, public bodies, people outside Parliament such as Zack Polanski) have no portrait; their pages lay out the same without it.
