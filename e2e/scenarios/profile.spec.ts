import { fileURLToPath } from 'node:url'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { imageLoaded, notice } from '../pages/common.ts'
import { ProfileEditPage } from '../pages/profile-edit.page.ts'
import { ProfilePage } from '../pages/profile.page.ts'

// プロフィール（profile.md）。アリスの表示名・自己紹介・アイコンを変える。テストのあとに seed の値へ戻す
const SAMPLE_IMAGE = fileURLToPath(new URL('../fixtures/files/sample.png', import.meta.url))
const { alice } = USERS

test.describe('プロフィール', () => {
  test.afterEach(async ({ api }) => {
    await api.updateProfile({
      displayName: alice.displayName,
      bio: 'E2E テストの利用者です（アリス）。',
      iconKey: null,
    })
  })

  test('表示名と自己紹介を編集すると、プロフィールに反映される（ユーザー名は変えられない）', async ({ page }) => {
    const profile = new ProfilePage(page)
    await profile.goto(alice.username)
    await profile.editButton.click()

    const edit = new ProfileEditPage(page)
    // 講義は「表示名・ユーザー名・自己紹介を編集」。このアプリはユーザー名をあとから変えられない（authentication.md 3.1）
    await expect(page.getByLabel('ユーザー名')).toHaveCount(0)
    await edit.displayName.fill('E2E アリス（編集）')
    await edit.bio.fill('自己紹介を編集しました。\n2行目です。')
    await edit.save.click()

    await expect(notice(page, 'プロフィールを更新しました')).toBeVisible()
    await expect(page).toHaveURL(`/users/${alice.username}`)
    await expect(profile.header).toContainText('E2E アリス（編集）')
    await expect(profile.header).toContainText('自己紹介を編集しました。')
    await expect(profile.header).toContainText(`@${alice.username}`)
  })

  test('アイコンを変えると、プロフィールに画像が出る', async ({ page }) => {
    const edit = new ProfileEditPage(page)
    await edit.goto()
    await edit.icon.setInputFiles(SAMPLE_IMAGE)
    // 画像をサーバーへ送り終えるまで待つ（送っている間は「保存する」を押せない）
    await expect(edit.uploading).toHaveCount(0)
    await expect(edit.save).toBeEnabled()
    await edit.save.click()

    const profile = new ProfilePage(page)
    await expect(notice(page, 'プロフィールを更新しました')).toBeVisible()
    // アイコンは alt=""（名前は横に出ている）。画像がないときは頭文字になり img のタグがない
    const icon = profile.header.locator('img').first()
    await expect(icon).toBeVisible()
    await expect.poll(() => imageLoaded(icon)).toBe(true)
  })

  test('プロフィールには、その人の投稿だけが出る', async ({ page }) => {
    const profile = new ProfilePage(page)
    await profile.goto(alice.username)

    await expect(profile.posts.filter({ hasText: 'アリスの投稿 2 件目' })).toBeVisible()
    await expect(profile.posts.filter({ hasText: 'アリスの投稿 1 件目' })).toBeVisible()
    await expect(profile.posts.filter({ hasText: 'ボブの投稿' })).toHaveCount(0)
  })
})
