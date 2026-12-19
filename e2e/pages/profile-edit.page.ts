import type { Locator, Page } from '@playwright/test'

// S-06 プロフィールの編集（profile.md 3.2）。ユーザー名は変えられないので、入力欄がない
export class ProfileEditPage {
  readonly displayName: Locator
  readonly bio: Locator
  readonly icon: Locator
  readonly uploading: Locator
  readonly save: Locator

  constructor(readonly page: Page) {
    this.displayName = page.getByLabel('表示名')
    this.bio = page.getByLabel('自己紹介')
    // 「画像を選ぶ」ボタンの裏の、隠れたファイルの入力欄
    this.icon = page.getByLabel('アイコンの画像')
    this.uploading = page.getByLabel('画像を送信中')
    this.save = page.getByRole('button', { name: '保存する' })
  }

  async goto(): Promise<void> {
    await this.page.goto('/settings/profile')
    await this.displayName.waitFor()
  }
}
