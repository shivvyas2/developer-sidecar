/**
 * When the mod asks a question, and what it remembers of the answers. Pure: no engine, no Node, no DOM.
 * At most one question a turn, never one that was settled or skipped before, and nothing waits for an answer.
 */
import { answer, currentTurn, lessonFor, openLesson, type LessonProgress, type LessonStep, type OpenLesson } from '@sidecar/shared'

export interface Learning {
  off: boolean
  done: ReadonlySet<string>
  open?: OpenLesson
  /** The turn that had its question, or was already there when the mod loaded; null before the first look. */
  turn: string | null
}

export const freshLearning = (): Learning => ({ off: false, done: new Set(), turn: null })

/** An older server has no such route, and a bad answer must not stop the questions. */
export function withProgress(l: Learning, got: unknown): Learning {
  const p = (got ?? {}) as Partial<LessonProgress>
  const done = Array.isArray(p.done) ? p.done.filter((x) => typeof x === 'string') : []
  return { ...l, off: p.off === true, done: new Set([...l.done, ...done]) }
}

const shut = ({ open: _open, ...rest }: Learning): Learning => rest

/** Called with every new look at the steps. A new prompt puts an unanswered question away. */
export function look(l: Learning, steps: readonly LessonStep[]): Learning {
  const turn = currentTurn(steps).id
  if (l.turn === null) return { ...l, turn }
  if (l.turn === turn) return l
  // `turn` moves on only once a question is asked, so a quiet turn is looked at again as it grows
  const lesson = l.off ? undefined : lessonFor(steps, l.done)
  return lesson ? { ...l, turn, open: openLesson(lesson) } : shut(l)
}

/** `settled` is the lesson to remember, once there is nothing left to answer. */
export function reply(l: Learning, option: number): { next: Learning; settled?: string } {
  if (!l.open) return { next: l }
  const open = answer(l.open, option)
  if (!open.settled || l.open.settled) return { next: { ...l, open } }
  const id = open.lesson.id
  return { next: { ...l, open, done: new Set([...l.done, id]) }, settled: id }
}

/** Skips an open question, or puts a settled one away. */
export function close(l: Learning): { next: Learning; settled?: string } {
  if (!l.open) return { next: l }
  const id = l.open.lesson.id
  const next = { ...shut(l), done: new Set([...l.done, id]) }
  return l.done.has(id) ? { next } : { next, settled: id }
}

export const setOff = (l: Learning, off: boolean): Learning => ({ ...shut(l), off })

/** The open question as text, for the answer to a command. */
export function asText({ lesson, said, settled }: OpenLesson): string {
  const options = settled ? [] : lesson.options.map((o, i) => `${i + 1}  ${o.text}`)
  return [said?.text ?? lesson.story, ...options].join('\n')
}
