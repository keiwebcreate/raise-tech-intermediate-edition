import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { FollowListPage } from '../pages/follow-list.page.ts'
import { ProfilePage } from '../pages/profile.page.ts'

// フォロー（profile.md 4章）。2人が要る：アリスがチャーリー（seed では、フォロワー 0）をフォローする。
// テストのあとに解除して元に戻す
const { alice, charlie } = USERS

test.describe('フォロー', () => {
  test.afterEach(async ({ api }) => {
    await api.unfollow(charlie.username)
  })

  test('フォローすると、相手のフォロワー数が増える', async ({ page }) => {
    const profile = new ProfilePage(page)
    await profile.goto(charlie.username)
    await expect(profile.followerLink()).toHaveAccessibleName('0 フォロワー')

    await profile.followButton(charlie.username).click()

    // マウスが乗っているあいだは「フォロー解除」と出る（profile.md 4.3）
    await expect(profile.followButton(charlie.username)).toHaveAccessibleName(/^(フォロー中|フォロー解除) @/)
    await expect(profile.followerLink()).toHaveAccessibleName('1 フォロワー')
  })

  test('フォローを解除すると（確認のあと）、フォロワー数が減る', async ({ page, api }) => {
    await api.follow(charlie.username)
    const profile = new ProfilePage(page)
    await profile.goto(charlie.username)
    await expect(profile.followerLink()).toHaveAccessibleName('1 フォロワー')

    await profile.unfollow(charlie.username)

    await expect(profile.followButton(charlie.username)).toHaveAccessibleName(`フォローする @${charlie.username}`)
    await expect(profile.followerLink()).toHaveAccessibleName('0 フォロワー')
  })

  test('フォローした相手が、フォロー中・フォロワーの一覧に出る（相手の画面にも出る）', async ({
    page,
    api,
    pageAs,
  }) => {
    await api.follow(charlie.username)
    const list = new FollowListPage(page)

    await list.goto(alice.username, 'following')
    await expect(list.user(charlie.username)).toBeVisible()

    await list.goto(charlie.username, 'followers')
    await expect(list.user(alice.username)).toBeVisible()

    // チャーリーの画面：アリスのプロフィールに「フォローされています」が出る
    const charliePage = await pageAs('charlie')
    const aliceProfile = new ProfilePage(charliePage)
    await aliceProfile.goto(alice.username)
    await expect(aliceProfile.header.getByText('フォローされています')).toBeVisible()
    await expect(aliceProfile.followButton(alice.username)).toHaveAccessibleName(`フォローバック @${alice.username}`)
  })
})
