# Changelog

All notable changes to Developer Sidecar are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Questions while Claude works.** When Claude does something worth
  understanding, such as adding a column, opening a storage bucket or
  scoring people, a short question about a made-up situation appears above
  the prompt. Press 1, 2 or 3. A wrong answer gets a hint and another try,
  and when more than one answer is fair it says so. There are questions on
  data, security, scale, AWS and Google Cloud, shipping, design, phones and
  ethics. At most one for each thing you ask, never the same one after you
  settle or skip it, and Claude never waits for it. It costs no tokens.
  `/sidecar learn off` stops them for good.
- **Your database, table by table.** Go deeper on the warehouse to see each
  table, its columns and what it links to, read from your SQL migrations or
  Prisma schema and kept current as Claude writes more. Sidecar never
  connects to a database.
- **Database changes in plain words.** "Removing note from orders, with
  everything stored in it" instead of a general caption, and a CHECK THIS
  toast in the terminal when a change could lose data or break the running
  app.
- **iPhone, Java and cloud projects get a town of their own.** Swift
  screens, Spring controllers, services and repositories, and Terraform,
  AWS and Google Cloud setup files now become the right buildings, also
  when one repository holds several kinds of project.
- **Building blocks from every kind of project.** Packages are now read from
  Swift, CocoaPods, Maven, Gradle, Go and Rust lists too, and from every
  package in a repository that holds several.

### Changed

- `/sidecar` commands now run while Claude is working instead of waiting
  for the turn to end.
- Deploys with `cdk`, `sam`, `serverless`, `terraform apply` and `gcloud`
  are shown as going live.

## [0.2.0] - 2026-12-13

### Added

- **Your project as a town.** The Stage is now a 3D town, seen from a fixed
  angle like a city builder, that is your codebase: a shop on the main
  street for each page, an office for the code that runs behind the scenes,
  a warehouse for your data, a building for each outside service that fits
  what it does (a bank for Stripe, a power station for hosting, a guard
  house for login), a safe for secret settings, a supply yard for building
  blocks and an archive for your git history. It grows the way a building
  site does, from an empty lot and a dig to a live town, and only from what
  really happened: a change stays grey until a test or build passes, a
  failure smokes until it is fixed, and the shops light up while a dev
  server runs. It costs no tokens.
