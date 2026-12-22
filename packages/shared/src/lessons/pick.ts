import { isRecord } from '../hook-payload'
import { fileOf, str } from '../input'
import { segments } from '../shell'
import type { FeedStep } from '../step'
import { LESSONS } from './bank'
import type { Lesson, Trigger, Verdict } from './lesson'

export type LessonStep = Pick<FeedStep, 'id' | 'category' | 'toolName' | 'input'>

/** Tests and documents talk about things without doing them. */
const TALK = /\.(md|mdx|txt)$|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)(__tests__|e2e|src\/test)\//
const WRITES = new Set(['Write', 'Edit', 'MultiEdit'])

/** What Claude put in the file: a whole file, one edit, or several. */
function written(input: Record<string, unknown>): string {
  const edits = Array.isArray(input.edits) ? input.edits.filter(isRecord).map((e) => str(e.new_string)) : []
  return [str(input.content), str(input.new_string), ...edits].join('\n')
}

function fits(t: Trigger, s: LessonStep): boolean {
  const input = isRecord(s.input) ? s.input : {}
  if (t.command) return s.toolName === 'Bash' && segments(str(input.command)).some((p) => t.command!.test(p.trim()))
  // only what Claude writes: reading a file is not a decision
  const path = fileOf(input)
  if (!WRITES.has(s.toolName) || TALK.test(path)) return false
  return (!t.path || t.path.test(path)) && (!t.text || t.text.test(written(input)))
}

/** The turn under way: the newest prompt's id, and the steps since. */
export function currentTurn(steps: readonly LessonStep[]): { id: string; steps: readonly LessonStep[] } {
  const at = steps.findLastIndex((s) => s.category === 'prompt')
  return { id: steps[at]?.id ?? '', steps: steps.slice(at + 1) }
}

/** The first lesson, by the bank's order, that fits something Claude did this turn and was not asked before. */
export function lessonFor(steps: readonly LessonStep[], asked: ReadonlySet<string>): Lesson | undefined {
  const turn = currentTurn(steps).steps
  return LESSONS.find((l) => !asked.has(l.id) && turn.some((s) => l.when.some((t) => fits(t, s))))
}

/** A question on screen: what was said about the last answer, and whether it is settled. */
export interface OpenLesson { lesson: Lesson; tries: number; said?: { verdict: Verdict; text: string }; settled: boolean }

export const openLesson = (lesson: Lesson): OpenLesson => ({ lesson, tries: 0, settled: false })

const OPENING: Record<Verdict, string> = { good: 'Yes.', fair: 'That can work.', wrong: 'Not quite.' }

/** Answers with option `n`, counted from 1. A first wrong answer gets a hint and another try; the second gets the idea. */
export function answer(open: OpenLesson, n: number): OpenLesson {
  const option = open.lesson.options[n - 1]
  if (!option || open.settled) return open
  const { verdict, reply } = option
  const again = verdict === 'wrong' && open.tries === 0
  const text = `${OPENING[verdict]} ${reply} ${again ? `Hint: ${open.lesson.hint}` : open.lesson.idea}`
  return { ...open, tries: open.tries + 1, said: { verdict, text }, settled: !again }
}
