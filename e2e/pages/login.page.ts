import type { Locator, Page } from '@playwright/test'

// S-01 ログイン（authentication.md 3.2）
export class LoginPage {
  readonly email: Locator
  readonly password: Locator
  readonly submit: Locator
  readonly alert: Locator

  constructor(readonly page: Page) {
    this.email = page.getByLabel('メールアドレス')
    this.password = page.getByLabel('パスワード', { exact: true })
    this.submit = page.getByRole('button', { name: 'ログイン', exact: true })
    this.alert = page.getByRole('alert')
  }

  async goto(): Promise<void> {
    await this.page.goto('/login')
  }

  async login(email: string, password: string): Promise<void> {
    await this.email.fill(email)
    await this.password.fill(password)
    await this.submit.click()
  }
}
