/** The packages a project asks for by name, from the dependency list of each language. Names only, never versions. */

const nameOf = (spec: string): string => spec.trim().split(/[\s<>=!~;[(@]/)[0]!.trim()
const all = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]!)
/** "https://github.com/supabase/supabase-swift.git" is supabase-swift. */
const repoName = (url: string): string => url.replace(/\/+$/, '').replace(/\.git$/, '').split('/').pop()!

function npm(text: string): string[] {
  try {
    const pkg = JSON.parse(text) as Record<string, unknown>
    return ['dependencies', 'devDependencies'].flatMap((k) => (pkg[k] && typeof pkg[k] === 'object'
      // workspace:, file: and link: name the repo's own folders, not something it was given
      ? Object.entries(pkg[k]).filter(([, v]) => !/^(workspace|file|link|portal):/.test(String(v))).map(([name]) => name) : []))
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
const pom = (text: string): string[] =>
  all(text.replace(/<!--[\s\S]*?-->|<(build|dependencyManagement|exclusions)>[\s\S]*?<\/\1>/g, ''), /<dependency>[\s\S]*?<artifactId>\s*([^<\s]+)\s*<\/artifactId>/g)
const gradle = (text: string): string[] =>
  all(text.replace(/\/\/[^\n]*/g, ''), /\b(?:implementation|api|compileOnly|runtimeOnly|testImplementation|annotationProcessor|kapt|ksp)[\s(]+["'][^"':]+:([^"':]+)/g)
const goMod = (text: string): string[] =>
  all(text, /^\s*(?:require\s+)?([\w.-]+\.[a-z]+\/\S+)\s+v\S+\s*$/gm).map((p) => p.replace(/^[^/]+\//, '').replace(/\/v\d+$/, ''))
function cargo(text: string): string[] {
  let on = false
  return text.split('\n').flatMap((line) => {
    const head = line.match(/^\s*\[([^\]]+)\]/)
    if (head) { on = /(^|\.)(dev-|build-)?dependencies$/.test(head[1]!); return [] }
    const name = on ? line.match(/^\s*([\w-]+)\s*(\.workspace)?\s*=/)?.[1] : undefined
    return name && !/\bpath\s*=/.test(line) ? [name] : []
  })
}
const swift = (text: string): string[] => all(text.replace(/^\s*\/\/[^\n]*/gm, ''), /\.package\([^)]*?url:\s*"([^"]+)"/g).map(repoName)
const pods = (text: string): string[] => all(text, /^\s*pod\s+['"]([^'"/]+)/gm)
const xcode = (text: string): string[] => all(text, /\brepositoryURL\s*=\s*"([^"]+)"/g).map(repoName)

const READERS: ReadonlyArray<readonly [RegExp, (text: string) => string[]]> = [
  [/(^|\/)package\.json$/, npm], [/(^|\/)requirements\.txt$/, requirements], [/(^|\/)pyproject\.toml$/, pyproject],
  [/(^|\/)pom\.xml$/, pom], [/(^|\/)build\.gradle(\.kts)?$/, gradle], [/(^|\/)go\.mod$/, goMod], [/(^|\/)Cargo\.toml$/, cargo],
  [/(^|\/)Package\.swift$/, swift], [/(^|\/)Podfile$/, pods], [/\.xcodeproj\/project\.pbxproj$/, xcode],
]

export const isManifest = (rel: string): boolean => READERS.some(([re]) => re.test(rel))
export const packagesOf = (rel: string, text: string): string[] => [...new Set(READERS.find(([re]) => re.test(rel))?.[1](text) ?? [])]
