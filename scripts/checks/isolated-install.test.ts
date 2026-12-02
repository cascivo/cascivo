/**
 * Isolated-install canary — type-check cascivo the way an adopter installs it.
 *
 * This is the Mechanism-E fixture (see `docs/internal/feedback/README.md`). Every other
 * guard in this repo runs *inside the monorepo*, where `@types/react` is hoisted to the
 * root, so no guard has ever type-checked cascivo the way an adopter receives it: packed
 * tarballs, a workspace, pnpm's strict non-hoisting layout.
 *
 * It exists because of the 2026-07-28 C1 report — an adopter measured 18 errors from a
 * ~90-line file using ten components, with `children`, `className`, `style`, `onClick` and
 * every `aria-*` prop missing from every component, and fixed it with a
 * `publicHoistPattern` for `@types/react`.
 *
 * ✅ **C1 IS REPRODUCED, and the `@types/react` peer is the fix.** The missing configuration
 * — which two earlier plans looked for and did not find — is **`hoist: false`**.
 *
 * pnpm's default layout is not as strict as it looks: it builds a hidden hoisted directory
 * at `node_modules/.pnpm/node_modules/` holding every transitive package, and that directory
 * sits on TypeScript's upward walk from a cascivo `.d.ts`'s real path. React's types are
 * therefore reachable from inside cascivo whether or not cascivo declares them. **That is
 * why the first version of this fixture passed with the peer removed and concluded C1 did
 * not reproduce** — a fixture that passed for the wrong reason, which is the failure mode
 * this whole directory documents.
 *
 * With `hoist: false` the hidden directory is gone and the peer is the only thing putting
 * React's types on cascivo's resolution path. Measured, both arms:
 *
 *   peer present → `.pnpm/@cascivo+react@X/node_modules/` contains `@types` → 0 errors
 *   peer removed → it does not → `Property 'children' does not exist on type 'CardProps'`,
 *                  and the same for CardHeader/CardTitle/CardContent/CardFooter/…
 *
 * That is the 2026-07-28 report verbatim. The reporter's own fix — a `publicHoistPattern`
 * for `@types/react` — is the sibling setting: it puts the package back on the resolution
 * path by hand, which is exactly what the declared peer now does automatically.
 *
 * ⚠ The setting lives in `pnpm-workspace.yaml`, not `.npmrc`: pnpm 11 reads `hoist` from the
 * workspace manifest and silently ignores it in `.npmrc`. Setting it in the wrong place is
 * how this fixture briefly "had hoisting off" while the hidden directory was still fully
 * populated — caught only by the non-vacuity assertion below.
 *
 * What this fixture DOES prove, which nothing else did: the published tarballs install and
 * type-check in a strict, non-hoisted workspace under `strict: true` with lib checking ON.
 *
 * `skipLibCheck: false` is the point. `true` is the default in cascivo's own docs and in
 * every framework preset, and it is what suppressed the diagnostic that would have named
 * the cause. This fixture is the one place in the repo that must turn it off.
 *
 * Cost: a pack + install, roughly 60–90s. It belongs in the CI release/nightly tier next to
 * `cold-adopter:check` and `pack:check`, not in `pnpm ready`.
 *
 * Run: `pnpm isolated:check` (requires a prior `pnpm build`; skips cleanly without one).
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** Packages the app under test installs. */
const PACKAGES = [
  'react',
  'core',
  'themes',
  'tokens',
  'i18n',
  'storage',
  'data',
  'app',
  'icons',
  'charts',
  'email',
  'text',
  'render',
  'css',
  'elements',
  'solid',
  'design',
]

/**
 * Only these build to `dist/`. `@cascivo/themes` and `@cascivo/tokens` are CSS-only and
 * publish `src/` directly, so requiring a dist for them would make this fixture skip
 * forever — silently, which is the failure mode a canary must never have.
 */
const NEEDS_DIST = [
  'react',
  'core',
  'i18n',
  'storage',
  'data',
  'app',
  'icons',
  'charts',
  'email',
  'text',
  'render',
  'css',
  'elements',
  'solid',
  'design',
]

const built = NEEDS_DIST.every((p) => existsSync(join(REPO_ROOT, 'packages', p, 'dist')))

let work: string
let app: string
/** The `hoist=false` twin — see NO_HOIST_NPMRC. */
let workNoHoist: string
let appNoHoist: string

/**
 * The app under test. Deliberately uses the exact props that vanished when the types could
 * not resolve — `children`, `className`, `onClick`, `style`, `aria-label` — across a mix of
 * components, plus a `ref` (C10) and a chart (so `@cascivo/charts` types are exercised too).
 */
