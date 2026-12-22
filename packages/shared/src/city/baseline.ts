import { z } from 'zod'

/** What the scan learned about version control, for the archive building and the GitHub guide. */
export const GitInfoSchema = z.object({
  repo: z.boolean(),
  remote: z.object({ host: z.string(), owner: z.string(), name: z.string() }).nullable(),
  ignoresSecrets: z.boolean(),
  ignoresDeps: z.boolean(),
  ignoresBuild: z.boolean(),
  readme: z.boolean(),
})
export type GitInfo = z.infer<typeof GitInfoSchema>

/**
 * A session's project folder as it stood when the session began: file paths relative to the folder,
 * dependency names from its manifests, and the folders that stood in for files past the scan's cap.
 */
export const BaselineSchema = z.object({
  files: z.array(z.string()),
  packages: z.array(z.string()),
  folders: z.array(z.string()),
  truncated: z.boolean(),
  git: GitInfoSchema,
  /** What the schema files say; missing from scans made before 0.3. */
  tables: z.array(z.object({
    name: z.string(), file: z.string(), links: z.array(z.string()),
    columns: z.array(z.object({ name: z.string(), type: z.string() })),
  })).optional(),
  scannedAt: z.number(),
})
export type Baseline = z.infer<typeof BaselineSchema>
