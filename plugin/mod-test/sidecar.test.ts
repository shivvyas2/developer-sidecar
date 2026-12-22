import { expect, mock, test } from 'claude-code/testing'

const SURFACES = ['terminal', 'desktop'] as const
const PLUGIN = 'developer-sidecar'

type Status = 'running' | 'ok' | 'failed'
const step = (n: number, category: string, status: Status, extra: Record<string, unknown> = {}) => ({
  id: `s${n}`, sessionId: 'S1', seq: n, toolName: 'Bash', input: {}, startedAt: n * 1000, status, category,
  caption: `Caption ${n}`, techLabel: 'Bash: pnpm add stripe',
  scene: { scene: 'unpack-toolbox', cast: ['claude', { place: 'toolbox' }], beats: [{ actor: 'claude', do: 'walkTo', to: 'toolbox' }, { actor: 'claude', do: 'unpack', to: 'toolbox' }], caption: `Caption ${n}` },
  ...extra,
})

interface World {
  steps: unknown[]
  online: boolean
  port: number
  statuses: (string | undefined)[]
  toasts: string[]
  runs: string[][]
  urls: string[]
  sid: string
  hang: boolean
  renders: number
  rev: string | null
  explainerDown: boolean
  stepFetches: number
  progress: unknown
  saved: unknown[]
  clock: { advance(ms: number): Promise<void>; settle(): Promise<void> }
}

// on is the test's registrar; its hooks stand beneath the mod.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the engine test kit types live outside the repo build
function world(on: any, steps: unknown[] = []): World {
  const w = { steps, online: true, port: 7391, statuses: [], toasts: [], runs: [], urls: [], sid: 'S1', hang: false, renders: 0, rev: 'r1', explainerDown: false, stepFetches: 0, progress: { off: false, done: [] }, saved: [] } as unknown as World
  w.clock = mock.clock(on)
  let seen = ''
  let version = 0
  on('session.start', async (_$: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.id', async () => ({ value: w.sid }))
  on('command.register', async () => ({ value: undefined }))
  on('ui.open', async () => ({ value: { isPlaced: true } }))
  // What the engine draws when the band passes with next(e): an empty box of its own.
  on('ui.render', async () => { w.renders += 1; return { type: 'Box', props: {}, children: [] } })
  on('ui.status', async (_$: unknown, e: { text?: string }) => { w.statuses.push(e.text); return { value: undefined } })
  on('ui.toast', async (_$: unknown, e: { text: string }) => { w.toasts.push(e.text); return { value: undefined } })
  on('process.run', async (_$: unknown, e: { argv: string[] }) => {
    w.runs.push(e.argv)
    const out = e.argv.some((a) => a.endsWith('locate.cjs')) ? JSON.stringify({ port: w.port, token: 'T' }) : ''
    return { value: { exitCode: 0, stdout: out, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('http.fetch', async (_$: unknown, e: { url: string; init?: { headers?: Record<string, string>; body?: string } }) => {
    w.urls.push(e.url)
    // A server that accepts the connection and never answers.
    if (w.hang) return new Promise(() => {})
    // The mod treats a refused connection and a non-ok answer the same way; a non-ok answer keeps the test's hook from failing the test.
    if (!w.online) return { value: { status: 503, ok: false, headers: {}, text: '' } }
    expect(e.init?.headers?.['x-sidecar-token']).toBe('T')
    if (e.url.includes('/api/explainer')) {
      if (w.explainerDown) return { value: { status: 500, ok: false, headers: {}, text: '' } }
      return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ level: 'haiku', provider: 'api', status: 'ready', tokens: { input: 1000, output: 234 } }) } }
    }
    if (e.url.endsWith('/api/lessons')) {
      if (e.init?.body) w.saved.push(JSON.parse(e.init.body))
      return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(w.progress) } }
    }
    // Like the real server, the revision moves whenever the steps change.
    const body = JSON.stringify(w.steps)
    if (body !== seen) { seen = body; version += 1 }
    const current = w.rev === null ? null : `${w.rev}.${version}`
    const asked = new URL(e.url).searchParams.get('rev')
    if (current !== null && asked === current) return { value: { status: 304, ok: false, headers: { 'x-sidecar-rev': current }, text: '' } }
    w.stepFetches += 1
    return { value: { status: 200, ok: true, headers: current === null ? {} : { 'x-sidecar-rev': current }, text: body } }
  })
  return w
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the engine test kit types live outside the repo build
async function start($: any, w: World) {
  await $.session.start({ source: 'startup', cwd: '/work/shop', surface: 'terminal' })
  await w.clock.settle()
}

test('locates the server and polls the session steps with the token', async ($, on) => {
  const w = world(on, [step(1, 'install', 'running')])
  await start($, w)
  expect(w.runs[0]?.at(-1)).toMatch(/dist\/locate\.cjs$/)
  expect(w.urls).toContain('http://127.0.0.1:7391/api/sessions/S1/steps')
  expect(w.statuses.at(-1)).toBe('◢ 001 BUILDING BLOCKS · PNPM ADD STRIPE ●')
})

test('no toasts for steps that were there on the first poll, then one per milestone', async ($, on) => {
  const w = world(on, [step(1, 'test', 'failed')])
  await start($, w)
  expect(w.toasts).toEqual([])
  w.steps = [step(1, 'test', 'failed'), step(2, 'test', 'ok')]
  await w.clock.advance(1000)
  expect(w.toasts).toEqual(['✓ TESTS PASSED · 002'])
  await w.clock.advance(1000)
  expect(w.toasts).toEqual(['✓ TESTS PASSED · 002'])
})

test('/sidecar web, off and on', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  await start($, w)
  expect(await $.command.run({ command: 'sidecar', args: 'web' } as never)).toMatchObject({ text: expect.stringContaining('http://localhost:7391') })
  await $.command.run({ command: 'sidecar', args: 'off' } as never)
  w.steps = [step(1, 'install', 'ok'), step(2, 'deploy', 'ok')]
  await w.clock.advance(1000)
  expect(w.toasts).toEqual([])
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await band.find({ text: /Caption 2/ })).toBeUndefined()
  await $.command.run({ command: 'sidecar', args: 'on' } as never)
  await band.redraw()
  expect(await band.find({ text: /Caption 2/ })).toBeDefined()
  expect(await $.command.run({ command: 'sidecar', args: 'nope' } as never)).toMatchObject({ text: expect.stringContaining('/sidecar web') })
})

