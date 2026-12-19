import { expect, test } from '../fixtures/auth.fixture.ts'
import { USERS } from '../fixtures/users.ts'
import { UserSearchPage } from '../pages/user-search.page.ts'

// ユーザー検索（user-search.md）
const { bob } = USERS

test.describe('ユーザー検索', () => {
  test('ユーザー名で検索すると、結果に出る', async ({ page }) => {
    const search = new UserSearchPage(page)
    await search.goto()
    await search.search(bob.username)

    await expect(search.userLink(bob.username)).toBeVisible()
    await expect(search.results).toHaveCount(1)
    // 言葉は URL にも入る（戻る・再読み込みでも同じ結果）
    await expect(page).toHaveURL(`/search?q=${bob.username}`)
  })

  test('全角・大文字で検索しても見つかる（そろえて比べる）', async ({ page }) => {
    const search = new UserSearchPage(page)
    await search.goto()
    // 「ｅ２ｅ ボブ」→ そろえると「e2e ボブ」（表示名の部分一致。user-search.md 4.2）
    await search.search('Ｅ２Ｅ　ボブ')

    await expect(search.userLink(bob.username)).toBeVisible()
  })

  test('結果を押すと、その人のプロフィールへ移る', async ({ page }) => {
    const search = new UserSearchPage(page)
    await search.goto()
    await search.search(bob.username)
    await search.userLink(bob.username).click()

    await expect(page).toHaveURL(`/users/${bob.username}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(bob.displayName)
  })

  test('見つからないときは、その旨を出す', async ({ page }) => {
    const search = new UserSearchPage(page)
    await search.goto()
    await search.search('nomatch_zzz')

    await expect(search.notFound('nomatch_zzz')).toBeVisible()
    await expect(search.results).toHaveCount(0)
  })
})
