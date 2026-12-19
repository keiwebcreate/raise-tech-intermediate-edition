import { signup } from '../fixtures/api.ts'
import { expect, test } from '../fixtures/auth.fixture.ts'
import { newUser, PASSWORD, USERS } from '../fixtures/users.ts'
import { visibleMenu } from '../pages/common.ts'
import { LoginPage } from '../pages/login.page.ts'
import { SignupPage } from '../pages/signup.page.ts'

// 認証（authentication.md）。どれもログインしていない状態から始める
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('認証', () => {
  test('新規登録すると、そのままログインしてタイムラインが出る', async ({ page }) => {
    // 講義は「登録 → ログイン画面 → ログイン → ホーム」。このアプリは登録したらそのままログインする（authentication.md 4.1）
    const user = newUser()
    const signupPage = new SignupPage(page)
    await signupPage.goto()
    await signupPage.signup(user)

    await expect(page).toHaveURL('/')
    await expect(page.getByRole('tab', { name: 'すべて' })).toBeVisible()
  })

  test('違うパスワードでログインすると、エラーの文言が出る', async ({ page }) => {
    const loginPage = new LoginPage(page)
    await loginPage.goto()
    await loginPage.login(USERS.alice.email, 'wrong-password-1')

    await expect(loginPage.alert).toHaveText('メールアドレスまたはパスワードが正しくありません')
    await expect(page).toHaveURL('/login')
    // 失敗したらパスワード欄を空にする
    await expect(loginPage.password).toHaveValue('')
  })

  test('登録済みのメールアドレス・ユーザー名では登録できない', async ({ page }) => {
    const signupPage = new SignupPage(page)
    await signupPage.goto()

    // メールアドレスが重なる
    await signupPage.signup({ ...newUser(), email: USERS.alice.email })
    await expect(page.getByText('このメールアドレスは登録済みです')).toBeVisible()

    // ユーザー名が重なる（大文字・小文字は区別しない）
    await signupPage.signup({ ...newUser(), username: USERS.alice.username.toUpperCase() })
    await expect(page.getByText('このユーザー名は使われています')).toBeVisible()
    await expect(page).toHaveURL('/signup')
  })

  test('ログインせずにタイムラインを開くと、ログイン画面へ移る', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('button', { name: 'ログイン', exact: true })).toBeVisible()
  })

  test('ログインして、ログアウトするとログイン画面へ戻る', async ({ page, context }) => {
    // ログアウトはその人のログインを取り消すので、ほかのテストで使う3人ではなく、新しく作った人で試す
    const user = newUser()
    await signup(context.request, user)
    await context.clearCookies()

    const loginPage = new LoginPage(page)
    await loginPage.goto()
    await loginPage.login(user.email, PASSWORD)
    await expect(page).toHaveURL('/')

    // 自分のメニュー（パソコンは左下の名前、スマホは下のアイコン）→「ログアウト」
    await visibleMenu(page).locator('[aria-haspopup="menu"]').click()
    await page.getByRole('menuitem', { name: 'ログアウト' }).click()
    await expect(page).toHaveURL('/login')

    // 戻っても、ログイン中の画面は見えない（イシュー #17）
    await page.goto('/')
    await expect(page).toHaveURL('/login')
  })
})
