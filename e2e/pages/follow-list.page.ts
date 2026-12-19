import type { Locator, Page } from '@playwright/test'

// S-07 フォロー中・フォロワーの一覧（profile.md 4.5）
export class FollowListPage {
  readonly users: Locator

  constructor(readonly page: Page) {
    this.users = page.getByRole('listitem')
  }

  async goto(username: string, kind: 'following' | 'followers'): Promise<void> {
    await this.page.goto(`/users/${username}/${kind}`)
  }

  // 一覧の1人。名前のリンクは「表示名 @ユーザー名」
  user(username: string): Locator {
    return this.users.filter({ has: this.page.getByRole('link', { name: new RegExp(`@${username}$`) }) })
  }
}
