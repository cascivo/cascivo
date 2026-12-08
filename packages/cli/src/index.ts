import { createRequire } from 'node:module'
import { argv } from 'node:process'
import { pathToFileURL } from 'node:url'
import { add } from './commands/add.js'
import { runDoctor } from './commands/doctor.js'
import { generate } from './commands/generate.js'
import { init } from './commands/init.js'
import { list } from './commands/list.js'
import { registryBuild } from './commands/registry.js'
import { search } from './commands/search.js'
import { theme } from './commands/theme.js'
import { update } from './commands/update.js'
import { view } from './commands/view.js'
import { loadConfig, THEMES } from './utils/config.js'
import { flagValue, positionalArgs, resolvePackageManagerFlag } from './utils/args.js'
import { COMMAND_FLAGS, unknownFlagMessage, unknownFlags } from './utils/flags.js'
import { warnIfNoPackageJson } from './utils/project.js'

// Read at runtime: this file lives one level below the package root both in
// src/ (dev, tests) and in dist/ (published bundle), so ../package.json is
// always the cascivo package manifest.
export const VERSION: string = (
  createRequire(import.meta.url)('../package.json') as { version: string }
).version

export type { CascadeConfig, ThemeName } from './utils/config.js'

const HELP = `cascivo ${VERSION} — the CSS-native, signal-driven, AI-first design system

Usage: cascivo <command> [options]

Commands:
  create [name]            Scaffold a new ready-to-run app (shell + nav + theme)
                           (--template <spec>: start from a marketplace template)
  app add page "<title>"   Add a page to the app (--block <name>); app add example <name>,
                           app upgrade: change an app the way create would have made it
  init                     Set up cascivo in the current project
  add <component...>       Add components or a template to your project
  list [--installed]       List available components (--json: machine-readable)
  update <component>       Update an installed component (--check: list outdated)
  search <query>           Search components across registries
  view <spec>              View a component before installing
  theme <add|create>       Install a first-party theme, or build a custom one from /create
  eject <component>        Eject specific tokens into a scoped local override file
  generate <config.json>   Generate TSX from a ViewConfig JSON file
  doctor [--ci]            Check components for rule violations
  audit --ai <paths...>    Audit AI-generated code against the cascivo contract
  design <subcommand>      Plan a page from a brief and audit the rendered result
                           (check | see | plan | init | theme; needs @cascivo/design)
  mcp init                 Add the cascivo MCP server to your agent's config
  registry build           Build a static registry from a cascivo-registry.json file
  template init <name>     Scaffold a new template (source + manifest + registry entry)
  email lint <file...>     Check rendered email HTML for client support and dead links

Run "cascivo <command> --help" for details.`

const THEME_LIST = THEMES.join(' | ')