- **Claude's work, played out.** Each step is a short scene at the building
  it touched, with its caption: the foreman reads a blueprint, lays bricks,
  puts up scaffolding or paints, a truck delivers packages, the inspector
  checks, a mixer pours a build, a photographer snaps a commit, a ribbon is
  cut for a deploy. Smoke and a red flag show a failure, a cone a step you
  stopped, a repair crew a fix, and a NEEDS YOUR OK sign when Claude waits
  for you. When Claude moves fast, steps of a kind fold together ("Reading
  10 files") and the camera pulls back to show every busy building.
- **Tap anything to learn what it is.** A card explains it with an analogy
  first, and on Go deeper what it really is, the real files behind it in
  your project, the steps that touched them, and related ideas, with a link
  to the Glossary. Every building is also in a list for keyboards and
  screen readers.
- **The story as a timeline.** Along the bottom, a band for each thing you
  asked and a mark for every step (done, failed, fixed, stopped). Tap one,
  or use the arrow keys, to see the town as it stood then.
- **Set up GitHub safely.** The archive's card checks that the project is a
  git repository, that .gitignore keeps secret files and dependencies out,
  that there is a README, a GitHub repository and a push, says why each
  matters, and gives a request to copy into Claude Code for whatever is
  missing. Sidecar never runs it itself.
- **The project as it stands.** When a session starts, Sidecar looks over
  the project folder once so the town shows what is already there. It reads
  file and folder names only, plus package.json, requirements.txt,
  pyproject.toml, .gitignore and the git remote; it never opens .env or any
  other file, skips node_modules, build output and ignored paths, and stops
  at 5000 files.
- **Less motion.** Settings has a Motion choice: follow your computer, less
  motion (each scene shown finished at once) or full motion.

- **A first look, before your first session.** With no sessions yet, the
  Stage plays a sample session, clearly marked SAMPLE, with a line on how to
  start, in the town. It runs in the browser only and costs nothing, and a
  trip to another tab picks it up where it was.
- **AI recaps replace step-by-step explanations.** When Claude finishes a
  turn, one short request writes a plain summary of it, what it means for
  your app, and any decisions and terms worth knowing, shown on the Where
  things stand card. It used to be a request every few seconds while Claude
  worked. On the sample sessions in `bench/explainer` that is 5 requests
  instead of 9 and about 75% fewer tokens than the per-step explainer, even
  after it learned to skip and trim steps, and a long turn costs no more
  than a short one. Explanations already stored still show on older steps.
  Secrets are scrubbed before anything is shortened, a recap that can't
  finish says so instead of waiting forever, and a turn that ended while
  recaps were paused, or before Sidecar found the claude command, gets its
  recap when they can run. When Claude goes on with a turn, its recap stays
  until a new one replaces it and reads "So far", without its old request;
  a recap that fails or can't run never takes the place of a good one. A
  long turn's request keeps its newest failures and their output, a message
  you queued never makes Sidecar recap the wrong turn, decisions are not
  listed twice, and errors name recaps, not explanations.
- **Where things stand.** The Stage opens with a card that sums up the last
  thing you asked: how it ended, the parts made or changed, building blocks
  added and whether the checks pass. When a dev server is up there is an
  "Open your app" button, and when a failure is still in the way, a request
  to copy into Claude Code, shown once rather than again on the failed
  step's card. It reads "So far" while Claude works. The button keeps an
  https dev server's https, stays while the server is up even when another
  command such as `npm run build` fails, and goes when the server fails or
  its own background command is stopped (by any of Claude Code's tool
  names). A turn that only edited files like README.md says "Done.", not
  that nothing was changed, and a turn that ran no checks reports the last
  ones, as the status light does.
- **The steps read as a story.** The step drawer groups steps under each
  thing you asked, with how it ended (done, done after a fix, needs a fix,
  stopped early), and a chapter never says needs a fix while the stage says
  the last checks passed. Runs of reading fold into one line like "Read 3
  files, searched once", repeat changes to a file into "Changed page.tsx 3
  times", and a check run that fixed an earlier failure is marked FIXED, even
  when Claude spells it another way (after `cd app &&`, chained with lint, or
  `npm run test` for `npm test`). A run you stopped never counts as a failure
  or a fix. Moving to a step inside a fold you closed opens it again.
- **What you're building.** The Whiteboard tab shows a map of the project
  from what Claude has looked at and changed: pages and screens, behind the
  scenes, your data (with table names), outside services, secret settings,
  checks, helpers and building blocks. Each part says whether Claude looked
  at it, made or changed it, or it needs a fix, and a tap lists its files
  and the steps that touched it, and the part Claude is working on right now
  says so while Claude works. Table names keep their casing (OrderItem reads
  Order item) and skip a schema (public.orders reads Orders). Requirement
  files, editable folders and local paths are not counted as packages,
  `pnpm add -w zod` still names zod, and a command that names two env files
  records both. The stage uses the same names: the service reads STRIPE, the
  database ORDERS, the packages how many were added (a failed install is
  not).
- **The stage says how things stand, in plain words.** The frame shows a
  status light (all good, needs a fix, needs you, working), how many files
  Claude has made, and whether the last checks passed. The light reads needs
  you whenever the banner does: while Claude waits for permission or for
  your next message. A command you stop yourself, like a dev server closed
  with Ctrl-C, is not counted as a failure. Step cards say what a step is
  (looking, new file, checks, checkpoint) instead of the tool and its
  command, which stays under "Show technical". The pane and status line
  inside Claude Code lead with the same words, followed by the command or
  file.
- **Claude is waiting for you.** When Claude Code asks for permission, the
  workstation shows a banner with Claude's own words and says to answer in the
  Claude Code window. The tab title starts with "(waiting)", the session picker
  marks the session, and the stage reads NEEDS YOU, then DONE once Claude's turn
  ends. Older databases gain the new session columns on open.
- **A next step for every failure.** A failed step now shows "What to do
  next": a request to copy into Claude Code (the AI recap's suggestion when
  its turn has one, else a plain one naming the step), and a reminder that
  Esc twice or /rewind undoes Claude's changes.
- **New sessions are offered.** When a Claude Code session starts while you are
  watching another one, a banner names its project with a button to switch.
- **Clear offline state.** When the workstation loses its server for more than
  a few seconds, a banner says so, explains how Sidecar comes back, and offers
  to try again now. The last steps stay on screen and the stage reads OFFLINE.
- **A logo, and a drive-in.** Sidecar has a mark: a pixel robot waving from the
  driver's seat of a yellow cab. It sits in the workstation header, the browser
  tab, the kit gallery and the README. When the workstation opens, the cab
  drives across the page once per tab. Any key or click skips it, and it never
  plays when the system asks for reduced motion. Add `?intro=1` to the address
  to see it again.

### Changed

- **Wide screens are used.** The workstation fills the window with 8px
  gutters instead of stopping at 1440px. The Stage is laid out with the
  town filling it, cards on the right and the timeline along the bottom.

- **Read-only commands look like reading.** `ls`, `cat`, `grep`, `find`,
  `git status` and similar show the bookshelf scene with a plain caption
  instead of "Running a command".

### Fixed

