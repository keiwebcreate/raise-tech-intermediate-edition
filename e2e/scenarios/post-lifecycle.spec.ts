import { fileURLToPath } from 'node:url'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { imageLoaded, notice } from '../pages/common.ts'
import { TimelinePage } from '../pages/timeline.page.ts'

// 投稿の作成・編集・削除（post.md）。アリスでログインしている。作った投稿は、テストのあとに目印（marker）で消す
const SAMPLE_IMAGE = fileURLToPath(new URL('../fixtures/files/sample.png', import.meta.url))

test.describe('投稿', () => {
  test('文字だけの投稿が、タイムラインの一番上に出る', async ({ page, marker }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await timeline.createPost(`${marker} 文字だけの投稿です`)

    await expect(notice(page, '投稿しました')).toBeVisible()
    await expect(timeline.posts.first()).toContainText(`${marker} 文字だけの投稿です`)
  })

  test('画像付きの投稿ができ、画像が表示される', async ({ page, marker }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const dialog = await timeline.openPostDialog()
    const composer = TimelinePage.composer(dialog)
    await composer.content.fill(`${marker} 画像付きの投稿です`)
    await composer.images.setInputFiles(SAMPLE_IMAGE)
    // 画像をサーバー（S3Mock）へ送り終えると、送るボタンを押せるようになる
    await expect(composer.submit).toBeEnabled()
    await composer.submit.click()
    await expect(dialog).toBeHidden()

    const post = timeline.post(marker)
    // 画像は alt=""（説明はボタンの名前にある）ので、役割（img）ではなくタグで探す
    const image = post.getByRole('button', { name: '画像 1 / 1 を大きく表示' }).locator('img')
    await expect(image).toBeVisible()
    // 本番と同じ CSP の画面で、画像が本当に読み込めたか
    await expect.poll(() => imageLoaded(image)).toBe(true)
  })

  test('自分の投稿を編集すると、内容が変わり「編集済み」が付く', async ({ page, api, marker }) => {
    await api.createPost(`${marker} 編集する前`)
    const timeline = new TimelinePage(page)
    await timeline.goto()

    await timeline.editPost(timeline.post(marker), `${marker} 編集したあと`)

    await expect(notice(page, '投稿を更新しました')).toBeVisible()
    const post = timeline.post(marker)
    await expect(post).toContainText(`${marker} 編集したあと`)
    await expect(post).toContainText('編集済み')
  })

  test('自分の投稿を削除すると、タイムラインから消える', async ({ page, api, marker }) => {
    await api.createPost(`${marker} 削除する投稿`)
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await expect(timeline.post(marker)).toBeVisible()

    await timeline.deletePost(timeline.post(marker))

    await expect(notice(page, '投稿を削除しました')).toBeVisible()
    await expect(timeline.posts.filter({ hasText: marker })).toHaveCount(0)
  })

  test('280文字までは投稿でき、281文字では投稿できない（境目）', async ({ page, marker }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    const composer = TimelinePage.composer(await timeline.openPostDialog())
    // 絵文字も1文字と数える（post.md 3.1）。目印＋絵文字＋「あ」でちょうど280文字にする
    const text280 = `${marker}😀${'あ'.repeat(280 - [...marker].length - 1)}`

    await composer.content.fill(`${text280}い`)
    await expect(composer.remaining).toHaveText('残り -1')
    await expect(composer.submit).toBeDisabled()

    await composer.content.fill(text280)
    await expect(composer.remaining).toHaveText('残り 0')
    await expect(composer.submit).toBeEnabled()
    await composer.submit.click()
    await expect(timeline.post(marker)).toBeVisible()
  })

  test('投稿を押すと、投稿の詳細へ移る', async ({ page }) => {
    const timeline = new TimelinePage(page)
    await timeline.goto()
    await timeline.post('ボブの投稿 3 件目').getByText('ボブの投稿 3 件目').click()

    await expect(page).toHaveURL(/\/posts\/\d+$/)
    await expect(page.getByRole('article').first()).toContainText('ボブの投稿 3 件目')
    await expect(page.getByRole('region', { name: 'コメント' })).toBeVisible()
  })
})