const COMMAND_HELP: Record<string, string> = {
  app: `Usage: cascivo app add page "<title>" [options]
       cascivo app add example <name>
       cascivo app upgrade

Change an app made by \`cascivo create\` through its cascivo.app.json: add a page, add a
cloudflare example, or regenerate it with this CLI's templates. The app is generated before and
after the change, and each file that changes is merged three ways: files you have not touched
are replaced, your edits are kept, and a clash gets conflict markers (the command then exits
non-zero). The original files are rebuilt with the CLI version recorded in cascivo.app.json.

Options:
  --block <name>            The registry block a new page renders (default: a page to build out)`,
  mcp: `Usage: cascivo mcp init [options]

Add the cascivo MCP server (npx -y @cascivo/mcp) to your coding agent's project config.
Other servers in the file are kept; an existing cascivo entry is left as it is.

Options:
  --client <name>           claude (default, .mcp.json) | cursor (.cursor/mcp.json)
                            | vscode (.vscode/mcp.json)
  --dry-run                 Print the file instead of writing it

Examples:
  npx cascivo mcp init
  npx cascivo mcp init --client cursor`,
  email: `Usage: cascivo email lint <file...> [options]

Check rendered email HTML against the Can I email support matrix — the same
conformance lint @cascivo/email exposes as \`lint()\`, with the setup done for you —
and for links that go nowhere (\`checkLinks()\`): empty, \`#\`, relative, an
unreplaced {{merge tag}}, or a placeholder domain such as example.com.

It lints rendered HTML, not templates: render in your own build and pass the
output, or pipe it in.

Arguments:
  <file...>                 One or more rendered .html files, or \`-\` for stdin

Options:
  --data <file>             Use a local copy of the matrix instead of fetching
  --refresh                 Re-fetch the matrix even if the cache is fresh
  --no-allowlist            Report findings CASCIVO_ALLOW waives, too
  --check-links             Also request every http(s) URL; one answering 4xx/5xx,
                            or not at all within 10s, fails the command

The matrix is fetched from https://www.caniemail.com/api/data.json and cached for
a day. It is not bundled with @cascivo/email because it is ~483 KB of test data.

Exits non-zero when a floor client genuinely cannot support something, or a link
cannot work. A caveat (partial support, a localhost or http: link) is worth knowing
about and never fails the command.

Examples:
  cascivo email lint dist/emails/*.html
  node render.js | cascivo email lint -
  cascivo email lint dist/welcome.html --data caniemail.json
  cascivo email lint dist/emails/*.html --check-links`,

  create: `Usage: cascivo create [name] [options]

Scaffold a new ready-to-run app, pre-wired with the cascivo app shell, side
navigation, header, and a theme.

Options:
  --framework <name>        react-vite (default), astro, or cloudflare (a client app and
                            its API, deployed as one Cloudflare Worker)
  --runtime <name>          preact (default) or react — for --framework cloudflare
  --example <name>          board — a multiplayer page on a Durable Object (cloudflare only)
                            agent — an AI assistant that answers with UI (cloudflare, React)
                            notes — a local-first page that keeps edits offline (cloudflare)
                            import — a CSV import on a Workflow, with live progress (cloudflare)
                            files — uploads into R2 with progress and image previews (cloudflare)
                            export — a report page downloadable as PDF/PNG via Browser Run (cloudflare)
                            usage — API usage charts from Workers Analytics Engine (cloudflare)
                            crud — a D1 table behind DataTable's server mode (cloudflare)
                            live — an ops dashboard fed by a Queue, updating every second (cloudflare)
                            voice — a voice assistant: Workers AI speech in and out (cloudflare)
                            publish — publish views as pages, validated and stored in D1 (cloudflare)
                            webhooks — signed GitHub deliveries, stored once, shown live (cloudflare)
                            digest — the report as a PDF, emailed weekly on a Cron Trigger (cloudflare)
                            search — help articles searched by meaning: Vectorize + Workers AI (cloudflare)
                            checkout — sell a product with Stripe Checkout; orders and receipts (cloudflare)
                            newsletter — double opt-in sign-up, issues sent through Amazon SES (cloudflare)
                            social — post to Bluesky, Mastodon, LinkedIn, Threads and Buffer, now or
                            scheduled, with images (cloudflare)
  --auth access             Refuse every Worker request Cloudflare Access did not let
                            through (cloudflare only)
  --auth email              Accounts with emailed sign-in links; every API write needs a
                            signed-in user (cloudflare only)
  --auth oauth              Accounts with GitHub, Google and LinkedIn sign-in; every API
                            write needs a signed-in user (cloudflare only).
                            --auth email,oauth: both
  --template <spec>         Start from a marketplace template (@ns/name or owner/repo/name)
  --from <file>             Compile a blueprint (cascivo.app.json): name, framework, theme,
                            pages [{ title, block? }], runtime, examples, auth. Each page
                            renders its registry block. Replaces the other options.
  --workspace               Put the app in a pnpm workspace: apps/web, packages/ui for your own
                            components, Vite+ running every package's scripts, CI, a smoke test
  --theme <name>            Theme to install (${THEME_LIST})
  --sections "<a, b>"       Comma-separated nav section labels (one component each)
  --package-manager <pm>    Package manager for README/next-steps (alias --pm; default: auto-detect)
  --yes, -y                 Accept defaults, never prompt`,
  init: `Usage: cascivo init [options]

Set up cascivo in the current project: writes cascivo.config.ts and installs the
runtime dependencies (@cascivo/core, @cascivo/tokens, @cascivo/themes, the
@preact/signals-react peer) plus cascivo as a dev dependency for the config's types.

Options:
  --theme <name>            Theme to configure (${THEME_LIST})
  --package-manager <pm>    Force pnpm | yarn | npm | bun (alias --pm; default: auto-detect)
  --no-install              Write files only; print the install commands to run yourself
  --yes, -y                 Accept defaults, never prompt (implied when stdin is not a TTY)`,
  add: `Usage: cascivo add <component...> [options]

Copy component source (TSX + CSS module) from the registry into your project,
resolving component dependencies. Also installs templates (@ns/name) and
third-party components (owner/repo/name).

Options:
  --dry-run                 Show what would be written without writing
  --package-manager <pm>    Force pnpm | yarn | npm | bun (alias --pm; default: auto-detect)
  --no-install              Don't install npm-distributed entries or deps; print the commands instead
  --yes, -y                 Skip confirmation prompts`,
  list: `Usage: cascivo list [options]

List components available in the configured registry. The registry is cached
for 10 minutes (then revalidated) in $CASCIVO_CACHE_DIR, else
$XDG_CACHE_HOME/cascivo, else ~/.cache/cascivo.

Options:
  --installed  Only list components already installed in this project
  --json       Print the rows as a JSON array instead of a table`,
  update: `Usage: cascivo update <component> [options]
       cascivo update --check

Update an installed component to the current registry version. --check lists
every outdated component without writing.

Options:
  --check    List outdated components without writing
  --yes, -y  Skip confirmation prompts`,
  search: `Usage: cascivo search <query> [options]

Search components across the configured registries. The registry index is
cached like \`cascivo list\`.

Options:
  --registry <@ns>  Restrict the search to one registry namespace
  --json            Print the results as a JSON array`,
  view: `Usage: cascivo view <spec>

Preview a component or template (files, dependencies, description) before
installing. <spec> is a bare name, @ns/name, or owner/repo/name. Responses are
cached like \`cascivo list\`.`,
  theme: `Usage: cascivo theme add <name>
       cascivo theme create <name> --from <hash> [--out <path>]

add     Install @cascivo/themes and print the import + data-theme wiring.
create  Turn a theme-builder config into an owned <name>.theme.css. Get <hash>
        from https://cascivo.com/create ("Copy CLI command"). --dry-run prints
        the CSS without writing.

Themes: ${THEME_LIST}`,
  eject: `Usage: cascivo eject <component> [options]

Eject specific tokens into a scoped local override file so you can restyle a
component without forking it.

Options:
  --tokens <a,b>  Comma-separated token names to eject (default: all)
  --scope <sel>   CSS selector the overrides are scoped to
  --out <file>    Output file path
  --dry-run       Print the override file without writing`,
  generate: `Usage: cascivo generate <config.json> [options]

Generate TSX from a ViewConfig JSON file (see the MCP scaffold_view tool).

Options:
  --out <file>            Output file (default: <config>.tsx beside the input)
  --components-dir <dir>  Components import base (default: ./src/components/ui)
  --from <package>        Import every component from one package instead, e.g. @cascivo/react`,
  doctor: `Usage: cascivo doctor [options]

Check components in this repo for cascivo rule violations (banned React hooks,
hardcoded strings, missing @cascivo/react exports). In an adopter project (one
with a cascivo.config), also verifies the runtime dependencies copied source
needs — @cascivo/core, @cascivo/tokens, @cascivo/themes, and the
@preact/signals-react peer — are declared in package.json.

Options:
  --ci     Exit non-zero when violations or missing runtime deps are found
  --drift  Compare installed components against the registry (copy-paste drift)`,
  audit: `Usage: cascivo audit --ai <paths...> [options]

Audit AI-generated code against the cascivo contract: hard-coded values that
should be tokens, invented props, missing required props, raw strings where
i18n is expected.

Options:
  --fix              Rewrite unambiguous CSS literals to their token equivalents
  --json             Machine-readable output
  --level <name>     Minimum finding level to report (error | warn; default error)
  --contract <path>  Use this audit-contract.json instead of the bundled one
  --verbose          Report which contract source was used`,
  design: `Usage: cascivo design check <url|path> [--json] [--max N] [--design <path>] [--storage-state <file>]
       cascivo design see <url|path> [--width N] [--out file.png] [--storage-state <file>]
       cascivo design plan "<brief>" [--format cv|view] [--json]
       cascivo design init [--theme <name>] [--force] [direction flags]
       cascivo design theme --seed <hex> [--mode light|dark] [--name <name>]
       cascivo design skill [--dir <skills-dir>] [--force]

Deterministic UI planning and auditing for AI agents, from @cascivo/design (install it
in the project first). The same input gives the same output; no model is involved.

  check   Audit a rendered page (a URL or an HTML file). Needs playwright.
  see     Print a text digest of a screenshot of the page. Needs playwright.
  plan    Turn a brief into a page plan: archetype, slots, components, unmatched words.
  init    Write a DESIGN.md (tokens of one theme, then rules). Keeps an existing file.
  theme   Derive a theme from one seed colour and print its CSS.
  skill   Write the cascivo-design agent skill to .claude/skills/ (offline, version-matched).

Options:
  --json         Machine-readable output (check, plan)
  --max <n>      check: report at most this many findings
  --width <n>    see: viewport width in CSS pixels
  --format <f>   plan: cv (.cv text) | view (ViewConfig JSON)
  --dir <path>   skill: the skills directory to write into (default .claude/skills)
  --seed <hex>   theme: the seed colour, e.g. "#0079bf"
  --storage-state <f>  check, see: a Playwright storageState JSON (cookies + localStorage) loaded
                 into the browser, to audit a page behind a login. Keep it out of git
                 (docs/USING-CASCIVO-DESIGN.md shows how to create it).
  --design <p>   check: the project's DESIGN.md; its front-matter tokens count as on-scale
                 (default ./DESIGN.md when present). Custom properties on :root always count.

Direction flags (init): write a chosen look into DESIGN.md and print the :root block for it.
  --accent, --primary, --background, --surface, --text <colour>   hex or functional CSS colour
  --font-display <stack>   font stack for display and headings
  --font-body <stack>      font stack for everything else
  --signature "<text>"     the one signature element, in a sentence
  --composition "<text>"   the one composition move (the layout default it breaks), in a sentence`,
  registry: `Usage: cascivo registry build [options]

Build a static registry (registry.json + file payloads) from a
cascivo-registry.json manifest, ready to host on any static file server.

Options:
  --in <file>  The registry manifest (default cascivo-registry.json, else the
               legacy cascade-registry.json)
  --out <dir>  Output directory (default public/r)`,
  template: `Usage: cascivo template init <name> [options]

Scaffold a new template: source, manifest, and registry entry.

Options:
  --category <name>    Template category (e.g. dashboard)
  --framework <name>   Target framework (default react-vite)
  --components <a,b>   Registry components the template composes
  --repo <owner/repo>  Repository the template will be hosted in`,
  tokens: `Usage: cascivo tokens import <file>

Not implemented yet: reserved for importing W3C design-tokens JSON as cascivo
token overrides. It exits non-zero and changes nothing.`,
}

