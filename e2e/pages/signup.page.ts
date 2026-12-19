import type { Locator, Page } from '@playwright/test'

// S-02 新規登録（講義の register。authentication.md 3.1）
export class SignupPage {
  readonly email: Locator
  readonly username: Locator
  readonly displayName: Locator
  readonly password: Locator
  readonly passwordConfirm: Locator
  readonly submit: Locator

  constructor(readonly page: Page) {
    this.email = page.getByLabel('メールアドレス')
    this.username = page.getByLabel('ユーザー名')
    this.displayName = page.getByLabel('表示名')
    this.password = page.getByLabel('パスワード', { exact: true })
    this.passwordConfirm = page.getByLabel('パスワード（確認）')
    this.submit = page.getByRole('button', { name: '登録する' })
  }

  async goto(): Promise<void> {
    await this.page.goto('/signup')
  }

  async signup(user: { email: string; username: string; displayName: string; password: string }): Promise<void> {
    await this.email.fill(user.email)
    await this.username.fill(user.username)
    await this.displayName.fill(user.displayName)
    await this.password.fill(user.password)
    await this.passwordConfirm.fill(user.password)
    await this.submit.click()
  }
}
