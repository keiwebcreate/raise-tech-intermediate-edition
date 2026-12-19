import type { Locator, Page } from '@playwright/test'

// どの画面でも使う部品の探し方。探すときは、利用者に見える形（役割・読み上げの名前・画面の文言）を使う。
// 文言は docs/screen-design.md と各機能の定義書のとおり（中の作り〈クラス名など〉には頼らない）

// 確認のダイアログ（M-03）で、決めるボタンを押す。例：「この投稿を削除しますか？」→「削除する」
export async function confirm(page: Page, title: string, button: string): Promise<void> {
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: button, exact: true }).click()
}

// 画面の下に少しのあいだ出るお知らせ（「投稿しました」など）
export function notice(page: Page, text: string): Locator {
  return page.getByText(text, { exact: true })
}

// メニュー（パソコンは左、スマホは下）。画面の幅で片方だけが見える
export function visibleMenu(page: Page): Locator {
  return page.getByRole('navigation', { name: 'メニュー' }).filter({ visible: true })
}

// 画像が本当に読み込めたか（CSP で止められたり、壊れていたりすると naturalWidth が 0）
export async function imageLoaded(image: Locator): Promise<boolean> {
  return image.evaluate((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)
}