// NOTE: reads `count.value` rather than rendering the Signal directly. Rendering a bare
// Signal as a child relies on @preact/signals-react augmenting `React.ReactNode`, and that
// augmentation is not reachable under `hoist=false` — so the fixture would fail on a
// THIRD-PARTY type detail instead of on cascivo's. Reading `.value` is also what
// docs/AI-RULES.md tells adopters to write.
const APP_TSX = `
import { createRef } from 'react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Textarea,
  ThemeProvider,
  applyTheme,
  setTheme,
  useTheme,
} from '@cascivo/react'
import { BarChart } from '@cascivo/charts'
import { useSignal, useSignals } from '@cascivo/core'
// The vocabulary types ship from a SUBPATH, so this line exercises the \`exports\` map itself
// — the half a dist-relative probe inside the monorepo cannot reach. \`Tone\` names the type of
// props an adopter must pass, and @cascivo/core is a transitive dep here that the docs forbid
// declaring, so if this subpath does not resolve there is no supported import at all
// (2026-08-14 §3).
import type { SpaceStep, Tone } from '@cascivo/react/types'
// @cascivo/email is a SERVER-side package — an adopter imports it in a route handler, not a
// component — but it is published, so its types must resolve in a real consumer install like
// any other. It also declares \`@types/react\` as an optional peer, and that declaration is
// exactly what this fixture's hoisting-off twin exists to verify: without it, pnpm leaves
// React's types unreachable and every \`children\` prop below silently disappears.
import {
  Body,
  Button as EmailButton,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  renderEmail,
  Section,
  sendEmail,
  Text as EmailText,
  type EmailSender,
  type EmailTheme,
} from '@cascivo/email'
// @cascivo/render — the JSON view runtime an agent's scaffold_view output feeds, and its
// machine-mode and validator subpaths. Every entry is exercised because each ships its own flattened .d.ts.
import { CascivoView, type ViewConfig } from '@cascivo/render'
import { viewToMarkdown } from '@cascivo/render/text'
import { validateView, type ValidationError } from '@cascivo/render/validate'
import {
  createA2uiStore,
  A2uiSurface,
  defaultCatalogs,
  defaultCatalogSpecs,
} from '@cascivo/render/a2ui/v0_9'
// @cascivo/data — framework-free SSE primitives; typed against lib.dom's fetch/stream types
// only, so this is the check that it needs no @types of any kind from the consumer.
import { fetchSSE, formatSSE, HttpError, parseSSE, type ServerSentEvent } from '@cascivo/data'
export const sseLine: string = formatSSE('ping', { ok: true })
export async function firstEvent(url: string): Promise<ServerSentEvent | undefined> {
  for await (const event of fetchSSE(url)) return event
  return undefined
}
export const sseParser: typeof parseSSE = parseSSE
export const httpStatus = (e: unknown): number | undefined => (e instanceof HttpError ? e.status : undefined)
// @cascivo/app — all three entries: the router (React), the API contract (no React; a Worker
// imports it), and the Vite plugin (Node). Each ships its own flattened .d.ts.
import { buildPath, createRouter, route, RouterView, type RouteProps } from '@cascivo/app'
import { createClient, createHandler, defineApi, endpoint } from '@cascivo/app/api'
import { cascivoRoutes, generateRoutes } from '@cascivo/app/vite'
function NotePage({ params }: RouteProps<'/notes/:id'>) {
  return <p>{params.id}</p>
}
export const appRouter = createRouter({ routes: [route('/notes/:id', NotePage)] })
export const routerView = <RouterView router={appRouter} />
export const notePath: string = buildPath('/notes/:id', { id: '1' })
const notesApi = defineApi({
  note: endpoint({ method: 'GET', path: '/api/notes/:id', output: (raw) => String(raw) }),
})
export const notesClient = createClient(notesApi)
export const noteText: Promise<string> = notesClient.note({ params: { id: '1' } })
export const notesHandler = createHandler(notesApi, { note: ({ params }) => params.id })
export const routesPlugin = cascivoRoutes()
export const routesSource: string = generateRoutes(['index.tsx'], './routes')
// @cascivo/design: a Node-side tool, but published, so its flattened types must resolve in a
// consumer install too. plan() is pure (no browser), so it also proves the result types.
import { catalogue, plan, type CheckResult, type PlanResult } from '@cascivo/design'
export const designPlan: PlanResult = plan('a pricing page', { format: 'cv' })
export const designArchetypes: number = catalogue().length
export const designPassed = (r: CheckResult): boolean => r.score.total === 100
// @cascivo/css: the typed class map and the Vite scoped-name helper, both entries flattened.
import { classes, type Contract, type ContractUnitName } from '@cascivo/css'
import { cascivoScopedName, createCascivoScopedName } from '@cascivo/css/vite'
export const contractLabel: 'cv-button-label' = classes.button.label
export const contractUnit: ContractUnitName = 'button'
export const contractTier = (c: Contract): string | undefined => c.units['button']?.tier
export const scopedLabel: string = cascivoScopedName('label', '/src/button/button.module.css')
export const scopedCustom = createCascivoScopedName({ unit: () => 'button', locals: 'any' })
// @cascivo/elements (one entry per element + the htmx glue) and @cascivo/solid (islands, typed
// wrappers, Vite preset, test helper, \`cv-*\` JSX typings): every entry ships its own flattened .d.ts.
import { define as defineMenu, CvMenu } from '@cascivo/elements/menu'
import { install as installHtmx } from '@cascivo/elements/htmx'
import { createForm, defineIsland, Button as SolidButton, type IslandMount } from '@cascivo/solid'
import { cascivoSolid } from '@cascivo/solid/vite'
import { mountIsland } from '@cascivo/solid/testing'
import '@cascivo/solid/elements'
export const menuDefine: () => void = defineMenu
export const menuClass: typeof CvMenu = CvMenu
export const htmxInstall: () => void = installHtmx
export const island: IslandMount = defineIsland(() => SolidButton({ children: 'Go' }))
export const solidForm = createForm(() => undefined)
export const solidPlugins = cascivoSolid({ islands: { cart: 'src/cart.tsx' } })
export const mounted = mountIsland(island)
import { connectRoom } from '@cascivo/app/sync'
import {
  roomResponse,
  SyncRoom,
  writeRoom,
  type RoomNamespace,
  type RoomWrite,
} from '@cascivo/app/sync-server'
import { localStorageDriver } from '@cascivo/storage'
export const sharedRoom = connectRoom('/api/rooms/demo')
export const sharedTitle = sharedRoom.signal('title', '', (raw) => String(raw))
export const roomClass: typeof SyncRoom = SyncRoom
export const forwardRoom = (request: Request, ns: RoomNamespace<string>) => roomResponse(request, ns, 'demo')
export class MirroredRoom extends SyncRoom {
  writes: RoomWrite[] = []
  protected override onWrite(write: RoomWrite): void {
    this.writes.push(write)
  }
}
export const localRoom = connectRoom('/api/rooms/local', { storage: localStorageDriver() })
export const waiting: number = localRoom.unsynced.value
import { defineJob, watchJob, type JobState } from '@cascivo/app/jobs'
import { jobReporter } from '@cascivo/app/jobs-server'
export const countJob = defineJob({ steps: ['Count'], output: (raw) => Number(raw) })
export const watchedCount: JobState<number> = watchJob(countJob, '/api/jobs/1').state.value
export const reportCount = (ns: RoomNamespace<string>) => jobReporter(countJob, ns, '1').done(3)
export const writeTitle = (ns: RoomNamespace<string>) => writeRoom(ns, 'demo', 'title', 'Hi')
export const watchOnly = (request: Request, ns: RoomNamespace<string>) =>
  roomResponse(request, ns, 'job-1', { readOnly: true })
import { defineUploads, startUpload, type Upload } from '@cascivo/app/uploads'
import { handleUploads, type UploadBucket } from '@cascivo/app/uploads-server'
export const photoUploads = defineUploads({ path: '/api/uploads', maxBytes: 1e6, types: ['image/png'] })
export const sendPhoto = (file: File): Upload => startUpload(photoUploads, file)
export const serveUploads = (bucket: UploadBucket) => handleUploads(photoUploads, bucket)
import { exportUrl, handleExport, isExporting, type ExportBrowser } from '@cascivo/app/export'
export const reportLink: string = exportUrl('/reports', 'pdf')
export const bareMode: boolean = isExporting('?export=1')
export const serveExport = (request: Request, launch: () => Promise<ExportBrowser>) =>
  handleExport(request, { launch })
import {
  defineMetrics,
  numberField,
  queryAnalytics,
  type AnalyticsDataset,
} from '@cascivo/app/analytics'
export const apiMetrics = defineMetrics({ dataset: 'api', blobs: ['path'], doubles: ['ms'] })
import { defineTable, migrate, parseTableQuery, queryTable, type Database } from '@cascivo/app/db'
export const people = defineTable({
  table: 'people',
  key: 'id',
  columns: { id: {}, name: { sort: true, search: true, filter: 'text' } },
})
export const pageOfPeople = async (db: Database, raw: unknown) => {
  await migrate(db, [{ id: '0001', statements: ['CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT)'] }])
  return queryTable(db, people, parseTableQuery(raw), (row) => row)
}
import {
  clientIp,
  guardResponse,
  rateLimit,
  requireAccess,
  verifyTurnstile,
  verifyWebhook,
  type RateLimiter,
  type VerifiedWebhook,
} from '@cascivo/app/guard'
export const receive = (request: Request): Promise<VerifiedWebhook> =>
  verifyWebhook(request, { scheme: 'github', secret: 's' })
import { mountTurnstile } from '@cascivo/app/turnstile'
import { createStripe, parseStripeEvent, type CheckoutSession, type StripeEvent } from '@cascivo/app/stripe'
export const checkout = (key: string): Promise<CheckoutSession> =>
  createStripe(key).createCheckoutSession({
    mode: 'payment',
    lineItems: [{ name: 'Plan', amount: 900, currency: 'eur', quantity: 1 }],
    successUrl: 'https://app.example/thanks',
    cancelUrl: 'https://app.example/shop',
  })
export const stripeEvent = (body: string): StripeEvent => parseStripeEvent(body)
import { createSes, handleSns, parseSesNotification, type SesEvent } from '@cascivo/app/ses'
export const mail = (region: string, accessKeyId: string, secretAccessKey: string) =>
  createSes({ region, accessKeyId, secretAccessKey }).sendEmail({
    from: 'news@example.com',
    to: 'reader@example.org',
    subject: 'Issue 1',
    text: 'Hello',
  })
export const feedback = (request: Request): Promise<Response> =>
  handleSns(request, {
    topicArn: 'arn:aws:sns:eu-west-1:1:ses',
    onNotification: async ({ message }) => {
      const event: SesEvent = parseSesNotification(message)
      void event
    },
  })
import { createAuth, type User as AuthUser } from '@cascivo/app/auth'
import { currentUser, handleAuth, requireUser } from '@cascivo/app/auth-server'
export const appAuth = createAuth()
export const whoIsIn = (): AuthUser | null | undefined => appAuth.user.value
export const authRoutes = (db: Database) =>
  handleAuth(db, { sendLink: async (_email: string, _url: string) => {}, exposeLink: false })
export const mustBeIn = (db: Database, request: Request) => requireUser(db, request)
export const maybeIn = (db: Database, request: Request) => currentUser(db, request)
import { github, google, beginAuthorization, seal, type Identity, type TokenSet } from '@cascivo/app/oauth'
import { connectionTokens, handleConnections, handleOAuth, mastodonRegistrations, type Connection } from '@cascivo/app/oauth-server'
import { linkedinPublisher, mastodonPublisher, PublishError, type PublishedPost } from '@cascivo/app/social'
import { bluesky, blueskyClientMetadata, blueskyJwks, linkedin, mastodon, normalizeServer, parseBlueskyKey, type BlueskyKey } from '@cascivo/app/oauth'
import { blueskyFacets, blueskyPublisher, blueskyRecordKey } from '@cascivo/app/social'
import { buffer, bufferQuery } from '@cascivo/app/oauth'
import { bufferChannels, bufferPublisher, bufferTokens, type BufferChannel } from '@cascivo/app/social'
export const bufferApp = buffer({ clientId: 'c', clientSecret: 's' })
export const listChannels = (key: string): Promise<BufferChannel[]> => bufferChannels(bufferTokens(key), 'org')
export const viaBuffer = (key: string) =>
  bufferPublisher({ service: 'instagram', uploadImage: async () => 'https://x.example/1.png' }).publish(
    { tokens: bufferTokens(key), subject: 'ch' },
    { text: 'Hi' },
    { createdAt: new Date(Date.now() + 3_600_000) },
  )
export const rawQuery = (key: string) => bufferQuery(fetch, key, 'query { account { organizations { id } } }')
import { threads } from '@cascivo/app/oauth'
import { refreshConnections } from '@cascivo/app/oauth-server'
import { threadsLength, threadsPublisher } from '@cascivo/app/social'
export const threadsApp = threads({ clientId: 'c', clientSecret: 's' })
export const renewAhead: number | undefined = threadsApp.refreshAhead
export const nightly = (db: Database): Promise<{ renewed: number; failed: number }> =>
  refreshConnections(db, { secret: 's'.repeat(32), providers: [threadsApp] })
export const thread = (tokens: TokenSet) =>
  threadsPublisher({ uploadImage: async () => 'https://x.example/1.png', pollMs: 1000 }).publish(
    { tokens, subject: '1789' },
    { text: 'Hi', images: [{ data: new Blob(['x'], { type: 'image/png' }), alt: 'A' }] },
  )
export const threadsCount = (text: string): number => threadsLength(text)
export const atproto = (key?: BlueskyKey) => bluesky({ clientMetadataPath: '/oauth/client-metadata.json', ...(key ? { privateKey: key } : {}) })
export const atprotoClient = (origin: string, secret: string) => {
  const privateKey = parseBlueskyKey(secret)
  return { meta: blueskyClientMetadata({ origin, redirectPaths: ['/cb'], clientName: 'A', privateKey }), jwks: blueskyJwks(privateKey) }
}
export const skeet = (tokens: TokenSet) =>
  blueskyPublisher({ langs: ['en'] }).publish({ tokens, subject: 'did:plc:x', server: 'pds.example' }, { text: 'Hi #tag' }, { idempotencyKey: 'k', createdAt: new Date() })
export const facetsOf = (text: string) => blueskyFacets(text, async () => null)
export const keyOf = (at: Date): Promise<string> => blueskyRecordKey(at, 'k')
export const fediverse = (db: Database) =>
  mastodon({ appName: 'A', registrations: mastodonRegistrations(db, 's'.repeat(32)), scopes: ['profile', 'write:statuses'] })
export const host = (input: string): string => normalizeServer(input)
export const toot = (tokens: TokenSet) =>
  mastodonPublisher().publish({ tokens, subject: '1@a.example', server: 'a.example' }, { text: 'Hi' }, { idempotencyKey: 'k' })
export const connectRoutes = (db: Database) =>
  handleConnections(db, { secret: 's'.repeat(32), providers: [linkedin({ clientId: 'a', clientSecret: 'b', scopes: ['openid', 'w_member_social'] })] })
export const postAs = async (db: Database, userId: string, connectionId: string): Promise<PublishedPost | null> => {
  const { connection, tokens }: { connection: Connection; tokens: TokenSet } = await connectionTokens(db, { secret: 's'.repeat(32), providers: [] }, { userId, connectionId })
  try {
    return await linkedinPublisher().publish({ tokens, subject: connection.subject }, { text: 'Hello' })
  } catch (error) {
    return error instanceof PublishError && error.retryable ? null : Promise.reject(error)
  }
}
export const providers = [github({ clientId: 'a', clientSecret: 'b' }), google({ clientId: 'c', clientSecret: 'd' })]
export const oauthRoutes = (db: Database) => handleOAuth(db, { secret: 's'.repeat(32), providers })
export const firstStep = beginAuthorization(providers[0]!, { redirectUri: 'https://app.example/cb' })
export const keep = (tokens: TokenSet): Promise<string> => seal('s'.repeat(32), 'tokens:1', tokens)
export const mailOf = (identity: Identity): string | null => identity.email
export const signInHref = (): string => appAuth.signInUrl('github', '/account')
import { defineLive, watchLive, type LivePoint } from '@cascivo/app/live'
import { LiveRoom, recordLive, type LiveBatch, type LiveQueue } from '@cascivo/app/live-server'
export const opsLive = defineLive({ metrics: ['orders', 'errors'], window: 60 })
export const watched = watchLive(opsLive, '/api/live')
export const firstPoint = (): LivePoint<'orders' | 'errors'> | undefined => watched.points.value[0]
export const consume = (batch: LiveBatch, rooms: RoomNamespace<unknown>) =>
  recordLive(opsLive, rooms, 'ops', batch.messages.map((m) => m.body))
export const produce = (queue: LiveQueue) => queue.sendBatch([{ body: { values: { orders: 1 } } }])
export { LiveRoom }
export const guarded = async (request: Request, limiter: RateLimiter): Promise<Response | null> => {
  try {
    const who = await requireAccess(request, { teamDomain: 'acme.cloudflareaccess.com', audience: 'aud' })
    await rateLimit(limiter, who.email ?? clientIp(request))
    await verifyTurnstile(request.headers.get('x-turnstile'), { secret: 's', action: 'signup' })
    return null
  } catch (error) {
    return guardResponse(error)
  }
}
export const widget = mountTurnstile(document.body, { siteKey: 'k', onToken: (token: string) => token })
export const recordCall = (binding: AnalyticsDataset) => apiMetrics.write(binding, { path: '/', ms: 1 })
export const totalCalls = (accountId: string, apiToken: string) =>
  queryAnalytics({ accountId, apiToken }, apiMetrics.sql('SELECT SUM(_sample_interval) AS n FROM {dataset}'), (row) =>
    numberField(row, 'n'),
  )
import {
  applyThemeOverride,
  defineFlags,
  themeFlag,
  type FlagEvaluator,
} from '@cascivo/app/flags'
export const appFlags = defineFlags({ newCheckout: false, theme: themeFlag() })
export const evaluateFlags = (evaluator: FlagEvaluator) => appFlags.evaluate(evaluator)
export const undoTheme: () => void = applyThemeOverride(
  document.documentElement,
  appFlags.parse({}).theme,
)

const VIEW: ViewConfig = {
  version: 1,
  view: { regions: { main: [{ component: 'Button', props: { variant: 'primary' }, children: 'Deploy' }] } },
}
export const viewText: string = viewToMarkdown(VIEW, { data: {} })
export const viewElement = <CascivoView config={VIEW} onInvalid="render" />
export const viewErrors: ValidationError[] = validateView(VIEW).errors
// The A2UI subpath ships its own flattened .d.ts too: store + surface typed against the adopter's React.
export const a2uiStore = createA2uiStore({ catalogs: defaultCatalogSpecs })
export const a2uiElement = (
  <A2uiSurface
    store={a2uiStore}
    surfaceId="main"
    catalogs={defaultCatalogs}
    onAction={(message) => void message}
  />
)

// The assignability that makes the subpath worth having: a Tone named here must satisfy the
// main entry's prop types. Two separate entry points declaring the same nominal type is
// exactly how that can silently stop being true.
type DeployState = 'building' | 'ready' | 'error'
const DEPLOY_TONE: Record<DeployState, Tone> = {
  building: 'info',
  ready: 'success',
  error: 'danger',
}
const CARD_GAP: SpaceStep = 4

/**
 * The email path an adopter actually writes: compose primitives, render to a message.
 *
 * Never called — this file is type-checked, not run. That is the whole point: it proves the
 * published \`.d.ts\` admits this code, which is the only thing a consumer install can break.
 */
export function renderNotification(link: string, theme: EmailTheme) {
  return renderEmail(
    <Html>
      <Head title="Deploy finished" />
      <Body>
        <Preview>Your deploy finished successfully</Preview>
        <Container>
          <Section padding={32}>
            <Heading level={1}>Deploy finished</Heading>
            <EmailText variant="muted">Your changes are live.</EmailText>
            <EmailButton href={link}>View the deploy</EmailButton>
          </Section>
        </Container>
      </Body>
    </Html>,
    { theme, subject: 'Deploy finished', tier: 'strict' },
  )
}

/** …and send it through a binding typed by shape (Cloudflare's \`SendEmail\` is one). */
export async function sendNotification(sender: EmailSender, to: string): Promise<string> {
  const { messageId } = await sendEmail(sender, renderNotification('https://x.test', 'light'), {
    from: { name: 'Deploys', email: 'deploys@x.test' },
    to,
  })
  return messageId
}

export function App() {
  useSignals()
  const count = useSignal(0)
  const ref = createRef<HTMLTextAreaElement>()
  const [theme] = useTheme()

  return (
    <ThemeProvider defaultTheme="light">
      <main className="app" style={{ padding: CARD_GAP * 4 }} data-theme={theme}>
        <Card className="card">
          <CardContent>
            {/* children + variant */}
            <Badge variant="success">healthy</Badge>
            {/* A Tone from the ./types subpath must satisfy the main entry's prop type. */}
            <Badge variant={DEPLOY_TONE.ready}>deployed</Badge>
            {/* children + className + onClick + aria-label */}
            <Button
              className="cta"
              aria-label="Increment the counter"
              onClick={() => {
                count.value++
                setTheme('dark')
                applyTheme('dark')
              }}
            >
              Clicked {count.value} times
            </Button>
            <Input className="field" placeholder="name" onChange={(e) => e.currentTarget.value} />
            {/* ref must be declared on the props type (C10) */}
            <Textarea ref={ref} rows={3} />
          </CardContent>
        </Card>
        <BarChart
          title="Incidents by severity"
          series={[{ id: 'a', label: 'Incidents', data: [{ x: 'SEV1', y: 2 }] }]}
          x={(d) => d.x}
          y={(d) => d.y}
          valueAxisTicks={2}
        />
      </main>
    </ThemeProvider>
  )
}
`

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    module: 'ESNext',
    moduleResolution: 'bundler',
    jsx: 'react-jsx',
    strict: true,
    noEmit: true,
    // THE POINT OF THIS FIXTURE. `true` is the documented default everywhere and is exactly
    // what hid C1 for thirteen minors: it suppresses the "cannot find module 'react'"
    // diagnostic inside cascivo's .d.ts, leaving only the baffling downstream errors.
    skipLibCheck: false,
  },
  include: ['app.tsx'],
}

