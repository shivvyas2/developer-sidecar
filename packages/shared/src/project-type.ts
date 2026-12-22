import { basename } from './input'
import type { MapKind } from './project-map'
import { detectVendor } from './vendors'

/**
 * What kind of project this is, worked out from file names alone. One repo can hold several: an API
 * in Java beside a website. Each type sorts files by its own rules, so a rule for one language never
 * changes how another one reads.
 */

export type ProjectType = 'web' | 'ios' | 'java' | 'cloud'

/** One file that hints at a type. A strong one (pom.xml) settles it; a weak one (a lone .swift file) does not. */
export interface TypeSignal { type: ProjectType; root: string; file: string; strong: boolean }

/** A folder of the repo and the type of project in it. `root` is '' for the whole repo; `because` is the file that settled it. */
export interface ProjectPart { type: ProjectType; root: string; because: string }

const folderOf = (rel: string) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '')

const STRONG: Array<[RegExp, ProjectType]> = [
  [/(^|\/)(next|vite|nuxt|astro|svelte|remix|angular)(\.config)?\.([cm]?[jt]s|json)$/, 'web'],
  [/(^|\/)Package\.swift$/, 'ios'],
  [/(^|\/)(pom\.xml|build\.gradle(\.kts)?)$/, 'java'],
  [/\.tf$|(^|\/)(cdk\.json|serverless\.ya?ml|samconfig\.toml|cloudbuild\.ya?ml)$/, 'cloud'],
]
const WEAK: Array<[RegExp, ProjectType]> = [
  [/(^|\/)package\.json$|\.html$/, 'web'],
  [/\.swift$/, 'ios'],
  [/\.java$/, 'java'],
]

/** Every hint in the file list, in file order. A weak hint speaks for the whole repo, a strong one for its folder. */
export function signalsIn(files: readonly string[]): TypeSignal[] {
  const out: TypeSignal[] = []
  for (const file of files) {
    // an Xcode project is a folder; the app's code sits beside it
    const xcode = file.match(/^(.*?)[^/]+\.xcodeproj\/project\.pbxproj$/)
    if (xcode) { out.push({ type: 'ios', root: xcode[1]!.replace(/\/$/, ''), file, strong: true }); continue }
    const strong = STRONG.find(([re]) => re.test(file))
    if (strong) { out.push({ type: strong[1], root: folderOf(file), file, strong: true }); continue }
    const weak = WEAK.find(([re]) => re.test(file))
    if (weak) out.push({ type: weak[1], root: '', file, strong: false })
  }
  return out
}

/** True when `path` is `root` or sits under it. The slash matters: api-docs is not inside api. */
const inside = (path: string, root: string) => !root || path === root || path.startsWith(`${root}/`)
/** How many weak hints outside any known part make a project of their own. */
const ENOUGH_WEAK = 3

/** Which types of project the repo holds, and the folder each one lives in. */
export function detectTypes(signals: readonly TypeSignal[]): ProjectPart[] {
  const out: ProjectPart[] = []
  const strong = signals.filter((s) => s.strong)
  // weak hints first: an app around a package claims the whole repo, and the package then folds into it
  for (const type of new Set(signals.map((s) => s.type))) {
    const loose = signals.filter((s) => s.type === type && !s.strong && !strong.some((p) => p.type === type && inside(s.file, p.root)))
    if (loose.length >= ENOUGH_WEAK) out.push({ type, root: '', because: loose[0]!.file })
  }
  // shallow folders first, so a module folds into the project around it
  for (const s of [...strong].sort((a, b) => a.root.length - b.root.length)) {
    if (!out.some((p) => p.type === s.type && inside(s.root, p.root))) out.push({ type: s.type, root: s.root, because: s.file })
  }
  return out
}

/** The parts a file belongs to, the deepest folder first. */
export const partsFor = (rel: string, parts: readonly ProjectPart[]): ProjectPart[] =>
  parts.filter((p) => inside(rel, p.root)).sort((a, b) => b.root.length - a.root.length)

export interface Sorted { kind: MapKind; key: string; name: string }
type Rules = (rel: string, stem: string, words: (s: string) => string) => Sorted | null

const ios: Rules = (rel, stem, words) => {
  if (/\.xcdatamodeld?(\/|$)/.test(rel)) return { kind: 'data', key: 'tables', name: 'Database tables' }
  if (!/\.swift$/.test(rel) || stem === 'Package') return null
  if (/Tests?$/.test(stem) || /(^|\/)[^/]*Tests\//.test(rel)) return { kind: 'checks', key: rel, name: `${words(stem.replace(/(UI)?Tests?$/, '') || stem)} checks` }
  const vendor = detectVendor(stem)
  if (vendor) return { kind: 'service', key: vendor, name: vendor }
  const screen = stem.match(/^(.+?)(View|Screen|ViewController)$/)?.[1]
  if (screen) return { kind: 'page', key: `page:${rel}`, name: `${words(screen)} screen` }
  return { kind: 'code', key: rel, name: words(stem) }
}

const java: Rules = (rel, stem, words) => {
  if (/(^|\/)db\/migration\/.+\.sql$/.test(rel)) return { kind: 'data', key: 'tables', name: 'Database tables' }
  if (!/\.java$/.test(rel)) return null
  if (/(^|\/)src\/test\//.test(rel) || /(Tests?|IT)$/.test(stem)) return { kind: 'checks', key: rel, name: `${words(stem.replace(/(Tests?|IT)$/, '') || stem)} checks` }
  const records = stem.match(/^(.+?)(Repository|Entity|Dao)$/)?.[1]
  if (records) return { kind: 'data', key: `records:${records.toLowerCase()}`, name: `${words(records)} records` }
  const endpoint = stem.match(/^(.+?)(RestController|Controller|Resource|Endpoint)$/)?.[1]
  if (endpoint) return { kind: 'backend', key: `endpoint:${rel}`, name: `${words(endpoint)} endpoint` }
  const vendor = detectVendor(stem)
  if (vendor) return { kind: 'service', key: vendor, name: vendor }
  const service = stem.match(/^(.+?)Service(Impl)?$/)?.[1]
  if (service) return { kind: 'backend', key: `service:${service.toLowerCase()}`, name: `${words(service)} rules` }
  return { kind: 'code', key: rel, name: words(stem) }
}

/** A tool that only works with one cloud names it. Terraform works with any, so its files only do when their name says. */
const CLOUD_TOOLS: Array<[RegExp, string]> = [
  [/(^|\/)(cdk\.json|samconfig\.toml)$/, 'AWS'],
  [/(^|\/)cloudbuild\.ya?ml$/, 'Google Cloud'],
]
const cloud: Rules = (rel, stem) => {
  if (!/\.tf$|(^|\/)(cdk\.json|serverless\.ya?ml|samconfig\.toml|cloudbuild\.ya?ml)$/.test(rel)) return null
  const name = CLOUD_TOOLS.find(([re]) => re.test(rel))?.[1] ?? detectVendor(stem) ?? 'Cloud setup'
  return { kind: 'service', key: name, name }
}

/** The web has no entry: the general rules in project-map.ts were written for it. */
const RULES: Partial<Record<ProjectType, Rules>> = { ios, java, cloud }

/** Sorts a file by the rules of the project types it belongs to, or null when none of them has a say. */
export function sortByType(rel: string, parts: readonly ProjectPart[], words: (s: string) => string): Sorted | null {
  const stem = basename(rel).replace(/\.[^.]+$/, '')
  for (const p of partsFor(rel, parts)) {
    const hit = RULES[p.type]?.(rel, stem, words)
    if (hit) return hit
  }
  return null
}
