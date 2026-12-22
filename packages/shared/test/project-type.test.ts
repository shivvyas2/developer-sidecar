import { describe, expect, it } from 'vitest'
import { humanize, partsFor, signalsIn, sortByType, type ProjectPart } from '../src'

const part = (type: ProjectPart['type'], root = ''): ProjectPart => ({ type, root, because: 'test' })
const named = (rel: string, ...parts: ProjectPart[]) => { const s = sortByType(rel, parts, humanize); return s && `${s.kind}: ${s.name}` }

describe('signalsIn', () => {
  it('puts a strong hint in its folder and an Xcode project beside its code', () => {
    expect(signalsIn(['api/pom.xml', 'mobile/Shop.xcodeproj/project.pbxproj', 'infra/main.tf', 'web/vite.config.ts'])).toEqual([
      { type: 'java', root: 'api', file: 'api/pom.xml', strong: true },
      { type: 'ios', root: 'mobile', file: 'mobile/Shop.xcodeproj/project.pbxproj', strong: true },
      { type: 'cloud', root: 'infra', file: 'infra/main.tf', strong: true },
      { type: 'web', root: 'web', file: 'web/vite.config.ts', strong: true },
    ])
  })
  it('reads a lone source file as a weak hint about the whole repo', () => {
    expect(signalsIn(['scripts/icon.swift', 'README.md'])).toEqual([{ type: 'ios', root: '', file: 'scripts/icon.swift', strong: false }])
  })
})

describe('sortByType', () => {
  it('sorts an iPhone app into screens, checks and services', () => {
    expect(named('Shop/CartView.swift', part('ios'))).toBe('page: Cart screen')
    expect(named('ShopTests/CartTests.swift', part('ios'))).toBe('checks: Cart checks')
    expect(named('Shop/SupabaseClient.swift', part('ios'))).toBe('service: Supabase')
    expect(named('Shop/Price.swift', part('ios'))).toBe('code: Price')
  })
  it('sorts a Java API by what each class does, not by its folder', () => {
    const api = part('java', 'api')
    expect(named('api/src/main/java/shop/OrderController.java', api)).toBe('backend: Order endpoint')
    expect(named('api/src/main/java/shop/OrderService.java', api)).toBe('backend: Order rules')
    expect(named('api/src/main/java/shop/OrderRepository.java', api)).toBe('data: Order records')
    expect(named('api/src/test/java/shop/OrderFlowTest.java', api)).toBe('checks: Order flow checks')
    expect(named('api/src/main/resources/db/migration/V1__orders.sql', api)).toBe('data: Database tables')
  })
  it('names the cloud when the setup file gives it away', () => {
    const infra = part('cloud', 'infra')
    expect(named('infra/cdk.json', infra)).toBe('service: AWS')
    expect(named('infra/cloudbuild.yaml', infra)).toBe('service: Google Cloud')
    expect(named('infra/main.tf', infra)).toBe('service: Cloud setup')
  })
  it('leaves files outside a part, and web files, to the general rules', () => {
    expect(named('web/src/App.tsx', part('java', 'api'), part('web', 'web'))).toBeNull()
  })
  it('asks the deepest folder first', () => {
    expect(partsFor('apps/ios/A.swift', [part('web'), part('ios', 'apps/ios')]).map((p) => p.type)).toEqual(['ios', 'web'])
  })
})
