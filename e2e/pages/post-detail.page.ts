import type { Locator, Page } from '@playwright/test'
import { confirm } from './common.ts'

// S-04 投稿の詳細とコメント（post.md・comment.md）
export class PostDetailPage {
  readonly post: Locator
  readonly comments: Locator
  readonly commentInput: Locator
  readonly commentSubmit: Locator
  readonly remaining: Locator

  constructor(readonly page: Page) {
    this.post = page.getByRole('article').first()
    const section = page.getByRole('region', { name: 'コメント' })
    this.comments = section.getByRole('listitem')
    this.commentInput = section.getByRole('textbox', { name: 'コメント', exact: true })
    this.commentSubmit = section.getByRole('button', { name: 'コメントする', exact: true })
    this.remaining = section.getByText(/^残り -?\d+$/).first()
  }

  async goto(postId: number): Promise<void> {
    await this.page.goto(`/posts/${postId}`)
    await this.post.waitFor()
  }

  comment(content: string): Locator {
    return this.comments.filter({ hasText: content }).first()
  }

  async addComment(content: string): Promise<void> {
    await this.commentInput.fill(content)
    await this.commentSubmit.click()
  }

  async deleteComment(comment: Locator): Promise<void> {
    await comment.getByRole('button', { name: 'コメントを削除' }).click()
    await confirm(this.page, 'このコメントを削除しますか？', '削除する')
  }
}