for (const surface of SURFACES) {
  test(`pane on ${surface}: readout, latest card, offline strip`, async ($, on) => {
    const w = world(on, [step(1, 'install', 'ok'), step(2, 'install', 'running', { explanation: { plain: 'Adds the Stripe kit.', why: 'Payments.', concept: null, decision: null } })])
    await start($, w)
    await $.command.run({ command: 'sidecar', args: '' } as never)
    const pane = await $.ui.mount({ plugin: PLUGIN, surface, component: 'Pane', props: {} as never, requestId: 'sidecar', viewport: { columns: 80, rows: 30 } })
    expect(await pane.find({ text: /Adds the Stripe kit\./ })).toBeDefined()
    expect(await pane.find({ text: /002/ })).toBeDefined()
    const svgs = await pane.findAll({ type: 'Svg' })
    expect(svgs.length).toBe(surface === 'desktop' ? 1 : 0)
    w.online = false
    await w.clock.advance(1000)
    await pane.redraw()
    expect(await pane.find({ text: /SIDECAR OFFLINE/ })).toBeDefined()
    expect(w.statuses.at(-1)).toBeUndefined()
  })

  test(`band on ${surface}: shows the latest explanation, hides on a survey and on Hide`, async ($, on) => {
    const w = world(on, [step(1, 'install', 'ok', { explanation: { plain: 'Adds Stripe.', why: 'x', concept: null, decision: null } })])
    await start($, w)
    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: { hasSurvey: false } as never })
    expect(await band.find({ text: /Adds Stripe\./ })).toBeDefined()
    const survey = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: { hasSurvey: true } as never })
    expect(await survey.find({ text: /Adds Stripe\./ })).toBeUndefined()
    await band.press({ key: 'hide' })
    expect(await band.find({ text: /Adds Stripe\./ })).toBeUndefined()
  })
}

test('no band before the first step', async ($, on) => {
  const w = world(on, [])
  await start($, w)
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await band.find({ text: /OPEN WORKSTATION/ })).toBeUndefined()
})

test('relocates after going offline and starts the server once', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  await start($, w)
  w.online = false
  for (let i = 0; i < 4; i++) await w.clock.advance(5000)
  const locates = w.runs.filter((r) => r.some((a) => a.endsWith('locate.cjs'))).length
  const starts = w.runs.filter((r) => r.some((a) => a.endsWith('start-server.cjs'))).length
  expect(locates).toBeGreaterThanOrEqual(3)
  expect(starts).toBe(1)
  w.online = true
  w.port = 7392
  await w.clock.advance(5000)
  expect(w.urls.at(-1)).toMatch(/^http:\/\/127\.0\.0\.1:7392\//)
  expect(w.statuses.at(-1)).toMatch(/^◢ 001 /)
})

