import type { Locator, Page } from '@playwright/test'
import { confirm } from './common.ts'

// S-05 プロフィール（profile.md）
export class ProfilePage {
  readonly header: Locator
  readonly posts: Locator
  readonly editButton: Locator

  constructor(readonly page: Page) {
    this.header = page.getByRole('region', { name: 'プロフィール' })
    this.posts = page.getByRole('article')
    this.editButton = page.getByRole('link', { name: 'プロフィールを編集' })
  }

  async goto(username: string): Promise<void> {
    await this.page.goto(`/users/${username}`)
    await this.header.waitFor()
  }

  // フォローのボタン。名前は「フォローする @ユーザー名」「フォロー中 @…」（マウスを乗せると「フォロー解除 @…」）
  followButton(username: string): Locator {
    return this.header.getByRole('button', { name: new RegExp(` @${username}$`) })
  }

  // 「12 フォロー」「34 フォロワー」のリンク
  followingLink(): Locator {
    return this.header.getByRole('link', { name: /^\d+ フォロー$/ })
  }

  followerLink(): Locator {
    return this.header.getByRole('link', { name: /^\d+ フォロワー$/ })
  }

  async unfollow(username: string): Promise<void> {
    await this.followButton(username).click()
    await confirm(this.page, `@${username} さんのフォローを解除しますか？`, 'フォロー解除')
  }
}