describe('isolated-install — cascivo type-checks in a real consumer install', () => {
  before(() => {
    if (!built) return
    work = mkdtempSync(join(tmpdir(), 'cascivo-isolated-'))
    const tarballs = join(work, 'tarballs')
    mkdirSync(tarballs)

    for (const pkg of PACKAGES) {
      execFileSync('pnpm', ['pack', '--pack-destination', tarballs], {
        cwd: join(REPO_ROOT, 'packages', pkg),
        stdio: 'pipe',
      })
    }
    const files = readdirSync(tarballs)
    const tarballFor = (pkg: string): string => {
      const name = files.find((f) => f.startsWith(`cascivo-${pkg}-`))
      assert.ok(
        name,
        `pnpm pack produced no tarball for @cascivo/${pkg} (found: ${files.join(', ')})`,
      )
      return `file:${join(tarballs, name)}`
    }

    // Every inter-cascivo edge must be covered by PACKAGES, or the `overrides` below leave it
    // pointing at the registry — which either fails the install or, worse, silently
    // type-checks the last PUBLISHED copy of that package instead of the one built here.
    for (const pkg of PACKAGES) {
      const manifest = JSON.parse(
        readFileSync(join(REPO_ROOT, 'packages', pkg, 'package.json'), 'utf8'),
      ) as { dependencies?: Record<string, string> }
      for (const dep of Object.keys(manifest.dependencies ?? {})) {
        if (!dep.startsWith('@cascivo/')) continue
        assert.ok(
          PACKAGES.includes(dep.slice('@cascivo/'.length)),
          `${dep} is a dependency of @cascivo/${pkg} but is missing from PACKAGES, so this ` +
            `fixture would resolve it from the npm registry instead of the local build. ` +
            `Add it to PACKAGES (and to NEEDS_DIST if it builds to dist/).`,
        )
      }
    }

    // Both layouts are built from the same tarballs. See NO_HOIST_NPMRC for why the second
    // one exists and what the first one was quietly failing to test.
    work = buildWorkspace(tarballFor, DEFAULT_NPMRC)
    app = join(work, 'packages', 'app')
    workNoHoist = buildWorkspace(tarballFor, NO_HOIST_NPMRC, 'hoist: false\n')
    appNoHoist = join(workNoHoist, 'packages', 'app')
  })

  /**
   * pnpm's stock strict layout: no `publicHoistPattern`, no `node-linker=hoisted`.
   *
   * It is NOT as strict as it looks. pnpm still builds a hidden hoisted directory at
   * `node_modules/.pnpm/node_modules/` holding every transitive package — and that directory
   * sits on TypeScript's upward walk from a cascivo `.d.ts`'s real path. So React's types are
   * reachable from inside cascivo whether or not cascivo declares them.
   */
  const DEFAULT_NPMRC = 'strict-peer-dependencies=false\n'

  /**
   * The configuration that reproduces C1 — the missing piece the 2026-07-28 plan asked for.
   *
   * `hoist=false` removes `node_modules/.pnpm/node_modules/`, so the only way React's types
   * reach a cascivo `.d.ts` is if cascivo DECLARES them and pnpm links them into its own
   * virtual-store directory. That is precisely what the `@types/react` peer does, and the
   * reporter's fix — a `publicHoistPattern` for `@types/react` — is the sibling setting that
   * puts the package back on the resolution path by hand.
   *
   * Measured, both arms, on this workspace:
   *
   *   peer present  → `.pnpm/@cascivo+react@X/node_modules/` contains `@types` → 0 errors
   *   peer removed  → it does not → `Property 'children' does not exist on type 'CardProps'`
   *
   * That second line is the report, verbatim. With `skipLibCheck: true` — the default in every
   * framework preset, and what the reporter had — the "cannot find module 'react'" diagnostic
   * inside cascivo's own `.d.ts` is suppressed and only the baffling downstream error survives.
   *
   * ⚠ This supersedes the negative result this file used to carry. The old single-layout
   * fixture passed with the peer REMOVED, and concluded C1 did not reproduce. It passed
   * because pnpm's default hidden hoist was supplying the types by accident — a fixture that
   * passed for the wrong reason, which is the failure mode this whole directory documents.
   */
  const NO_HOIST_NPMRC = 'strict-peer-dependencies=false\nhoist=false\n'

  /**
   * Builds one isolated workspace from the packed tarballs and installs it.
   *
   * `npmrc` is the variable under test: pnpm's hoisting settings decide whether React's types
   * are reachable from inside a cascivo `.d.ts` at all. See NO_HOIST_NPMRC.
   */
  function buildWorkspace(
    tarballFor: (pkg: string) => string,
    npmrc: string,
    workspaceSettings = '',
  ): string {
    const work = mkdtempSync(join(tmpdir(), 'cascivo-isolated-'))

    // A WORKSPACE, not a single package — this is what makes the fixture faithful.
    //
    // In a single-package app, `node_modules/@types/react` sits at the app root, and
    // TypeScript resolving `from 'react'` inside `@cascivo/react/dist/index.d.ts` walks up
    // from the real (de-symlinked) path `<root>/node_modules/.pnpm/@cascivo+react@X/…` and
    // reaches that same root `node_modules` — so the types resolve by accident and the
    // fixture passes even with the peer removed. Verified: an earlier single-package
    // version of this file passed against the exact pre-fix package.json.
    //
    // In a WORKSPACE the app is a member (`packages/app`), so `@types/react` is linked into
    // `packages/app/node_modules` while `.pnpm` lives at the workspace ROOT. Walking up from
    // a cascivo package's real path now reaches the root `node_modules`, which does NOT
    // carry `@types/react` unless the package declares it as a peer. That is the layout the
    // 2026-07-28 adopter had — a pnpm + Turborepo monorepo — and it is the only one that
    // reproduces C1.
    // `pnpm pack` rewrites `workspace:^` to `^<version>`, so the packed @cascivo/react asks
    // for `@cascivo/core@^0.15.0` — from the REGISTRY, where the monorepo's current version
    // does not exist until release day. That is not a hypothetical: it turned this canary red
    // the moment a version bump landed ahead of a publish. Overrides pin every inter-cascivo
    // edge to the tarball built from THIS commit, which is also the only way the fixture
    // type-checks the build under test rather than a mix of it and the last published one.
    //
    // They live in pnpm-workspace.yaml, not package.json: pnpm 10+ stopped reading the
    // `pnpm` field and only warns about it, so a package.json override silently does nothing.
    const overrides = PACKAGES.map((p) => `  '@cascivo/${p}': '${tarballFor(p)}'`).join('\n')
    writeFileSync(
      join(work, 'pnpm-workspace.yaml'),
      `packages:\n  - 'packages/*'\n# vite (peer of @cascivo/solid/vite types) pulls esbuild, whose build script pnpm refuses unasked\nallowBuilds:\n  esbuild: false\n${workspaceSettings}overrides:\n${overrides}\n`,
    )
    writeFileSync(
      join(work, 'package.json'),
      JSON.stringify({ name: 'cascivo-isolated-root', private: true }, null, 2),
    )
    // pnpm's STRICT default layout is the whole point: no publicHoistPattern, no
    // node-linker=hoisted. With hoisting on, @types/react lands on the resolution path by
    // accident and this fixture stops testing anything.
    writeFileSync(join(work, '.npmrc'), npmrc)

    const app = join(work, 'packages', 'app')
    mkdirSync(app, { recursive: true })
    writeFileSync(
      join(app, 'package.json'),
      JSON.stringify(
        {
          name: 'cascivo-isolated-fixture',
          private: true,
          type: 'module',
          dependencies: Object.fromEntries([
            ...PACKAGES.map((p) => [`@cascivo/${p}`, tarballFor(p)]),
            ['react', '^19'],
            ['react-dom', '^19'],
            ['@preact/signals-react', '^3'],
            ['@types/react', '^19'],
            ['@types/react-dom', '^19'],
            ['typescript', '^5'],
            ['solid-js', '^1.9'],
            ['vite', '^7'],
          ]),
        },
        null,
        2,
      ),
    )
    writeFileSync(join(app, 'tsconfig.json'), JSON.stringify(TSCONFIG, null, 2))
    writeFileSync(join(app, 'app.tsx'), APP_TSX)

    // Install from the workspace ROOT so `.pnpm` lands there, not beside the app.
    execFileSync('pnpm', ['install', '--no-frozen-lockfile'], { cwd: work, stdio: 'pipe' })
    return work
  }

  after(() => {
    if (work) rmSync(work, { recursive: true, force: true })
    if (workNoHoist) rmSync(workNoHoist, { recursive: true, force: true })
  })

  it('a strict, non-hoisted install type-checks with skipLibCheck OFF', { skip: !built }, () => {
    let output = ''
    let failed = false
    try {
      output = execFileSync('pnpm', ['exec', 'tsc', '--noEmit'], {
        cwd: app,
        encoding: 'utf8',
        stdio: 'pipe',
      })
    } catch (error) {
      failed = true
      const e = error as { stdout?: string; stderr?: string }
      output = `${e.stdout ?? ''}${e.stderr ?? ''}`
    }

    // `skipLibCheck: false` also surfaces THIRD-PARTY .d.ts defects that are nobody's
    // business here — @preact/signals-react 3.11 ships a runtime d.ts importing
    // '../../../debug/src/devtools', which does not exist in its own tarball. Failing on
    // that would make this canary permanently red for a reason no cascivo change can fix,
    // and a permanently-red canary gets disabled. So the assertion is scoped to errors in
    // the app itself or inside a @cascivo package's types — exactly the surface C1 broke.
    const relevant = output
      .split('\n')
      .filter((line) => /error TS\d+/.test(line))
      // Match anywhere in the path, not just at the start: from a workspace member the
      // compiler reports third-party files as `../../node_modules/.pnpm/…`.
      .filter((line) => !line.includes('node_modules/') || line.includes('@cascivo'))

    assert.deepEqual(
      relevant,
      [],
      'cascivo does not type-check in a plain pnpm workspace install.\n\n' +
        'This is the surface the 2026-07-28 C1 report was about: if a React type cannot be ' +
        'resolved from inside a cascivo .d.ts, every `extends HTMLAttributes<…>` collapses ' +
        'to an error type and children/className/style/onClick/aria-* vanish from every ' +
        'component — with skipLibCheck: true hiding the cause. The monorepo cannot see it ' +
        '(types are root-hoisted there), which is why this installs packed tarballs into a ' +
        'workspace outside the repo.\n\n' +
        `Errors attributable to cascivo:\n${relevant.join('\n')}\n\nFull tsc output:\n${output}`,
    )
    // `failed` on its own is not asserted: see the third-party filter above.
    void failed
  })

  it(
    'the no-hoist layout really has no hidden hoist (guards against a false pass)',
    { skip: !built },
    () => {
      // Without this, the case below could pass because pnpm quietly reinstated the hoisted
      // directory — and a canary that passes for the wrong reason is how C1 stayed
      // "unreproducible" for two plans. The previous version of this test asserted
      // `assert.ok(true)`.
      const hidden = join(workNoHoist, 'node_modules', '.pnpm', 'node_modules', '@types')
      assert.ok(
        !existsSync(hidden),
        `hoist=false should remove ${hidden}, but it exists — pnpm's hoisting default may ` +
          'have changed, and this fixture is no longer testing what it claims.',
      )
    },
  )

  it(
    'the @types/react peer is what puts React types on cascivo’s resolution path',
    { skip: !built },
    () => {
      // The mechanism itself, asserted directly rather than inferred from a passing tsc:
      // with no hidden hoist, `@types` is inside cascivo's OWN virtual-store directory only
      // because the package declares the peer. Remove the peer and this directory loses it,
      // which is the pre-fix state that produces the report's symptom.
      const store = join(workNoHoist, 'node_modules', '.pnpm')
      const dir = readdirSync(store).find((d) => d.startsWith('@cascivo+react@'))
      assert.ok(dir, `no @cascivo/react entry in the virtual store at ${store}`)
      const linked = readdirSync(join(store, dir, 'node_modules'))
      assert.ok(
        linked.includes('@types'),
        'With hoist=false, React types reach cascivo ONLY through the declared ' +
          `@types/react peer. @cascivo/react's virtual store holds: ${linked.join(', ')}. ` +
          'If @types is missing, the peer was dropped and every component is about to lose ' +
          'children/className/style/onClick/aria-*.',
      )
    },
  )

  it('cascivo type-checks with pnpm hoisting OFF — the C1 configuration', { skip: !built }, () => {
    let output = ''
    try {
      output = execFileSync('pnpm', ['exec', 'tsc', '--noEmit'], {
        cwd: appNoHoist,
        encoding: 'utf8',
        stdio: 'pipe',
      })
    } catch (error) {
      const e = error as { stdout?: string; stderr?: string }
      output = `${e.stdout ?? ''}${e.stderr ?? ''}`
    }
    const relevant = output
      .split('\n')
      .filter((line) => /error TS\d+/.test(line))
      .filter((line) => !line.includes('node_modules/') || line.includes('@cascivo'))

    assert.deepEqual(
      relevant,
      [],
      'cascivo does not type-check with pnpm `hoist=false`.\n\n' +
        'This is the C1 configuration, and unlike the default-layout case above it has ' +
        'been observed failing on its pre-fix state: with the @types/react peer removed ' +
        "it reports `Property 'children' does not exist on type 'CardProps'` — the " +
        '2026-07-28 report verbatim.\n\n' +
        `Errors attributable to cascivo:\n${relevant.join('\n')}\n\nFull tsc output:\n${output}`,
    )
  })
})
