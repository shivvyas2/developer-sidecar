/** good: the usual answer. fair: works, with a cost worth knowing. wrong: it would hurt someone or something. */
export type Verdict = 'good' | 'fair' | 'wrong'

export interface LessonOption { text: string; verdict: Verdict; reply: string }

/** What the person has settled or skipped, by lesson id, and whether they turned the questions off. */
export interface LessonProgress { off: boolean; done: string[] }

/** Every field given must match one step. */
export interface Trigger {
  /** The file written or changed. */
  path?: RegExp
  /** One simple command, from its start. */
  command?: RegExp
  /** What Claude wrote into the file. */
  text?: RegExp
}

export type Topic = 'data' | 'security' | 'scale' | 'cloud' | 'shipping' | 'design' | 'phone' | 'ethics'

/**
 * One question about what Claude is doing right now: a small made-up situation, a choice, and what each choice
 * would lead to. Fixed copy, no model.
 */
export interface Lesson {
  id: string
  topic: Topic
  when: readonly Trigger[]
  story: string
  options: readonly LessonOption[]
  /** Points the way after a wrong answer, without giving it away. */
  hint: string
  /** The idea to keep, shown once the question is settled. */
  idea: string
}
