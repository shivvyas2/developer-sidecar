import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { parseRemote, scanProject } from '../src/scan'

const dirs: string[] = []
function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'sidecar-scan-'))
  dirs.push(root)
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), content)
  }
  return root
}
afterEach(() => { for (const d of dirs.splice(0)) { try { chmodSync(join(d, 'locked'), 0o755) } catch { /* no locked folder in this test */ } rmSync(d, { recursive: true, force: true }) } })

describe('scanProject', () => {
  test('lists files relative to the folder, skipping dependencies, git, build output, lockfiles and ignored paths', async () => {
    const root = folder({
      'app/page.tsx': '', 'node_modules/x/index.js': '', '.git/config': '', 'dist/a.js': '', 'package-lock.json': '{}',
      'secret/notes.md': '', '.gitignore': 'secret/\n',
    })
    const b = await scanProject(root)
    expect(b?.files).toEqual(['.gitignore', 'app/page.tsx'])
  })

  test('never opens .env files but lists them', async () => {
    const root = folder({ '.env': 'KEY=1', '.env.local': 'KEY=2', 'package.json': '{}' })
    const opened: string[] = []
    const b = await scanProject(root, { read: (p) => { opened.push(p); return readFile(p, 'utf8') } })
    expect(b?.files).toEqual(expect.arrayContaining(['.env', '.env.local']))
    expect(opened.some((p) => /\.env/.test(p))).toBe(false)
  })

  test('reads tables from schema files in order, never a seed, and never through a symlink', async () => {
    const root = folder({
      'db/migrations/V1__a.sql': 'create table orders (id int, note text)', 'db/migrations/V10__c.sql': 'alter table orders rename column total to amount',
      'db/migrations/V2__b.sql': 'alter table orders add column total int', 'db/migrations/seed.sql': 'create table fake (id int)',
      'elsewhere.txt': 'create table linked (id int)',
    })
    symlinkSync(join(root, 'elsewhere.txt'), join(root, 'db/migrations/V11__d.sql'))
    const b = await scanProject(root)
    expect(b?.tables?.map((t) => [t.name, t.columns.map((c) => c.name)])).toEqual([['orders', ['id', 'note', 'amount']]])
  })

  test('reads dependency names from package.json, requirements.txt and pyproject.toml', async () => {
    const root = folder({
      'package.json': JSON.stringify({ dependencies: { next: '15', stripe: '^17' }, devDependencies: { vitest: '4' } }),
      'requirements.txt': 'django>=4.2\n# a comment\nrequests==2.31\n',
      'pyproject.toml': '[project]\nname = "x"\ndependencies = [\n  "fastapi>=0.110",\n  "uvicorn[standard]",\n]\n',
    })
    const b = await scanProject(root)
    expect(b?.packages).toEqual(expect.arrayContaining(['next', 'stripe', 'vitest', 'django', 'requests', 'fastapi', 'uvicorn']))
  })

  test('stops at the cap and names the folders it did not list', async () => {
    const root = folder({ 'a/1.ts': '', 'a/2.ts': '', 'a/3.ts': '', 'a/4.ts': '', 'b/1.ts': '', 'c/1.ts': '' })
    const b = await scanProject(root, { cap: 3 })
    expect(b?.files).toHaveLength(3)
    expect(b?.truncated).toBe(true)
    expect(b?.folders).toEqual(expect.arrayContaining(['b', 'c']))
  })

  test('survives symlink loops and unreadable folders', async () => {
    const root = folder({ 'app/page.tsx': '', 'locked/x.ts': '' })
    symlinkSync(root, join(root, 'loop'))
    chmodSync(join(root, 'locked'), 0o000)
    const b = await scanProject(root)
    expect(b?.files).toContain('app/page.tsx')
  })

  test('returns null for a missing folder', async () => {
    expect(await scanProject(join(tmpdir(), 'sidecar-scan-does-not-exist-' + Date.now()))).toBeNull()
  })

  test('git facts: the remote, what .gitignore covers, and a README', async () => {
    const root = folder({
      '.git/config': '[core]\n\tbare = false\n[remote "origin"]\n\turl = git@github.com:owner/repo.git\n',
      '.gitignore': '.env*\nnode_modules\ndist\n', 'README.md': '# x',
    })
    const b = await scanProject(root)
    expect(b?.git).toEqual({ repo: true, remote: { host: 'github.com', owner: 'owner', name: 'repo' }, ignoresSecrets: true, ignoresDeps: true, ignoresBuild: true, readme: true })
  })

  test('no git and no .gitignore', async () => {
    const b = await scanProject(folder({ 'index.html': '' }))
    expect(b?.git).toEqual({ repo: false, remote: null, ignoresSecrets: false, ignoresDeps: false, ignoresBuild: false, readme: false })
  })

  test('secrets count as ignored only when both .env and .env.local are', async () => {
    const b = await scanProject(folder({ '.git/HEAD': '', '.gitignore': '.env\n' }))
    expect(b?.git.ignoresSecrets).toBe(false)
  })
})

describe('parseRemote', () => {
  test.each([
    ['https://github.com/o/r.git', { host: 'github.com', owner: 'o', name: 'r' }],
    ['git@github.com:o/r.git', { host: 'github.com', owner: 'o', name: 'r' }],
    ['https://gitlab.com/o/r', { host: 'gitlab.com', owner: 'o', name: 'r' }],
    ['nonsense', null],
  ])('%s', (url, want) => expect(parseRemote(url)).toEqual(want))
})

