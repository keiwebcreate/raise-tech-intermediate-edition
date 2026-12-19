import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'

// ブラウザの Performance API で、ページの読み込みの速さを測る（docs/e2e-testing.md の言葉の説明）。
// LCP・CLS は、起きたあとに「見張り」（PerformanceObserver）を付けても buffered: true で拾える。
// ページのスクリプトより先に見張りを付けるため、addInitScript で入れておく

export type PageLoadMetrics = {
  // 最初の文字や画像が描かれるまで（ミリ秒）
  fcp: number
  // 画面でいちばん大きい中身が描かれるまで（ミリ秒）
  lcp: number
  // 読み込み中の画面のずれの合計（点数。時間ではない）
  cls: number
  // HTML を読み終えて、DOM（ページの骨組み）ができるまで（ミリ秒）
  domContentLoaded: number
}

declare global {
  interface Window {
    __e2ePerf?: { lcp: number; cls: number }
  }
}

export async function watchPageLoad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const perf = { lcp: 0, cls: 0 }
    window.__e2ePerf = perf
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) perf.lcp = entry.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        // 押したり打ったりした直後のずれは、利用者が起こしたものなので数えない（CLS の決まり）
        if (!entry.hadRecentInput) perf.cls += entry.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

// 画面の中身が出たあとに呼ぶ。LCP・CLS の最後の値が届くよう、少し待ってから読む
export async function readPageLoad(page: Page): Promise<PageLoadMetrics> {
  await page.waitForTimeout(500)
  return page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]
    return {
      fcp: Math.round(fcp?.startTime ?? Number.NaN),
      lcp: Math.round(window.__e2ePerf?.lcp ?? Number.NaN),
      cls: Math.round((window.__e2ePerf?.cls ?? Number.NaN) * 1000) / 1000,
      domContentLoaded: Math.round(navigation.domContentLoadedEventEnd),
    }
  })
}

// 操作を始めてから、shown が画面に出るまで（ミリ秒）。テストの側の時計で測る。
// 出たかどうかは、画面の1コマ（約16ms）ごとに見直して確かめる。expect(...).toBeVisible() や locator.waitFor() は
// 間をあけて見直す（間はだんだん長くなる）ので、0.5秒ごろに出ても 0.9秒と測ってしまう（試したとき、検索が
// 939ms・912ms になった。API の返事は 0.49秒で来ていた。docs/e2e-testing.md 8.3）
const FRAME_MS = 16

export async function measureUntilShown(action: () => Promise<unknown>, shown: Locator): Promise<number> {
  const start = performance.now()
  await action()
  await expect.poll(() => shown.isVisible(), { intervals: [FRAME_MS] }).toBe(true)
  return Math.round(performance.now() - start)
}

// 測った数字を報告（HTML）に添付し、ターミナルにも出す（文書に書き写すため）
export async function report(testInfo: TestInfo, name: string, values: Record<string, number>): Promise<void> {
  const line = Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ')
  console.log(`[性能] ${name}：${line}`)
  testInfo.annotations.push({ type: '性能', description: `${name}：${line}` })
  await testInfo.attach(`${name}.json`, { body: JSON.stringify(values, null, 2), contentType: 'application/json' })
}
