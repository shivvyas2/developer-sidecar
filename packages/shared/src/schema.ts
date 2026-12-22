/**
 * What a project's schema files say about its database: tables, columns, links and what a change would do.
 * Read from text alone, never from a database. It covers SQL migrations and Prisma, and skips what it can't read.
 */

export interface SchemaColumn { name: string; type: string }
export interface SchemaTable {
  name: string
  /** The file that last changed it. */
  file: string
  columns: SchemaColumn[]
  /** Tables this one points at. */
  links: string[]
}

/** Where the tables of a project are written down, and nowhere else: a data dump or an undo script would mislead. */
export const isSchemaFile = (rel: string): boolean =>
  /\.prisma$|(^|\/)(migrations?|drizzle)\/.*\.sql$|(^|\/)(schema|structure|init|tables)\.sql$/i.test(rel) && !/\.down\.sql$|(^|\/)(down|undo)\.sql$|(^|\/)U\d[^/]*\.sql$|seed|dump|backup/i.test(rel)

const NAME = /(?:(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|\w+)\s*\.\s*)?("[^"]+"|`[^`]+`|\[[^\]]+\]|\w+)/.source
const bare = (s: string) => s.replace(/^["`[]|["`\]]$/g, '')
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Splits at `sep` outside brackets and quoted names. */
function splitTop(text: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0, from = 0, quote = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quote) { if (c === quote) quote = '' }
    else if (c === '"' || c === '`') quote = c
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === sep && depth <= 0) { out.push(text.slice(from, i)); from = i + 1 }
  }
  return [...out, text.slice(from)].map((s) => s.trim()).filter(Boolean)
}

/** The statements of a SQL file, with comments, strings and function bodies blanked so their words never count. */
export function statements(sql: string): string[] {
  const plain = sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|\$(\w*)\$[\s\S]*?\$\1\$|'(?:[^']|'')*'/g, (m) => (m[0] === '-' || m[0] === '/' ? ' ' : "''"))
  return splitTop(plain, ';').map((s) => s.replace(/\s+/g, ' '))
}

type Change =
  | { do: 'create'; table: string; columns: SchemaColumn[]; links: string[] }
  | { do: 'drop' | 'empty' | 'delete-all'; table: string }
  | { do: 'rename'; table: string; to: string }
  | { do: 'add'; table: string; column: SchemaColumn; links: string[]; mustFill: boolean }
  | { do: 'remove'; table: string; column: string }
  | { do: 'rename-column'; table: string; column: string; to: string }
  | { do: 'retype'; table: string; column: string; type: string }
  | { do: 'link'; table: string; links: string[] }

const linksIn = (s: string): string[] => [...s.matchAll(new RegExp(`\\breferences\\s+${NAME}`, 'gi'))].map((m) => bare(m[1]!))
const typeOf = (rest: string): string =>
  rest.replace(/\s*\b(not\s+null|null|default|primary\s+key|references|unique|check|generated|constraint|collate|auto_?increment|comment|on)\b.*$/i, '').trim().toLowerCase().slice(0, 40)