export async function run(args: string[]): Promise<void> {
  const [command, ...rest] = args

  // Per-command help must short-circuit BEFORE any prompt, fetch, or install:
  // "cascivo add --help" must never try to install a component named --help.
  if (command !== undefined && (rest.includes('--help') || rest.includes('-h'))) {
    const commandHelp = COMMAND_HELP[command]
    if (commandHelp !== undefined) {
      console.log(commandHelp)
      return
    }
  }

  const usageError = checkUsage(command, rest)
  if (usageError !== null) {
    console.error(usageError)
    process.exitCode = 1
    return
  }

  switch (command) {
    case 'create':
      // Lazy, like the other commands: its scaffold templates are most of the CLI's size.
      const { create } = await import('./commands/create.js')
      await create(rest)
      break
    case 'app': {
      const { app } = await import('./commands/app.js')
      await app(rest)
      break
    }
    case 'init':
      await init(rest)
      break
    case 'add': {
      const pmFlag = resolvePackageManagerFlag(rest)
      if ('error' in pmFlag) {
        console.error(pmFlag.error)
        process.exitCode = 1
        break
      }
      warnIfNoPackageJson(process.cwd(), 'add')
      await add(positionalArgs(rest, ['pm', 'package-manager']), await loadConfig(), {
        dryRun: rest.includes('--dry-run'),
        yes: rest.includes('--yes') || rest.includes('-y'),
        noInstall: rest.includes('--no-install'),
        ...(pmFlag.pm ? { pm: pmFlag.pm } : {}),
      })
      break
    }
    case 'list':
      await list(await loadConfig(), {
        installed: rest.includes('--installed'),
        json: rest.includes('--json'),
      })
      break
    case 'update':
      await update(positionalArgs(rest)[0], await loadConfig(), {
        check: rest.includes('--check'),
        yes: rest.includes('--yes') || rest.includes('-y'),
      })
      break
    case 'search':
      await search(rest, await loadConfig())
      break
    case 'view':
      await view(rest, await loadConfig())
      break
    case 'theme':
      await theme(rest)
      break
    case 'eject': {
      const { eject } = await import('./commands/eject.js')
      const flag = (key: string): string | undefined => {
        const eq = rest.find((r) => r.startsWith(`--${key}=`))
        if (eq) return eq.slice(key.length + 3)
        const idx = rest.indexOf(`--${key}`)
        const next = idx !== -1 ? rest[idx + 1] : undefined
        // Ignore a following token that is itself a flag (e.g. `--tokens --dry-run`).
        return next && !next.startsWith('--') ? next : undefined
      }
      const tokensArg = flag('tokens')
      await eject(rest, await loadConfig(), {
        ...(tokensArg
          ? {
              tokens: tokensArg
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean),
            }
          : {}),
        ...(flag('scope') ? { scope: flag('scope')! } : {}),
        ...(flag('out') ? { out: flag('out')! } : {}),
        dryRun: rest.includes('--dry-run'),
      })
      break
    }
    case 'generate':
      await generate(rest, await loadConfig())
      break
    case 'registry':
      if (rest[0] === 'build') {
        await registryBuild(rest.slice(1))
      } else {
        console.error(
          `Unknown registry subcommand: ${rest[0] ?? '(none)'}. Did you mean "cascivo registry build"?`,
        )
        process.exitCode = 1
      }
      break
    case 'template':
      if (rest[0] === 'init') {
        const { templateInit } = await import('./commands/template-init.js')
        await templateInit(rest.slice(1))
      } else {
        console.error(
          `Unknown template subcommand: ${rest[0] ?? '(none)'}. Did you mean "cascivo template init <name>"?`,
        )
        process.exitCode = 1
      }
      break
    case 'doctor': {
      const ci = rest.includes('--ci')
      const drift = rest.includes('--drift')
      if (drift) {
        // `--drift` keeps its meaning: drift ONLY.
        const { runDoctorDrift } = await import('./commands/drift.js')
        await runDoctorDrift(await loadConfig())
      } else {
        const cwd = process.cwd()
        const result = await runDoctor(cwd)
        const {
          checkDuplicateCore,
          checkFormatterIgnore,
          checkProjectDependencies,
          checkSignalsCompat,
          checkSsrConfig,
          detectInstallPath,
        } = await import('./commands/doctor.js')
        // Gate on evidence of *any* cascivo install, not on a `cascivo.config.*` file. The
        // config gate mislabelled every prebuilt-path app as copy-paste (the scaffolder wrote
        // one unconditionally), and would now skip them entirely since it no longer does.
        const adopter = detectInstallPath(cwd) !== 'unknown'
        const deps = adopter ? checkProjectDependencies(cwd) : []
        const missingRequired = deps.filter((d) => d.required)
        const signalsCompat = adopter ? await checkSignalsCompat(cwd) : null
        const signalsError = signalsCompat?.severity === 'error'
        const ssrHint = adopter ? checkSsrConfig(cwd) : null
        const duplicateCore = adopter ? await checkDuplicateCore(cwd) : null
        const formatterHint = adopter
          ? checkFormatterIgnore(cwd, (await loadConfig()).outputDir)
          : null

        // Run the drift check as part of the DEFAULT invocation. These used to be disjoint
        // branches, so `cascivo doctor` printed "No violations found." on a project where
        // `cascivo doctor --drift` reported five real issues. A clean report from a run that
        // never looked is worse than no report.
        const { runDoctorDrift } = await import('./commands/drift.js')
        const driftOutcome = adopter
          ? await runDoctorDrift(await loadConfig(), cwd)
          : { ran: false, reason: 'no cascivo install detected', issues: 0 }

        if (
          result.passed &&
          deps.length === 0 &&
          signalsCompat === null &&
          ssrHint === null &&
          duplicateCore === null &&
          formatterHint === null &&
          driftOutcome.issues === 0
        ) {
          // Never an unqualified "clean" when part of the check could not run.
          console.log(
            driftOutcome.ran
              ? 'No violations found.'
              : `No violations found (drift: not checked — ${driftOutcome.reason}).`,
          )
        } else {
          for (const v of result.violations) {
            console.error(`[${v.rule}] ${v.detail}\n  ${v.file}`)
          }
          for (const d of missingRequired) {
            // A forbidden dependency needs the opposite advice from a missing one. Sharing
            // the "install it" template told prebuilt-path adopters to install the very
            // packages the message was asking them to remove.
            console.error(
              d.kind === 'forbidden'
                ? `[forbidden-dependency] ${d.package} must not be a direct dependency here. Remove it — ${d.hint}`
                : `[missing-dependency] ${d.package} is not in package.json. Install: ${d.hint}`,
            )
          }
          if (signalsCompat) {
            const tag = signalsError ? 'signals-incompatible' : 'signals-outdated'
            const log = signalsError ? console.error : console.log
            log(`[${tag}] ${signalsCompat.detail} Upgrade: ${signalsCompat.hint}`)
          }
          if (ssrHint) {
            console.log(`[ssr-config] ${ssrHint}`)
          }
          if (formatterHint) {
            console.log(`[formatter-drift] ${formatterHint}`)
          }
          if (duplicateCore) {
            console.error(
              `[duplicate-core] More than one @cascivo/core is installed ` +
                `(root: ${duplicateCore.root ?? 'none'}; ${duplicateCore.nested.join('; ')}). ` +
                duplicateCore.hint,
            )
          }
          for (const d of deps.filter((x) => !x.required)) {
            console.log(
              `[optional] ${d.package} is not installed; add it when a component or chart needs it: ${d.hint}`,
            )
          }
          if (
            ci &&
            (result.violations.length > 0 ||
              missingRequired.length > 0 ||
              signalsError ||
              duplicateCore !== null ||
              driftOutcome.issues > 0)
          ) {
            process.exitCode = 1
          }
        }
      }
      break
    }
    case 'mcp': {
      const { mcp } = await import('./commands/mcp.js')
      await mcp(rest)
      break
    }
    case 'audit': {
      const { audit } = await import('./commands/audit.js')
      await audit(rest, await loadConfig())
      break
    }
    case 'design': {
      const { design } = await import('./commands/design.js')
      await design(rest)
      break
    }
    case 'email': {
      const { email } = await import('./commands/email.js')
      await email(rest)
      break
    }
    case 'tokens':
      if (rest[0] === 'import') {
        const { tokensImport } = await import('./commands/tokens.js')
        await tokensImport(rest.slice(1))
      } else {
        console.error(`Unknown tokens subcommand: ${rest[0] ?? '(none)'}`)
        process.exitCode = 1
      }
      break
    case undefined:
    case '--help':
    case '-h':
    case 'help':
      console.log(HELP)
      break
    case '--version':
    case '-v':
      console.log(VERSION)
      break
    default:
      console.error(`Unknown command: ${command}\n`)
      console.log(HELP)
      process.exitCode = 1
  }
}

