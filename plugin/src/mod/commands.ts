/** `/sidecar` and its subcommands (spec §7). */
export type SidecarCommand =
  | { kind: 'open' } | { kind: 'web' } | { kind: 'mute'; muted: boolean } | { kind: 'help' }
  | { kind: 'answer'; option: number } | { kind: 'skip' } | { kind: 'learn'; on: boolean }

export const HELP = 'Usage: /sidecar opens the pane. /sidecar web gives the workstation link. /sidecar off and /sidecar on hide or show the band, questions and toasts for this session. '
  + '/sidecar 1, 2 or 3 answers the question above the prompt and /sidecar skip passes on it. /sidecar learn off and /sidecar learn on stop or bring back the questions for good.'

export function parseCommand(args: string): SidecarCommand {
  const word = args.trim().toLowerCase().replace(/\s+/g, ' ')
  if (word === '') return { kind: 'open' }
  if (word === 'web') return { kind: 'web' }
  if (word === 'off') return { kind: 'mute', muted: true }
  if (word === 'on') return { kind: 'mute', muted: false }
  if (/^[1-3]$/.test(word)) return { kind: 'answer', option: Number(word) }
  if (word === 'skip') return { kind: 'skip' }
  if (word === 'learn off' || word === 'learn on') return { kind: 'learn', on: word === 'learn on' }
  return { kind: 'help' }
}
