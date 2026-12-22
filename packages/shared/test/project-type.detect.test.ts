import { describe, expect, it } from 'vitest'
import { detectTypes, signalsIn } from '../src'

const types = (...files: string[]) => detectTypes(signalsIn(files)).map((p) => `${p.type}@${p.root || '.'}`).sort()

describe('detectTypes', () => {
  it('finds every project in a repo that holds several', () => {
    expect(types('api/pom.xml', 'web/vite.config.ts', 'infra/main.tf')).toEqual(['cloud@infra', 'java@api', 'web@web'])
  })
  it('counts a type once per folder, and names the file that settled it', () => {
    expect(types('infra/main.tf', 'infra/network.tf')).toEqual(['cloud@infra'])
    expect(detectTypes(signalsIn(['api/pom.xml']))[0]!.because).toBe('api/pom.xml')
  })
  it('folds a module into the project of the same type around it', () => {
    expect(types('pom.xml', 'billing/pom.xml')).toEqual(['java@.'])
  })
  it('does not let one stray file decide', () => {
    expect(types('next.config.ts', 'scripts/icon.swift')).toEqual(['web@.'])
    expect(types('scripts/icon.swift')).toEqual([])
  })
  it('accepts three weak hints when nothing strong says otherwise', () => {
    expect(types('A.swift', 'B.swift', 'C.swift')).toEqual(['ios@.'])
  })
  it('sees the app around a package, when three weak hints sit outside it', () => {
    // the Xcode project is git-ignored, so only the package inside the repo is a strong hint
    expect(types('Kit/Package.swift', 'Kit/Sources/Sound.swift', 'App/Home.swift', 'App/Player.swift', 'App/Noise.swift')).toEqual(['ios@.'])
    expect(types('Kit/Package.swift', 'Kit/A.swift', 'Kit/B.swift', 'Kit/C.swift')).toEqual(['ios@Kit'])
  })
})
