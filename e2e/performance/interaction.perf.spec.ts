import { findPost } from '../fixtures/api.ts'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { TimelinePage } from '../pages/timeline.page.ts'
import { UserSearchPage } from '../pages/user-search.page.ts'
import { measureUntilShown, report } from './metrics.ts'

// 操作の速さ（講義の interaction.perf.spec.ts）。押してから画面に出るまでを、テストの側の時計で測る（metrics.ts の measureUntilShown）。
// 目安（講義の表）：投稿を送る → タイムラインに出る < 1秒・いいね → 画面に出る < 300ms・
// 下までスクロール → 続きが出る < 2秒・検索の言葉を入れる → 結果が出る < 1秒

test.describe('操作の速さ', () => {
  test('投稿を送ってから、タイムラインに出るまで < 1秒', async ({ page, marker }, testInfo) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const composer = TimelinePage.composer(await timeline.openPostDialog())
    await composer.content.fill(`${marker} 速さを測る投稿`)

    const elapsed = await measureUntilShown(
      () => composer.submit.click(),
      timeline.posts.first().filter({ hasText: marker }),
    )
    await report(testInfo, '投稿', { ms: elapsed })
    expect(elapsed).toBeLessThan(1000)
  })

  test('いいねを押してから、画面に出るまで < 300ms', async ({ page, context, api }, testInfo) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const post = timeline.post('ボブの投稿 2 件目')
    try {
      const elapsed = await measureUntilShown(
        () => timeline.likeButton(post).click(),
        post.getByRole('button', { name: 'いいねを取り消す', pressed: true }),
      )
      await report(testInfo, 'いいね', { ms: elapsed })
      expect(elapsed).toBeLessThan(300)
    } finally {
      await page.waitForLoadState('networkidle')
      await api.unlike((await findPost(context, USERS.bob.username, 'ボブの投稿 2 件目')).id)
    }
  })

  test('下までスクロールしてから、続きが出るまで < 2秒', async ({ page }, testInfo) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await expect(timeline.posts).toHaveCount(20)

    // 40件目が出たら、続きの20件が出た
    const elapsed = await measureUntilShown(
      () => timeline.posts.last().scrollIntoViewIfNeeded(),
      timeline.posts.nth(39),
    )
    await report(testInfo, '続きの読み込み', { ms: elapsed })
    expect(elapsed).toBeLessThan(2000)
  })

  test('検索の言葉を入れてから、結果が出るまで < 1秒', async ({ page }, testInfo) => {
    const search = new UserSearchPage(page)
    await search.goto()

    // 入力が止まって0.3秒たってから検索する作り（user-search.md 4.1）なので、その0.3秒も含む
    const elapsed = await measureUntilShown(
      () => search.search(USERS.bob.username),
      search.userLink(USERS.bob.username),
    )
    await report(testInfo, '検索', { ms: elapsed })
    expect(elapsed).toBeLessThan(1000)
  })
})