test('review C1: a failed first poll does not turn history into toasts', async ($, on) => {
  const w = world(on, [step(1, 'test', 'failed'), step(2, 'deploy', 'ok')])
  w.online = false
  await start($, w)
  w.online = true
  for (let i = 0; i < 3; i++) await w.clock.advance(5000)
  expect(w.statuses.at(-1)).toMatch(/^◢ 002 /)
  expect(w.toasts).toEqual([])
})

test('review C2: after /clear the mod follows the new session id, fresh', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  await start($, w)
  await $.command.run({ command: 'sidecar', args: 'off' } as never)
  w.sid = 'S2'
  w.steps = [step(1, 'test', 'failed'), step(2, 'test', 'failed'), step(3, 'install', 'running')]
  await w.clock.advance(1000)
  await w.clock.advance(1000)
  expect(w.urls.at(-1)).toMatch(/\/api\/(sessions\/S2\/steps|explainer)$/)
  expect(w.urls.some((u) => u.includes('/api/sessions/S2/steps'))).toBe(true)
  expect(w.statuses.at(-1)).toMatch(/^◢ 003 /)
  expect(w.toasts).toEqual([])
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await band.find({ text: /Caption 3/ })).toBeDefined()
})

test('review I1: the scene timer stops when the pane goes offline', async ($, on) => {
  const w = world(on, [step(1, 'install', 'running')])
  await start($, w)
  await $.command.run({ command: 'sidecar', args: 'off' } as never)
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  const pane = await $.ui.mount({ plugin: PLUGIN, surface: 'desktop', component: 'Pane', props: {} as never, requestId: 'sidecar', viewport: { columns: 80, rows: 30 } })
  expect((await pane.findAll({ type: 'Svg' })).length).toBe(1)
  w.online = false
  await w.clock.advance(1000)
  await pane.redraw()
  expect(await pane.find({ text: /SIDECAR OFFLINE/ })).toBeDefined()
  const before = w.renders
  await w.clock.advance(3000)
  expect(w.renders - before).toBeLessThan(3)
  expect(band).toBeDefined()
})

test('review I2: a server that never answers does not hold up the session or stop polling', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  w.hang = true
  await $.session.start({ source: 'startup', cwd: '/work/shop', surface: 'terminal' })
  w.hang = false
  for (let i = 0; i < 4; i++) await w.clock.advance(5000)
  expect(w.statuses.at(-1)).toMatch(/^◢ 001 /)
})

test('plan 5: an unchanged revision is not downloaded again', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  await start($, w)
  const after = w.stepFetches
  for (let i = 0; i < 5; i++) await w.clock.advance(1000)
  expect(w.stepFetches).toBe(after)
  expect(w.urls.slice(-2).some((u) => u.includes('?rev=r1'))).toBe(true)
  w.rev = 'r2'
  w.steps = [step(1, 'install', 'ok'), step(2, 'install', 'running')]
  await w.clock.advance(1000)
  expect(w.stepFetches).toBe(after + 1)
  expect(w.statuses.at(-1)).toMatch(/^◢ 002 /)
})

test('plan 5: no header, full fetch every time', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  w.rev = null
  await start($, w)
  const after = w.stepFetches
  for (let i = 0; i < 3; i++) await w.clock.advance(1000)
  expect(w.stepFetches).toBe(after + 3)
  expect(w.urls.some((u) => u.includes('?rev='))).toBe(false)
})

test('plan 5: a failing explainer does not mark the mod offline', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  w.explainerDown = true
  await start($, w)
  expect(w.statuses.at(-1)).toMatch(/^◢ 001 /)
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await band.find({ text: /Caption 1/ })).toBeDefined()
})

test('plan 5: offline for a minute slows to thirty seconds', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok')])
  await start($, w)
  w.online = false
  await w.clock.advance(65_000)
  const locates = () => w.runs.filter((r) => r.some((a) => a.endsWith('locate.cjs'))).length
  const before = locates()
  await w.clock.advance(29_000)
  expect(locates() - before).toBeLessThanOrEqual(1)
})

