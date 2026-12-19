import { findPost } from '../fixtures/api.ts'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { notice } from '../pages/common.ts'
import { PostDetailPage } from '../pages/post-detail.page.ts'

// コメント（comment.md）。アリスが、ボブの投稿2件目にコメントする。作ったコメントは、テストのあとに目印で消す
test.describe('コメント', () => {
  let postId: number

  test.beforeEach(async ({ context }) => {
    postId = (await findPost(context, USERS.bob.username, 'ボブの投稿 2 件目')).id
  })

  test.afterEach(async ({ api, marker }) => {
    await api.deleteMyComments(postId, marker)
  })

  test('投稿にコメントすると、一覧に出る', async ({ page, marker }) => {
    const detail = new PostDetailPage(page)
    await detail.goto(postId)
    await detail.addComment(`${marker} コメントです`)

    await expect(detail.comment(marker)).toContainText(USERS.alice.displayName)
    await expect(detail.comment(marker)).toContainText(`${marker} コメントです`)
    // 送ったら入力欄は空に戻る
    await expect(detail.commentInput).toHaveValue('')
  })

  test('自分のコメントを削除すると、一覧から消える', async ({ page, api, marker }) => {
    await api.createComment(postId, `${marker} 削除するコメント`)
    const detail = new PostDetailPage(page)
    await detail.goto(postId)

    await detail.deleteComment(detail.comment(marker))

    await expect(notice(page, 'コメントを削除しました')).toBeVisible()
    await expect(detail.comments.filter({ hasText: marker })).toHaveCount(0)
  })

  test('コメントは280文字まで（281文字では送れない）', async ({ page, marker }) => {
    const detail = new PostDetailPage(page)
    await detail.goto(postId)
    const text280 = `${marker}${'あ'.repeat(280 - [...marker].length)}`

    await detail.commentInput.fill(`${text280}い`)
    await expect(detail.remaining).toHaveText('残り -1')
    await expect(detail.commentSubmit).toBeDisabled()

    await detail.commentInput.fill(text280)
    await expect(detail.remaining).toHaveText('残り 0')
    await detail.commentSubmit.click()
    await expect(detail.comment(marker)).toBeVisible()
  })
})