const NOT_COLUMN = /^(constraint|primary\s+key|foreign\s+key|unique\s*(\(|key|index)|check\s*\(|exclude\b|like\b|(key|index|fulltext|spatial)\s+\S*\s*\()/i

function columnOf(line: string): SchemaColumn | null {
  const m = line.match(/^("[^"]+"|`[^`]+`|\[[^\]]+\]|\w+)\s*(.*)$/)
  return m && !NOT_COLUMN.test(line) ? { name: bare(m[1]!), type: typeOf(m[2]!) } : null
}

const at = (s: string, re: string) => s.match(new RegExp(`^${re}`, 'i'))

function changesOf(s: string): Change[] {
  let m = at(s, `create\\s+(?:(?:global\\s+|local\\s+)?(?:temp|temporary)\\s+|unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?${NAME}\\s*\\((.*)\\)[^)]*$`)
  if (m) {
    if (/^create\s+((global|local)\s+)?temp/i.test(s)) return []
    return [{ do: 'create', table: bare(m[1]!), columns: splitTop(m[2]!, ',').map(columnOf).filter((c) => c !== null), links: linksIn(m[2]!) }]
  }
  m = at(s, 'drop\\s+table\\s+(?:if\\s+exists\\s+)?(.*)$')
  if (m) return splitTop(m[1]!.replace(/\s+(cascade|restrict)$/i, ''), ',').flatMap((t) => { const n = at(t, NAME); return n ? [{ do: 'drop' as const, table: bare(n[1]!) }] : [] })
  m = at(s, `truncate\\s+(?:table\\s+)?(?:only\\s+)?${NAME}`)
  if (m) return [{ do: 'empty', table: bare(m[1]!) }]
  m = at(s, `delete\\s+from\\s+(?:only\\s+)?${NAME}(.*)$`)
  if (m) return /\bwhere\b/i.test(m[2]!) ? [] : [{ do: 'delete-all', table: bare(m[1]!) }]
  m = at(s, `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NAME}\\s+(.*)$`)
  if (!m) return []
  const table = bare(m[1]!)
  return splitTop(m[2]!, ',').flatMap((act): Change[] => {
    let a = at(act, `rename\\s+to\\s+${NAME}`)
    if (a) return [{ do: 'rename', table, to: bare(a[1]!) }]
    a = at(act, `rename\\s+(?!constraint)(?:column\\s+)?${NAME}\\s+to\\s+${NAME}`)
    if (a) return [{ do: 'rename-column', table, column: bare(a[1]!), to: bare(a[2]!) }]
    a = at(act, `drop\\s+(?!constraint|index|key|primary|foreign)(?:column\\s+)?(?:if\\s+exists\\s+)?${NAME}`)
    if (a) return [{ do: 'remove', table, column: bare(a[1]!) }]
    a = at(act, `(?:alter|modify)\\s+(?:column\\s+)?${NAME}\\s+(?:set\\s+data\\s+type|type)\\s+(.*)$`)
    if (a) return [{ do: 'retype', table, column: bare(a[1]!), type: typeOf(a[2]!.replace(/\s+using\b.*$/i, '')) }]
    a = at(act, 'add\\s+(?:column\\s+)?(?:if\\s+not\\s+exists\\s+)?(.*)$')
    if (!a) return []
    const column = columnOf(a[1]!)
    if (!column) return linksIn(act).length ? [{ do: 'link', table, links: linksIn(act) }] : []
    return [{ do: 'add', table, column, links: linksIn(act), mustFill: /\bnot\s+null\b/i.test(act) && !/\b(default|generated|(big)?serial|identity)\b/i.test(act) }]
  })
}

/** `model Order { ... }` blocks: plain fields are columns, a `@relation(fields: ...)` field is a link. */
function prismaTables(text: string, file: string): SchemaTable[] {
  const models = [...text.replace(/\/\/[^\n]*/g, '').matchAll(/^\s*model\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm)]
  const names = new Set(models.map((m) => m[1]!))
  return models.map((m) => {
    const fields = [...m[2]!.matchAll(/^\s*(\w+)\s+(\w+)(\[\])?(.*)$/gm)]
    return {
      name: m[1]!, file,
      columns: fields.filter((f) => !names.has(f[2]!)).map((f) => ({ name: f[1]!, type: f[2]!.toLowerCase() })),
      links: [...new Set(fields.filter((f) => names.has(f[2]!) && /@relation\([^)]*fields/.test(f[4]!)).map((f) => f[2]!))],
    }
  })
}

const merge = (a: readonly string[], b: readonly string[]) => [...a, ...b.filter((x) => !a.some((y) => same(x, y)))]

/** Plays one schema file over the tables so far. Playing the same file twice changes nothing more. */
export function applySchema(tables: readonly SchemaTable[], text: string, file: string): SchemaTable[] {
  const all = new Map(tables.map((t) => [t.name.toLowerCase(), t]))
  if (/\.prisma$/i.test(file)) {
    for (const t of prismaTables(text, file)) all.set(t.name.toLowerCase(), t)
    return [...all.values()]
  }
  for (const c of statements(text).flatMap(changesOf)) {
    const key = c.table.toLowerCase()
    const t = all.get(key)
    // "create if not exists" on a table already there keeps the columns later files gave it
    if (c.do === 'create') { if (!t) all.set(key, { name: c.table, file, columns: c.columns, links: merge([], c.links) }) }
    else if (!t) continue
    else if (c.do === 'drop') all.delete(key)
    else if (c.do === 'rename') { all.delete(key); all.set(c.to.toLowerCase(), { ...t, name: c.to, file }) }
    else if (c.do === 'add') all.set(key, { ...t, file, columns: t.columns.some((x) => same(x.name, c.column.name)) ? t.columns : [...t.columns, c.column], links: merge(t.links, c.links) })
    else if (c.do === 'remove') all.set(key, { ...t, file, columns: t.columns.filter((x) => !same(x.name, c.column)) })
    else if (c.do === 'rename-column') all.set(key, { ...t, file, columns: t.columns.map((x) => (same(x.name, c.column) ? { ...x, name: c.to } : x)) })
    else if (c.do === 'retype') all.set(key, { ...t, file, columns: t.columns.map((x) => (same(x.name, c.column) ? { ...x, type: c.type } : x)) })
    else if (c.do === 'link') all.set(key, { ...t, file, links: merge(t.links, c.links) })
  }
  return [...all.values()]
}

const RISK: Partial<Record<Change['do'], number>> = { drop: 0, empty: 1, 'delete-all': 1, remove: 2, rename: 3, 'rename-column': 3, retype: 4 }
const riskOf = (c: Change): number => RISK[c.do] ?? (c.do === 'add' && c.mustFill ? 5 : 9)

/** A schema change in plain words, the riskiest first, and whether stored data or the running app could be hurt. */
export function describeChange(sql: string): { text: string; risky: boolean } | null {
  const every = statements(sql).flatMap(changesOf)
  // a table made in this file is still empty, so what follows can't hurt it
  const changes = every.filter((c, i) => c.do === 'create' || !every.slice(0, i).some((b) => b.do === 'create' && same(b.table, c.table)))
  const c = [...changes].sort((a, b) => riskOf(a) - riskOf(b))[0]
  if (!c) return null
  const more = changes.length > 1 ? ` (and ${changes.length - 1} more ${changes.length === 2 ? 'change' : 'changes'})` : ''
  const say = (text: string, risky = false) => ({ text: text + more, risky })
  switch (c.do) {
    case 'create': return say(`Making a table for ${c.table}`)
    case 'drop': return say(`Deleting the ${c.table} table and everything in it`, true)
    case 'empty': case 'delete-all': return say(`Emptying the ${c.table} table`, true)
    case 'remove': return say(`Removing ${c.column} from ${c.table}, with everything stored in it`, true)
    case 'rename': return say(`Renaming the ${c.table} table to ${c.to}: code using the old name will break`, true)
    case 'rename-column': return say(`Renaming ${c.column} to ${c.to} in ${c.table}: code using the old name will break`, true)
    case 'retype': return say(`Changing what kind of value ${c.column} holds in ${c.table}: old values must still fit`, true)
    case 'add': return c.mustFill
      ? say(`Adding ${c.column.name} to ${c.table}: it can't be blank, so this fails if the table already has rows`, true)
      : say(`Adding ${c.column.name} to ${c.table}`)
    case 'link': return say(`Linking ${c.table} to ${c.links.join(' and ')}`)
  }
}
