import { expect, test } from '../fixtures/auth.fixture.ts'
import { TARGET_PAGES } from '../quality/pages.ts'
import { measureUntilShown, readPageLoad, report, watchPageLoad } from './metrics.ts'

// ページの読み込みの速さ（講義の page-load.perf.spec.ts）。Performance API で測り、目安を expect で確かめる。
// 目安（講義の表）：FCP < 2秒（全ページ）・LCP < 3秒（ホーム＝タイムライン・プロフィール）・CLS < 0.1・DOMContentLoaded < 3秒。
// 画面は本番用に作ったもの（vite preview）。サーバー・DB・ブラウザが1台のパソコンに同居している点は、本番と違う
const FCP_MAX = 2000
const LCP_MAX = 3000
const CLS_MAX = 0.1
const DOM_CONTENT_LOADED_MAX = 3000
const LCP_PAGES = ['タイムライン', 'プロフィール']

test.describe('ページの読み込み', () => {
  for (const target of TARGET_PAGES) {
    test.describe(target.name, () => {
      if (target.guest) test.use({ storageState: { cookies: [], origins: [] } })

      test(`${target.name}の読み込みが目安の中`, async ({ page }, testInfo) => {
        await watchPageLoad(page)
        await target.open(page)
        const metrics = await readPageLoad(page)
        await report(testInfo, target.name, metrics)

        expect.soft(metrics.fcp, 'FCP（ミリ秒）').toBeLessThan(FCP_MAX)
        if (LCP_PAGES.includes(target.name)) expect.soft(metrics.lcp, 'LCP（ミリ秒）').toBeLessThan(LCP_MAX)
        expect.soft(metrics.cls, 'CLS').toBeLessThan(CLS_MAX)
        expect.soft(metrics.domContentLoaded, 'DOMContentLoaded（ミリ秒）').toBeLessThan(DOM_CONTENT_LOADED_MAX)
      })
    })
  }

  // 要件 N-12：投稿が1万件あっても、タイムラインの最初の20件がおおむね1秒以内に出る（画面に出るまでを測る）
  test('タイムラインの最初の20件が1秒以内に出る（N-12）', async ({ page }, testInfo) => {
    // 20件目が出たら、最初の20件が出た
    const elapsed = await measureUntilShown(() => page.goto('/'), page.getByRole('article').nth(19))
    await report(testInfo, 'タイムラインの最初の20件', { ms: elapsed })

    expect(elapsed).toBeLessThan(1000)
  })
})
