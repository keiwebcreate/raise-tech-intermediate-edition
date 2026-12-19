import { findPost } from '../fixtures/api.ts'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { TimelinePage } from '../pages/timeline.page.ts'

// いいね（like.md）。アリスが、ボブの投稿2件目（seed では、いいね 0）にいいねする。テストのあとに取り消して元に戻す
const CONTENT = 'ボブの投稿 2 件目'

test.describe('いいね', () => {
  test.afterEach(async ({ context, api }) => {
    const post = await findPost(context, USERS.bob.username, CONTENT)
    if (post.liked) await api.unlike(post.id)
  })

  test('いいねすると、ハートが変わり数が増える', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const post = timeline.post(CONTENT)
    await expect(timeline.likeCount(post)).toHaveCount(0)

    await timeline.likeButton(post).click()

    await expect(timeline.likeButton(post)).toHaveAccessibleName('いいねを取り消す')
    await expect(timeline.likeButton(post)).toHaveAttribute('aria-pressed', 'true')
    await expect(timeline.likeCount(post)).toHaveAccessibleName('いいねしたユーザー 1 人')
  })

  test('いいねを取り消すと、数が減る', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const post = timeline.post(CONTENT)
    await timeline.likeButton(post).click()
    await expect(timeline.likeCount(post)).toHaveAccessibleName('いいねしたユーザー 1 人')

    await timeline.likeButton(post).click()

    await expect(timeline.likeButton(post)).toHaveAccessibleName('いいねする')
    await expect(timeline.likeButton(post)).toHaveAttribute('aria-pressed', 'false')
    await expect(timeline.likeCount(post)).toHaveCount(0)
  })

  test('いいねは、読み直しても残っている（サーバーに保存されている）', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await timeline.likeButton(timeline.post(CONTENT)).click()
    await expect(timeline.likeCount(timeline.post(CONTENT))).toHaveAccessibleName('いいねしたユーザー 1 人')
    // 画面はサーバーの返事を待たずに表示を変えるので、送り終えるまで待ってから読み直す
    await page.waitForLoadState('networkidle')

    await page.reload()

    const post = timeline.post(CONTENT)
    await expect(timeline.likeButton(post)).toHaveAccessibleName('いいねを取り消す')
    await expect(timeline.likeCount(post)).toHaveAccessibleName('いいねしたユーザー 1 人')
  })
})