test('plan 5: a malformed earlier scene still draws the latest scene on desktop', async ($, on) => {
  const w = world(on, [step(1, 'install', 'ok', { scene: { scene: 'x', cast: null, beats: [], caption: 'c' } }), step(2, 'install', 'running')])
  await start($, w)
  const pane = await $.ui.mount({ plugin: PLUGIN, surface: 'desktop', component: 'Pane', props: {} as never, requestId: 'sidecar', viewport: { columns: 80, rows: 30 } })
  expect((await pane.findAll({ type: 'Svg' })).length).toBe(1)
})

const asked = (n: number) => step(n, 'prompt', 'ok', { toolName: 'UserPrompt', input: { prompt: 'go' } })
const migration = (n: number) => step(n, 'data', 'running', { toolName: 'Write', input: { file_path: 'db/migrations/2.sql', content: 'ALTER TABLE orders ADD COLUMN discount int' } })

for (const surface of SURFACES) {
  test(`learning on ${surface}: a question while Claude works, a hint, then the idea`, async ($, on) => {
    const w = world(on, [])
    await start($, w)
    w.steps = [asked(1), migration(2)]
    await w.clock.advance(1000)
    const band = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: { hasSurvey: false } as never })
    expect(await band.find({ text: /10,000 old orders/ })).toBeDefined()
    await band.press({ key: 'answer-3' })
    expect(await band.find({ text: /Not quite\..*Hint:/ })).toBeDefined()
    expect(w.saved).toEqual([])
    await band.press({ key: 'answer-1' })
    await w.clock.settle()
    expect(await band.find({ text: /^Yes\./ })).toBeDefined()
    expect(w.saved).toEqual([{ done: 'add-column' }])
    await band.press({ key: 'close' })
    expect(await band.find({ text: /Caption 2/ })).toBeDefined()
    expect(w.saved.length).toBe(1)
  })
}

test('learning: digits are armed only while Claude works, so a reply to Claude is never taken', async ($, on) => {
  const w = world(on, [])
  await start($, w)
  w.steps = [asked(1), migration(2)]
  await w.clock.advance(1000)
  const mount = (isWorking: boolean) => $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isWorking } as never })
  const hotkeys = async (isWorking: boolean) => (await (await mount(isWorking)).findAll({ type: 'Button' })).map((b: { props: { hotkey?: string } }) => b.props.hotkey)
  expect(await hotkeys(true)).toEqual(['1', '2', '3', '0'])
  expect(await hotkeys(false)).toEqual([undefined, undefined, undefined, undefined])
  expect(await (await mount(false)).find({ text: /\/sidecar 1/ })).toBeDefined()
})

test('learning: answers by command, and the pane shows the question', async ($, on) => {
  const w = world(on, [])
  await start($, w)
  w.steps = [asked(1), migration(2)]
  await w.clock.advance(1000)
  const pane = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'Pane', props: {} as never, requestId: 'sidecar', viewport: { columns: 80, rows: 30 } })
  expect(await pane.find({ text: /10,000 old orders/ })).toBeDefined()
  expect(await $.command.run({ command: 'sidecar', args: '1' } as never)).toMatchObject({ text: expect.stringContaining('Yes.') })
  expect(await $.command.run({ command: 'sidecar', args: '1' } as never)).toMatchObject({ text: expect.stringContaining('no question') })
})

test('learning: quiet for history, settled questions, off, and a server without the route', async ($, on) => {
  const w = world(on, [asked(1), migration(2)])
  w.progress = 'not json we know'
  await start($, w)
  const band = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await band.find({ text: /10,000/ })).toBeUndefined()
  await $.command.run({ command: 'sidecar', args: 'learn off' } as never)
  expect(w.saved).toEqual([{ off: true }])
  w.steps = [asked(1), migration(2), asked(3), migration(4)]
  await w.clock.advance(1000)
  await band.redraw()
  expect(await band.find({ text: /10,000/ })).toBeUndefined()
  await $.command.run({ command: 'sidecar', args: 'learn on' } as never)
  w.steps = [...w.steps, migration(5)]
  await w.clock.advance(1000)
  await band.redraw()
  expect(await band.find({ text: /10,000/ })).toBeDefined()
  await $.command.run({ command: 'sidecar', args: 'skip' } as never)
  w.steps = [...w.steps, asked(6), migration(7)]
  await w.clock.advance(1000)
  await band.redraw()
  expect(await band.find({ text: /10,000/ })).toBeUndefined()
})
