import { lstat, readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, parse, relative, resolve, sep } from 'node:path'
import ignore from 'ignore'
import { applySchema, isSchemaFile, type Baseline, type GitInfo, type SchemaTable } from '@sidecar/shared'

/**
 * One look at a session's project folder, so the city can draw the project as it already stands.
 * It lists file and folder names, and opens only the dependency manifests, `.gitignore`, `.git/config`
 * and database schema files, keeping just the names and types of tables and columns from those.
 * It never opens any other file, and never a `.env` file.
 */

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.turbo', 'coverage', '.venv', 'venv', '__pycache__',
  '.svelte-kit', '.vercel', '.cache', 'target',
  // build and tool caches that projects without a .gitignore still carry
  'vendor', 'Pods', '.gradle', '.terraform', '.dart_tool', '.expo', '.parcel-cache', '.pytest_cache', '.mypy_cache',
  '.tox', '.nuxt', '.angular', 'DerivedData',
])
const LOCKFILES = new Set([
  'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock', 'poetry.lock', 'uv.lock',
  'Cargo.lock', 'Gemfile.lock', 'composer.lock',
])
export const SCAN_CAP = 5000
/** Enough for years of migrations; a file past the size is a data dump, not a schema. */
const SCHEMA_FILES = 300
const SCHEMA_BYTES = 512 * 1024

export interface ScanOptions {
  /** Most files listed before the remaining folders stand in for theirs. */
  cap?: number
  now?: () => number
  /** Reads one of the few files the scan opens; injectable so tests can see what was opened. */
  read?: (path: string) => Promise<string>
  /** The person's home folder; never scanned. */
  home?: string
}