- Stripe secret keys (`sk_live_`, `sk_test_`, `rk_`) and webhook secrets
  (`whsec_`) are scrubbed wherever they appear. Before, they were caught only
  in an `ENV=value` line, so one printed in an error message could reach the
  database and the model.
- The stage keeps up with Claude. It used to fall up to about three scenes
  (some 11 seconds) behind while still reading LIVE, and could show DONE on
  an older step. Now at most one scene waits, and when Claude stops or needs
  you the stage jumps to the newest step.
- Long command output keeps its end, where test summaries and the last error
  are, instead of being cut after the first 1,000 characters.
- `cat app.test.ts` and `grep vitest` no longer show the test scene.
- Chained commands show the scene of the part that matters:
  `git add -A && git commit` is a checkpoint, not "Running a command", and
  `cd app && npm install stripe` is an install. Words inside a commit
  message, an echo or a folder name (like "test" or "vercel") no longer
  pick the scene. Only a real test runner shows the checking scene, so
  `npx playwright install` and `tsc -p tsconfig.test.json` don't, and quoted
  package names (`pip install "django>=4"`) show up in the install caption.
  The contents of a heredoc or a `$( )` don't pick the scene either. Test
  runs from .NET, Gradle, Maven, Elixir, Swift, Flutter, Rails and Laravel
  count, and `vercel env pull` or `vercel link` is no longer a deploy.
- The project scan never reads a file through a symlink, so a repo holding
  `requirements.txt -> ~/.ssh/id_ed25519` can't make Sidecar open the key.
- A session started inside a repo (say in `packages/web`) finds the repo,
  its remote and the root `.gitignore`. Git worktrees and submodules read
  the right config, so the checklist no longer asks you to create a remote
  you already have, and a submodule's URL is never taken for the project's.
- The scan skips folders above your home folder (`/Users`, `/home`) and
  tool caches like `Pods`, `vendor`, `.gradle` and `.dart_tool` in projects
  without a `.gitignore`. A `pyproject.toml` dependency with an environment
  marker (`"tomli; python_version < '3.11'"`) no longer empties the list.

## [0.1.0] - 2026-10-15

### Changed

- **Lighter polling.** Sidecar inside Claude Code only downloads steps when
  they change, slows down while the server is away, and keeps working when
  only the explanation service fails.
- **Drafting-instrument design.** The whole interface is redrawn as a technical
  drawing: steps are index cards in a file drawer with numbered tabs, apps and
  services are isometric blocks, and progress, tokens and time sit on
  instrument dials and a readout panel. Light and dark themes follow the OS,
  with a toggle to force either. The cartoon characters are gone, replaced by
  a pointing hand and drawn tools. Decisions are spec cards, the glossary is a
  card catalog and settings use rotary selectors. Scene descriptions, stored
  sessions and the API are unchanged, so earlier sessions replay as before.

### Added

- **Marketplace install.** Tagged releases publish a ready-built plugin to the
  `release` branch, which the marketplace entry installs. Browser tests and
  linting run in CI.
- **Sidecar inside Claude Code.** A status line with the current step, a
  band above the prompt with the latest plain explanation, toasts for test
  results, new connections and deploys, and a `/sidecar` pane drawn in the
  drafting-instrument style: the scene on Claude Code Desktop, box-drawing
  cards in the terminal. `/sidecar off` quiets the band and toasts for a
  session. Capture still runs through the classic hooks, so nothing about
  how steps are recorded changes.
- **Plain-English explanations.** Each finished step gets one or two everyday
  sentences, a "why it matters" line and a glossary term. Steps are explained
  in batches with Claude Haiku 5.5 through the Anthropic API, or through your
  installed `claude` command when no API key is set. Secrets are scrubbed
  before anything is sent, and model text is only ever shown as plain text.
- **Decisions and Glossary tabs.** Architecture choices Claude makes are
  recorded with the alternatives and the reason. The terms from a session are
  collected and defined in one line each.
- **Settings.** Explanations off, quick (Haiku) or detailed (Sonnet), a running
  token counter, and buttons to delete one session or all of them. Repeated
  failures pause explanations with a banner that says why and a "Try again"
  button. `SIDECAR_EXPLAINER=off` turns them off entirely.
- **Animated stage.** Every step plays as a scene on a persistent
  town: places appear the first time they are used, and Your App grows with
  the files created. Bursts of steps never leave the stage more than a few
  scenes behind, and reduced-motion settings show still frames.
- **Replay.** Scrub through any recorded session and play it back.
- **Kit gallery** at `#/kit`, previewing every token, primitive, component and scene in light and dark.
- **Live step feed.** Claude Code hooks feed a local server that pairs tool
  calls into steps and captions them with fast, free rules. A browser
  workstation at `http://localhost:7377` shows them live, across several
  sessions at once.