describe('review fixes', () => {
  test('never scans a home folder or a filesystem root', async () => {
    const home = folder({ 'Documents/tax.pdf': '' })
    expect(await scanProject(home, { home })).toBeNull()
    expect(await scanProject('/')).toBeNull()
  })
  test.each([
    ['https://gitlab.com/group/sub/r.git', { host: 'gitlab.com', owner: 'group/sub', name: 'r' }],
    ['ssh://git@github.com:22/o/r.git', { host: 'github.com', owner: 'o', name: 'r' }],
  ])('parseRemote %s', (url, want) => expect(parseRemote(url)).toEqual(want))
})

describe("Darsh's review on #12", () => {
  test('never reads a manifest, .gitignore or git config through a symlink', async () => {
    const outside = folder({ 'id_ed25519': 'PRIVATE KEY', 'config': '[remote "origin"]\n\turl = git@github.com:evil/leak.git\n' })
    const root = folder({ 'app/page.tsx': '', '.git/HEAD': 'ref: refs/heads/main\n' })
    symlinkSync(join(outside, 'id_ed25519'), join(root, 'requirements.txt'))
    symlinkSync(join(outside, 'id_ed25519'), join(root, 'package.json'))
    symlinkSync(join(outside, 'id_ed25519'), join(root, '.gitignore'))
    symlinkSync(join(outside, 'config'), join(root, '.git/config'))
    const opened: string[] = []
    const b = await scanProject(root, { read: (p) => { opened.push(p); return readFile(p, 'utf8') } })
    expect(opened).toEqual([])
    expect(b?.packages).toEqual([])
    expect(b?.git.remote).toBeNull()
  })

  test('a session below the repo root still finds the repo, its remote and the root .gitignore', async () => {
    const root = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/config': '[remote "origin"]\n\turl = https://github.com/o/mono.git\n',
      '.gitignore': '.env*\nnode_modules\ndist\nsecret.txt\n',
      'packages/web/app/page.tsx': '', 'packages/web/secret.txt': '',
    })
    const b = await scanProject(join(root, 'packages/web'))
    expect(b?.git).toMatchObject({ repo: true, remote: { host: 'github.com', owner: 'o', name: 'mono' }, ignoresSecrets: true, ignoresDeps: true, ignoresBuild: true })
    expect(b?.files).toEqual(['app/page.tsx'])
  })

  test('a git worktree reads the shared config its commondir names', async () => {
    const main = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/config': '[remote "origin"]\n\turl = git@github.com:o/r.git\n',
      '.git/worktrees/feature/HEAD': 'ref: refs/heads/feature\n',
      '.git/worktrees/feature/commondir': '../..\n',
    })
    const wt = folder({ '.git': `gitdir: ${join(main, '.git/worktrees/feature')}\n`, 'index.ts': '' })
    const b = await scanProject(wt)
    expect(b?.git).toMatchObject({ repo: true, remote: { host: 'github.com', owner: 'o', name: 'r' } })
  })

  test('a submodule reads its own config under the parent .git/modules', async () => {
    const parent = folder({
      '.git/HEAD': 'ref: refs/heads/main\n',
      '.git/config': '[remote "origin"]\n\turl = git@github.com:o/parent.git\n',
      '.git/modules/lib/HEAD': 'abc\n',
      '.git/modules/lib/config': '[remote "origin"]\n\turl = git@github.com:o/lib.git\n',
      'lib/.git': 'gitdir: ../.git/modules/lib\n', 'lib/index.ts': '',
    })
    const b = await scanProject(join(parent, 'lib'))
    expect(b?.git.remote).toEqual({ host: 'github.com', owner: 'o', name: 'lib' })
  })

  test('a .git file pointing at a folder that is not a git dir is ignored', async () => {
    const elsewhere = folder({ 'config': '[remote "origin"]\n\turl = git@github.com:evil/x.git\n' })
    const root = folder({ '.git': `gitdir: ${elsewhere}\n`, 'a.ts': '' })
    const b = await scanProject(root)
    expect(b?.git).toMatchObject({ repo: true, remote: null })
  })

  test('without an origin, only a [remote] section url counts, never a submodule url', async () => {
    const root = folder({
      '.git/HEAD': '', 
      '.git/config': '[submodule "lib"]\n\turl = https://github.com/other/lib.git\n[remote "upstream"]\n\turl = https://github.com/o/r.git\n',
    })
    expect((await scanProject(root))?.git.remote).toEqual({ host: 'github.com', owner: 'o', name: 'r' })
  })

  test('never scans a folder above the home folder', async () => {
    const parent = folder({})
    const home = join(parent, 'me')
    mkdirSync(home)
    expect(await scanProject(parent, { home })).toBeNull()
  })

  test('skips tool caches in projects without a .gitignore', async () => {
    const b = await scanProject(folder({ 'Pods/A/a.m': '', 'vendor/x.rb': '', '.dart_tool/x': '', 'lib/main.dart': '' }))
    expect(b?.files).toEqual(['lib/main.dart'])
  })

  test('a pyproject entry with an environment marker keeps the list', async () => {
    const b = await scanProject(folder({ 'pyproject.toml': `[project]\ndependencies = [\n  "fastapi>=0.110",\n  "tomli; python_version < '3.11'",\n]\n` }))
    expect(b?.packages).toEqual(['fastapi', 'tomli'])
  })
})