/**
 * Argument errors the dispatcher can see before any command runs: an option the command does
 * not take, a `--theme` that is not a theme, a missing required argument. Each used to be
 * ignored or printed with exit code 0, so a script or an agent read a failed run as success.
 */
export function checkUsage(command: string | undefined, rest: string[]): string | null {
  if (command === undefined) return null
  const spec = COMMAND_FLAGS[command]
  if (spec !== undefined) {
    const [bad] = unknownFlags(rest, spec)
    if (bad !== undefined) return unknownFlagMessage(command, bad, spec)
  }

  if ((command === 'create' || command === 'init') && rest.some((r) => /^--theme(=|$)/.test(r))) {
    const theme = flagValue(rest, 'theme')
    if (theme === undefined) return `--theme needs a value: ${THEMES.join(', ')}.`
    if (!(THEMES as readonly string[]).includes(theme.toLowerCase())) {
      return `Unknown theme "${theme}". Available: ${THEMES.join(', ')}.`
    }
  }

  switch (command) {
    case 'add':
      return positionalArgs(rest, ['pm', 'package-manager']).length === 0
        ? 'Usage: cascivo add <component...> [options]  (run "cascivo list" to see components)'
        : null
    case 'update':
      return positionalArgs(rest).length === 0 && !rest.includes('--check')
        ? 'Usage: cascivo update <component> [options]\n       cascivo update --check'
        : null
    case 'audit':
      return rest.includes('--ai') ? null : (COMMAND_HELP['audit'] ?? null)
    default:
      return null
  }
}

const isMain = argv[1] !== undefined && import.meta.url === pathToFileURL(argv[1]).href

if (isMain) {
  run(argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
