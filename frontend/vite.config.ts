import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
// vitest/config の defineConfig は、Vite の設定に Vitest の設定（test）を足せる
import { defineConfig } from 'vitest/config'

// 画面の CSP（読み込んでよいものの決まり）。トレロ風アプリと同じ考え方
// - スクリプト・通信・画像などは、自分のサイト（'self'）のものだけ
// - 見た目（style）だけは書き込みも許す（'unsafe-inline'）。Material UI（Emotion）が <style> を足すため
// - 画像・動画は S3 の期限付き URL から読み（img-src・media-src）、動画は S3 へ直接送る（connect-src）。
//   バケットの住所はシドニー（ap-southeast-2）の S3。ふだんはバケット名を * で受ける。
//   AWS に出すときは、デプロイのスクリプト（deploy/deploy-frontend.ps1）が環境変数 MEDIA_BUCKET_ORIGIN に
//   メディア用バケットの住所（https://<バケット名>.s3.ap-southeast-2.amazonaws.com）を入れてビルドし、その1つだけに絞る
// - 選んだ動画を投稿の前に表示するため、media-src に blob:（手元のファイルの URL）も許す
// - frame-ancestors（ほかのサイトへの埋め込みの禁止）は <meta> では効かないので、AWS で配信する側のヘッダーで付ける
const ANY_S3_ORIGIN = 'https://*.s3.ap-southeast-2.amazonaws.com'
// 絞るときの住所の形（シドニーの S3 のバケットだけ。CSP に変な値を入れないため、形が違えばビルドを止める）
const MEDIA_BUCKET_ORIGIN_PATTERN = /^https:\/\/[a-z0-9][a-z0-9.-]*\.s3\.ap-southeast-2\.amazonaws\.com$/

function mediaBucketOrigin(): string {
  const origin = process.env.MEDIA_BUCKET_ORIGIN
  if (origin === undefined || origin === '') {
    return ANY_S3_ORIGIN
  }
  if (!MEDIA_BUCKET_ORIGIN_PATTERN.test(origin)) {
    throw new Error(
      'MEDIA_BUCKET_ORIGIN は https://<バケット名>.s3.ap-southeast-2.amazonaws.com の形で指定してください',
    )
  }
  return origin
}

// E2E テスト（e2e/。docs/e2e-testing.md）のときは、本番用の画面を --mode e2e で作る。
// 画像は手元の S3Mock（compose.yaml の s3）から読むので、そのときだけ S3Mock の住所も許す。本番の CSP は変えない
const E2E_MODE = 'e2e'
const S3_MOCK_ORIGIN = 'http://localhost:9090'

function contentSecurityPolicy(mode: string): string {
  const bucket = mediaBucketOrigin()
  const s3 = mode === E2E_MODE ? `${bucket} ${S3_MOCK_ORIGIN}` : bucket
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${s3}`,
    `media-src 'self' blob: ${s3}`,
    `connect-src 'self' ${s3}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

// 本番用に作る HTML（npm run build）にだけ、CSP の <meta> を入れる。
// 開発中の Vite は、画面を書き換えるためのスクリプトを HTML に埋め込むので、入れると動かなくなる
function contentSecurityPolicyMeta(mode: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(mode) },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), contentSecurityPolicyMeta(mode)],
  build: {
    // E2E 用の画面は別のフォルダに作る（本番用の dist と混ぜない）
    outDir: mode === E2E_MODE ? 'dist-e2e' : 'dist',
  },
  server: {
    // 画面のポートは 5174 に決めている（CLAUDE.md。前のアプリの 5173 とぶつからないように）。
    // 使われていたら、勝手にずらさずエラーで止める
    port: 5174,
    strictPort: true,
    // 開発中、画面から /api/... を呼ぶと Spring Boot（8081）へ転送する
    // 画面と API が同じ場所（localhost:5174）に見えるので、Cookie（JWT・CSRF）がそのまま使える
    proxy: {
      '/api': 'http://localhost:8081',
    },
  },
  // npm run preview（本番用に作った画面を手元で動かす）も 5174。/api の転送は server.proxy と同じものを使う
  preview: {
    port: 5174,
    strictPort: true,
  },
  test: {
    // src の中の xxx.test.ts を自動テストとして実行する
    include: ['src/**/*.test.{ts,tsx}'],
    // ブラウザの代わり（Node.js の中で HTML の画面を組み立てる道具）。部品・フックのテストで画面を描くため（ユーザーの決定）
    environment: 'jsdom',
    // どのテストの前にも読む準備（画面の確かめ方を足す・テストごとに画面を片付ける・jsdom にない機能のにせもの）
    setupFiles: ['src/test/setup.ts'],
    // カバレッジ（テストで通った行・分かれ道の割合）。npm run test:coverage で coverage/ に報告を出す。目標の数字は決めない
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
      reporter: ['text-summary', 'html'],
    },
  },
}))
