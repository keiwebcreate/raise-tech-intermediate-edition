import { expect, test } from '../fixtures/auth.fixture.ts'
import { TimelinePage } from '../pages/timeline.page.ts'

// タイムライン（timeline.md）。アリスはボブだけをフォローしている（seed）
test.describe('タイムライン', () => {
  test('「すべて」タブには、全員の投稿が新しい順に出る', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await expect(timeline.tab('すべて')).toHaveAttribute('aria-selected', 'true')

    // seed では、チャーリー → ボブ → アリスの順に新しい
    await expect(timeline.posts.nth(0)).toContainText('チャーリーの投稿 1 件目')
    await expect(timeline.posts.nth(1)).toContainText('ボブの投稿 3 件目')
    await expect(timeline.post('アリスの投稿 2 件目')).toBeVisible()
  })

  test('「フォロー中」タブには、フォローしている人と自分の投稿だけが出る', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await timeline.tab('フォロー中').click()
    await expect(timeline.tab('フォロー中')).toHaveAttribute('aria-selected', 'true')

    await expect(timeline.posts.nth(0)).toContainText('ボブの投稿 3 件目')
    await expect(timeline.post('アリスの投稿 2 件目')).toBeVisible()
    await expect(timeline.posts).toHaveCount(5) // ボブ3件＋アリス2件
    await expect(timeline.posts.filter({ hasText: 'チャーリー' })).toHaveCount(0)
    await expect(page.getByText('これ以上はありません')).toBeVisible()
  })

  test('下までスクロールすると、続きの20件を読む（N-13）', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await expect(timeline.posts).toHaveCount(20)

    await timeline.posts.last().scrollIntoViewIfNeeded()

    await expect(timeline.posts).toHaveCount(40)
  })
})
