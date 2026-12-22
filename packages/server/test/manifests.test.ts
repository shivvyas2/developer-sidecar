import { expect, test } from 'vitest'
import { isManifest, packagesOf } from '../src/manifests'

test.each([
  ['web/package.json', '{"dependencies":{"next":"15","@shop/ui":"workspace:*"},"devDependencies":{"vitest":"4"}}', ['next', 'vitest']],
  ['pom.xml', '<project><artifactId>shop</artifactId><dependencies><!-- <dependency><artifactId>old</artifactId></dependency> --><dependency><groupId>org.x</groupId><artifactId>spring-boot-starter-web</artifactId><exclusions><exclusion><artifactId>no</artifactId></exclusion></exclusions></dependency></dependencies><build><plugins><plugin><dependencies><dependency><artifactId>plug</artifactId></dependency></dependencies></plugin></plugins></build></project>', ['spring-boot-starter-web']],
  ['build.gradle.kts', 'dependencies {\n  implementation("com.stripe:stripe-java:24.0")\n  // implementation("a:b:1")\n  testImplementation \'org.junit:junit:5\'\n}', ['stripe-java', 'junit']],
  ['go.mod', 'module example.com/shop\ngo 1.23\nrequire (\n\tgithub.com/gin-gonic/gin v1.10.0\n\tgithub.com/stripe/stripe-go/v80 v80.1.0\n\tgolang.org/x/sys v0.1.0 // indirect\n)', ['gin-gonic/gin', 'stripe/stripe-go']],
  ['Cargo.toml', '[package]\nname = "shop"\n[dependencies]\nserde = { version = "1", features = ["derive"] }\ncore = { path = "../core" }\n[dev-dependencies]\nmockall = "0.13"\n[profile.release]\nlto = true', ['serde', 'mockall']],
  ['Package.swift', 'dependencies: [.package(url: "https://github.com/supabase/supabase-swift.git", from: "2.0.0"), .package(path: "../Core")]', ['supabase-swift']],
  ['Podfile', "target 'Shop' do\n  pod 'Firebase/Auth'\n  pod 'Alamofire', '~> 5'\nend", ['Firebase', 'Alamofire']],
  ['Shop.xcodeproj/project.pbxproj', 'repositoryURL = "https://github.com/RevenueCat/purchases-ios";', ['purchases-ios']],
])('%s', (rel, text, names) => {
  expect(isManifest(rel)).toBe(true)
  expect(packagesOf(rel, text)).toEqual(names)
})
test('anything else is not a dependency list', () => expect(['tsconfig.json', 'my-package.json', '.env', 'package.json.bak'].some(isManifest)).toBe(false))
