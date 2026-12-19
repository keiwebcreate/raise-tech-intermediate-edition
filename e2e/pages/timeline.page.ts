import type { Locator, Page } from '@playwright/test'
import { confirm, visibleMenu } from './common.ts'

// S-03 タイムライン（講義の home。timeline.md）。投稿・編集・削除のモーダル（M-01）もここから使う
export class TimelinePage {
  readonly posts: Locator
  readonly postDialog: Locator
  readonly editDialog: Locator

  constructor(readonly page: Page) {
    this.posts = page.getByRole('article')
    this.postDialog = page.getByRole('dialog', { name: '投稿する' })
    this.editDialog = page.getByRole('dialog', { name: '投稿を編集' })
  }

  async goto(): Promise<void> {
    await this.page.goto('/')
    await this.posts.first().waitFor()
  }

  tab(name: 'すべて' | 'フォロー中'): Locator {
    return this.page.getByRole('tab', { name, exact: true })
  }

  // 本文を含む投稿（1件目）
  post(content: string): Locator {
    return this.posts.filter({ hasText: content }).first()
  }

  // 「投稿する」のモーダルを開く。パソコンは左のメニューのボタン、スマホは右下の丸いボタン
  // （パソコンのタイムラインの上の入力欄にも「投稿する」ボタンがあるが、モーダルならどの画面の幅でも同じ手順で試せる）
  async openPostDialog(): Promise<Locator> {
    const desktop = visibleMenu(this.page).getByRole('button', { name: '投稿する' })
    if (await desktop.isVisible()) await desktop.click()
    else await this.page.getByRole('button', { name: '投稿する' }).filter({ visible: true }).last().click()
    await this.postDialog.waitFor()
    return this.postDialog
  }

  // 投稿のモーダルの中の入力欄・送るボタン・残りの文字数
  static composer(dialog: Locator) {
    return {
      content: dialog.getByRole('textbox', { name: '本文' }),
      images: dialog.locator('input[name="images"]'),
      submit: dialog.getByRole('button', { name: /^(投稿する|保存する)$/ }),
      remaining: dialog.getByText(/^残り -?\d+$/),
    }
  }

  async createPost(content: string): Promise<void> {
    const dialog = await this.openPostDialog()
    const composer = TimelinePage.composer(dialog)
    await composer.content.fill(content)
    await composer.submit.click()
    await dialog.waitFor({ state: 'hidden' })
  }

  // 自分の投稿の「…」メニューから「編集」「削除」
  async openPostMenu(post: Locator, item: '編集' | '削除'): Promise<void> {
    await post.getByRole('button', { name: '投稿のメニュー' }).click()
    await this.page.getByRole('menuitem', { name: item }).click()
  }

  async editPost(post: Locator, content: string): Promise<void> {
    await this.openPostMenu(post, '編集')
    const composer = TimelinePage.composer(this.editDialog)
    await composer.content.fill(content)
    await composer.submit.click()
    await this.editDialog.waitFor({ state: 'hidden' })
  }

  async deletePost(post: Locator): Promise<void> {
    await this.openPostMenu(post, '削除')
    await confirm(this.page, 'この投稿を削除しますか？', '削除する')
  }

  // ハート。押す前は「いいねする」、押したあとは「いいねを取り消す」
  likeButton(post: Locator): Locator {
    return post.getByRole('button', { name: /^(いいねする|いいねを取り消す)$/ })
  }

  // いいねの数（0 のときは出ない）。例：「いいねしたユーザー 1 人」
  likeCount(post: Locator): Locator {
    return post.getByRole('button', { name: /^いいねしたユーザー \d+ 人$/ })
  }
}