/** owner and name from an https or ssh remote URL, or null when it is not one. */
export function parseRemote(url: string): GitInfo['remote'] {
  // the owner may be a group path (gitlab.com/group/sub/repo); an ssh:// URL may name a port
  const m = url.trim().match(/^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|[^@/\s]+@)([^/:\s]+)(?::\d+)?[/:]((?:[^/\s]+\/)*?[^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/)
  return m ? { host: m[1]!.toLowerCase(), owner: m[2]!, name: m[3]! } : null
}

const nameOf = (spec: string): string => spec.trim().split(/[\s<>=!~;[(@]/)[0]!.trim()

function npmPackages(text: string): string[] {
  try {
    const pkg = JSON.parse(text) as Record<string, unknown>
    return ['dependencies', 'devDependencies'].flatMap((k) => (pkg[k] && typeof pkg[k] === 'object' ? Object.keys(pkg[k]) : []))
  } catch {
    return []
  }
}
const requirements = (text: string): string[] =>
  text.split('\n').map((l) => l.replace(/#.*/, '').trim()).filter((l) => l && !l.startsWith('-')).map(nameOf).filter(Boolean)
function pyproject(text: string): string[] {
  // the list ends at a bracket on its own line or after the last quoted entry, not at extras like uvicorn[standard]
  // an entry may hold the other quote, as in "tomli; python_version < '3.11'"
  const block = text.match(/^\s*dependencies\s*=\s*\[((?:\s*(?:"[^"]*"|'[^']*')\s*,?)*)\s*\]/m)?.[1] ?? ''
  return [...block.matchAll(/"([^"]+)"|'([^']+)'/g)].map((m) => nameOf((m[1] ?? m[2])!)).filter(Boolean)
}

async function isDir(path: string): Promise<boolean> {
  try { return (await stat(path)).isDirectory() } catch { return false }
}
/** True when `path` is a regular file and nothing on the way to it from `base` is a symlink. */
async function plainFile(base: string, path: string): Promise<boolean> {
  const parts = relative(base, path).split(sep)
  if (parts[0] === '..') return false
  let at = base
  for (const [i, part] of parts.entries()) {
    at = join(at, part)
    try {
      const s = await lstat(at)
      if (s.isSymbolicLink() || (i === parts.length - 1 ? !s.isFile() : !s.isDirectory())) return false
    } catch { return false }
  }
  return true
}

/**
 * Where git keeps this checkout's config. Walks up from the session folder to the repo root, so a
 * session in packages/web still finds its repo. In a worktree or submodule `.git` is a file naming
 * the real git folder; a worktree's config then lives in the shared folder its `commondir` names.
 */
async function findRepo(here: string, stopAt: string): Promise<{ root: string, configDir: string | null } | null> {
  for (let dir = here; ; dir = dirname(dir)) {
    // a repo at the home folder (dotfiles) is not this project's repo
    if (dir === stopAt) return null
    const dotGit = join(dir, '.git')
    const s = await lstat(dotGit).catch(() => null)
    if (s?.isDirectory()) return { root: dir, configDir: dotGit }
    if (s?.isFile()) {
      const target = (await readFile(dotGit, 'utf8').catch(() => '')).match(/^gitdir:\s*(.+)$/m)?.[1]?.trim()
      let gitDir = target ? resolve(dir, target) : null
      // only trust a folder that looks like git's own (it has HEAD), never one a .git file merely points at
      if (gitDir && !(await stat(join(gitDir, 'HEAD')).then((h) => h.isFile(), () => false))) gitDir = null
      const common = gitDir ? (await readFile(join(gitDir, 'commondir'), 'utf8').catch(() => '')).trim() : ''
      return { root: dir, configDir: gitDir && (common ? resolve(gitDir, common) : gitDir) }
    }
    if (dir === parse(dir).root) return null
  }
}

export async function scanProject(cwd: string, opts: ScanOptions = {}): Promise<Baseline | null> {
  if (!cwd || !(await isDir(cwd))) return null
  // a session started in the home folder, above it (/Users, /home) or at a root would walk
  // someone's personal files: skip it
  const here = resolve(cwd)
  const home = resolve(opts.home ?? homedir())
  if (here === home || home.startsWith(here + sep) || here === parse(here).root) return null
  const cap = opts.cap ?? SCAN_CAP
  // reads one file under `base`, refusing symlinks anywhere on the way: a repo may hold
  // `requirements.txt -> ~/.ssh/id_ed25519`, and git would happily commit that link
  const readIn = async (base: string, rel: string): Promise<string | null> => {
    const path = join(base, rel)
    if (!(await plainFile(base, path))) return null
    try { return await (opts.read ?? ((p: string) => readFile(p, 'utf8')))(path) } catch { return null }
  }
  const read = (rel: string) => readIn(here, rel)

  const repoAt = await findRepo(here, home)
  const below = repoAt && repoAt.root !== here ? relative(repoAt.root, here).split(sep).join('/') + '/' : ''
  const gitignore = await read('.gitignore')
  const rootGitignore = below ? await readIn(repoAt!.root, '.gitignore') : null
  const ig = ignore()
  if (gitignore) ig.add(gitignore)
  const rootIg = ignore()
  if (rootGitignore) rootIg.add(rootGitignore)
  // a path counts as ignored by this folder's .gitignore or, for a session below the repo root, the root's
  const ignored = (rel: string) => {
    try { return ig.ignores(rel) || (!!rootGitignore && rootIg.ignores(below + rel)) } catch { return false }
  }
  const anyGitignore = !!gitignore || !!rootGitignore

  const files: string[] = []
  const folders = new Set<string>()
  let truncated = false
  const queue = ['']
  while (queue.length) {
    const dir = queue.shift()!
    let entries
    try { entries = await readdir(join(cwd, dir), { withFileTypes: true }) } catch { continue }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      const rel = dir ? `${dir}/${e.name}` : e.name
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !ignored(`${rel}/`)) queue.push(rel)
      } else if (e.isFile() && !LOCKFILES.has(e.name) && !ignored(rel)) {
        if (files.length < cap) files.push(rel)
        else { truncated = true; if (dir) folders.add(dir.split('/')[0]!) }
      }
    }
    if (truncated) { for (const d of queue) folders.add(d.split('/')[0]!); break }
  }

  const packages = [...new Set([
    ...npmPackages((await read('package.json')) ?? ''),
    ...requirements((await read('requirements.txt')) ?? ''),
    ...pyproject((await read('pyproject.toml')) ?? ''),
  ])]

  const config = repoAt?.configDir ? await readIn(repoAt.configDir, 'config') : null
  // origin first, else any remote; only `url =` lines inside a [remote] section, never a submodule's
  const url = config?.match(/\[remote "origin"\][^[]*?url\s*=\s*(\S+)/)?.[1]
    ?? config?.match(/\[remote "[^"]*"\][^[]*?url\s*=\s*(\S+)/)?.[1]
  const git: GitInfo = {
    repo: !!repoAt,
    remote: url ? parseRemote(url) : null,
    ignoresSecrets: anyGitignore && ignored('.env') && ignored('.env.local'),
    ignoresDeps: anyGitignore && ignored('node_modules/'),
    ignoresBuild: anyGitignore && (ignored('dist/') || ignored('build/') || ignored('.next/')),
    readme: files.some((f) => /^readme(\.|$)/i.test(f)),
  }

  // oldest first, with V10 after V2; when there are too many, the newest would make no sense without the first
  let tables: SchemaTable[] = []
  const schemas = files.filter(isSchemaFile).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).slice(0, SCHEMA_FILES)
  for (const f of schemas) {
    const size = await lstat(join(here, f)).then((s) => s.size, () => Infinity)
    const text = size <= SCHEMA_BYTES ? await read(f) : null
    if (text) tables = applySchema(tables, text, f)
  }

  return { files: files.sort(), packages, tables, folders: [...folders].sort(), truncated, git, scannedAt: (opts.now ?? Date.now)() }
}
