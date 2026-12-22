import { describe, expect, it, test } from 'vitest'
import { answer, lessonFor, LESSONS, openLesson, type LessonStep } from '../src'

let n = 0
const prompt = (): LessonStep => ({ id: `p${++n}`, category: 'prompt', toolName: 'UserPrompt', input: { prompt: 'go' } })
const bash = (command: string): LessonStep => ({ id: `b${++n}`, category: 'run', toolName: 'Bash', input: { command } })
const write = (file_path: string, content = ''): LessonStep => ({ id: `w${++n}`, category: 'create', toolName: 'Write', input: { file_path, content } })
const asks = (...steps: LessonStep[]) => lessonFor([prompt(), ...steps], new Set())?.id

describe('the bank', () => {
  test.each(LESSONS.map((l) => [l.id, l] as const))('%s is a fair question', (_id, l) => {
    expect(l.options.length).toBeGreaterThanOrEqual(2)
    expect(l.options.length).toBeLessThanOrEqual(3)
    expect(l.options.filter((o) => o.verdict === 'good')).toHaveLength(1)
    for (const text of [l.story, l.hint, l.idea, ...l.options.flatMap((o) => [o.text, o.reply])]) {
      expect(text.trim()).toBeTruthy()
      expect(text).not.toMatch(/\u2014/)
    }
    // the band above the prompt stays a few lines tall
    expect(l.story.length).toBeLessThanOrEqual(260)
    for (const o of l.options) expect(o.text.length).toBeLessThanOrEqual(48)
  })
  it('has no two lessons with one id', () => expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length))
  it('does not put the good answer in the same place every time', () => {
    const places = LESSONS.map((l) => l.options.findIndex((o) => o.verdict === 'good'))
    expect(new Set(places).size).toBeGreaterThan(1)
  })
})

describe('lessonFor', () => {
  test.each([
    ['db/migrations/2.sql', 'ALTER TABLE orders ADD COLUMN discount int', 'add-column'],
    ['db/migrations/3.sql', 'ALTER TABLE orders DROP COLUMN note', 'drop-column'],
    ['infra/main.tf', 'resource "aws_s3_bucket" "ids" {}', 'bucket'],
    ['infra/net.tf', 'resource "aws_vpc" "main" {}', 'infra-code'],
    ['api/src/main/java/shop/OrderService.java', 'class OrderService {}', 'layers'],
    ['ios/Shop/Photos.swift', 'let (d, _) = try await URLSession.shared.data(from: url)', 'screen-freeze'],
    ['app/api/orders/route.ts', 'export function GET() {}', 'api-limits'],
  ])('%s asks about %s', (file, text, id) => expect(asks(write(file, text))).toBe(id))

  test.each([
    ['gcloud run deploy shop', 'serverless'], ['cd infra && terraform apply', 'infra-code'],
    ['git push --force', 'force-push'], ['git push --force-with-lease', undefined], ['npm install dayjs', 'packages'], ['npm install', undefined],
    ['echo "terraform apply"', undefined],
  ])('%s asks %s', (command, id) => expect(asks(bash(command))).toBe(id))

  it('stays quiet about tests, documents and reading', () => {
    expect(asks(write('README.md', 'ADD COLUMN'), write('app/api/orders/route.test.ts', 'x'))).toBeUndefined()
    expect(lessonFor([prompt(), { id: 'r', category: 'read', toolName: 'Read', input: { file_path: 'main.tf' } }], new Set())).toBeUndefined()
  })
  it('looks at this turn only, and never asks the same one twice', () => {
    const old = write('main.tf')
    expect(lessonFor([prompt(), old, prompt()], new Set())).toBeUndefined()
    expect(lessonFor([prompt(), old], new Set(['infra-code']))).toBeUndefined()
  })
})

describe('answer', () => {
  const lesson = LESSONS.find((l) => l.id === 'add-column')!
  it('explains a good or fair answer and settles it', () => {
    expect(answer(openLesson(lesson), 1)).toMatchObject({ settled: true, said: { verdict: 'good' } })
    expect(answer(openLesson(lesson), 2).said!.text).toMatch(/^That can work\./)
  })
  it('gives a hint after one wrong answer, and the idea after two', () => {
    const once = answer(openLesson(lesson), 3)
    expect(once.settled).toBe(false)
    expect(once.said!.text).toContain(lesson.hint)
    expect(once.said!.text).not.toContain(lesson.idea)
    const twice = answer(once, 3)
    expect(twice.settled).toBe(true)
    expect(twice.said!.text).toContain(lesson.idea)
  })
  it('ignores a number that is not an option', () => {
    const open = openLesson(lesson)
    expect(answer(open, 9)).toBe(open)
  })
})
