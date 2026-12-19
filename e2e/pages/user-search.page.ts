import type { Locator, Page } from '@playwright/test'

// S-08 ユーザー検索（user-search.md）。入力が止まって0.3秒たつと検索する（検索ボタンはない）
export class UserSearchPage {
  readonly input: Locator
  readonly results: Locator

  constructor(readonly page: Page) {
    this.input = page.getByRole('searchbox', { name: 'ユーザーを検索' })
    this.results = page.getByRole('list', { name: '検索結果' }).getByRole('listitem')
  }

  async goto(): Promise<void> {
    await this.page.goto('/search')
  }

  async search(text: string): Promise<void> {
    await this.input.fill(text)
  }

  // 結果の1人の名前のリンク（「表示名 @ユーザー名」）
  userLink(username: string): Locator {
    return this.page.getByRole('list', { name: '検索結果' }).getByRole('link', { name: new RegExp(`@${username}$`) })
  }

  notFound(text: string): Locator {
    return this.page.getByText(`「${text}」に一致するユーザーは見つかりませんでした`)
  }
}
