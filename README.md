# RaiseTechtimeline

学んだことや日々のできごとを、280文字までの短い言葉で残す、X（旧 Twitter）風の SNS アプリです。投稿・コメント・いいね・フォローができます。

RaiseTech の中級編の課題として、要件定義から設計・実装・テスト・AWS へのデプロイまでを一通り行いました。

**はじめに見てほしい所**

| 知りたいこと | 見る場所 |
|---|---|
| どんなアプリか | [操作のようす](#操作のようす)（動く画像3本・約40秒） |
| 何を考えて作ったか | [設計とセキュリティの工夫](#設計とセキュリティの工夫) |
| 動くことをどう確かめたか | [テストと CI の結果](#テストと-ci-の結果)・[テストで見つけて直したこと](#テストで見つけて直したこと) |
| 本番で動いたか | [AWS の構成と費用](#aws-の構成と費用) |

**目次**

- [アプリの狙い](#アプリの狙い)
- [できること](#できること)
- [操作のようす](#操作のようす)
- [画面の一覧](#画面の一覧)
- [技術スタックと選んだ理由](#技術スタックと選んだ理由)
- [設計とセキュリティの工夫](#設計とセキュリティの工夫)
- [テストと CI の結果](#テストと-ci-の結果)
- [テストで見つけて直したこと](#テストで見つけて直したこと)
- [AWS の構成と費用](#aws-の構成と費用)
- [ログ・監視・運用](#ログ監視運用)
- [設計書](#設計書)
- [開発の進め方](#開発の進め方)
- [手元で動かす](#手元で動かす)
- [フォルダ構成](#フォルダ構成)

## アプリの狙い

「学んだことを、短い言葉で残していこう。」を合言葉にした、文章が中心の SNS です。複数の人が使う前提で、投稿を読むだけでなく、コメントやフォローで人とつながれるようにしました。

X と似た使い心地にしつつ、課題の方針に沿って、次の2つは**あえて作っていません**。

- **インプレッション数（表示回数）**：何回見られたかを表示しません
- **リツイート（リポスト）**：タイムラインに並ぶのは、本人が書いた投稿だけです

## できること

2027-01-02 時点で、次の機能を画面から使えます（機能 ID で29個）。新規登録・ログイン以外の画面は、ログインした人だけが見られます。

| 機能 | 画面からできること |
|---|---|
| 認証 | 新規登録・ログイン・ログアウト |
| 投稿 | 280文字までの投稿を書く・直す・消す。画像4枚まで、または動画1本（MP4・100MB・2分20秒まで）を付けられる。直した投稿には「編集済み」と出る |
| タイムライン | 「すべて」と「フォロー中」の2つのタブ。20件ずつ、下までスクロールすると続きを読み込む。新しい投稿があると「新しい投稿 N件」と知らせる |
| コメント | コメントする・返信する（返信への返信もできる）・消す |
| いいね | 投稿・コメント・返信へのいいねと取り消し。いいねした人の一覧 |
| プロフィール | 表示名・自己紹介・アイコンの編集。その人の投稿の一覧 |
| フォロー | フォロー・解除・フォローバック。フォロー中とフォロワーの一覧 |
| ユーザー検索 | ユーザー名・表示名の一部で探す。大文字と小文字、全角と半角は区別しない |

AWS には 2026-12-20 に公開して動きを確かめ、そのあと費用を抑えるために消しました。**今は公開していません**（[本番デプロイの結果](#本番デプロイの結果)）。

## 操作のようす

画面に出てくる人物と投稿は、すべて架空の見本です。

**画像を付けて投稿する**（約14秒）：「投稿する」 → 本文を書く → 画像を2枚付ける → タイムラインの先頭に出る

<a href="docs/screenshots/demo-1-post.gif"><img src="docs/screenshots/demo-1-post.gif" width="800" alt="本文を書いて画像を2枚付け、投稿がタイムラインに出るまでの操作"></a>

**いいねと返信をする**（約13秒）：投稿を開く → いいね → コメントに返信 → 返信が下に並ぶ

<a href="docs/screenshots/demo-2-comment.gif"><img src="docs/screenshots/demo-2-comment.gif" width="800" alt="投稿の詳細でいいねを押し、コメントに返信するまでの操作"></a>

**人を探してフォローする**（約14秒）：「あお」で検索 → プロフィール → フォローバック → 「フォロー中」タブに、その人の投稿が加わる

<a href="docs/screenshots/demo-3-follow.gif"><img src="docs/screenshots/demo-3-follow.gif" width="800" alt="ユーザーを検索してフォローバックし、フォロー中のタブにその人の投稿が出るまでの操作"></a>

## 画面の一覧

9つの画面と、3つのモーダル（上に重なって開く小さな画面）です。PC は 1280×800、スマホは横幅 390px で撮りました。画像を押すと大きく表示します。

<details>
<summary><b>画面の写真18枚を見る（押すと開きます）</b></summary>

### ログイン

| 画面 | 画像 |
|---|---|
| **S-01 ログイン** | <a href="docs/screenshots/s01-login.png"><img src="docs/screenshots/s01-login.png" width="640" alt="ログイン画面。メールアドレスとパスワードの欄がある"></a> |
| **S-02 新規登録** | <a href="docs/screenshots/s02-signup.png"><img src="docs/screenshots/s02-signup.png" width="640" alt="新規登録の画面。5つの入力欄がある"></a> |

### 読む・書く

| 画面 | 画像 |
|---|---|
| **S-03 タイムライン（すべて）** | <a href="docs/screenshots/s03-timeline-all.png"><img src="docs/screenshots/s03-timeline-all.png" width="640" alt="すべてのタブ。上に投稿の入力欄、下に画像の付いた投稿"></a> |
| **S-03 タイムライン（フォロー中）** | <a href="docs/screenshots/s03-timeline-following.png"><img src="docs/screenshots/s03-timeline-following.png" width="640" alt="フォロー中のタブ。フォローしている3人の投稿が並ぶ"></a> |
| **S-04 投稿の詳細（コメントと返信）** | <a href="docs/screenshots/s04-post-comments.png"><img src="docs/screenshots/s04-post-comments.png" width="640" alt="コメント2件と、字下げして並ぶ返信1件"></a> |
| **S-04 投稿の詳細（動画）** | <a href="docs/screenshots/s04-post-video.png"><img src="docs/screenshots/s04-post-video.png" width="640" alt="動画の付いた投稿。再生のボタンがある"></a> |
| **M-01 投稿** | <a href="docs/screenshots/m01-compose.png"><img src="docs/screenshots/m01-compose.png" width="640" alt="投稿のモーダル。本文と画像2枚、残りの文字数"></a> |
| **M-03 確認** | <a href="docs/screenshots/m03-confirm.png"><img src="docs/screenshots/m03-confirm.png" width="640" alt="この投稿を削除しますか、という確認"></a> |

### つながり

| 画面 | 画像 |
|---|---|
| **S-05 プロフィール（自分）** | <a href="docs/screenshots/s05-profile-me.png"><img src="docs/screenshots/s05-profile-me.png" width="640" alt="自分のプロフィール。編集のボタンがある"></a> |
| **S-05 プロフィール（ほかの人）** | <a href="docs/screenshots/s05-profile-other.png"><img src="docs/screenshots/s05-profile-other.png" width="640" alt="ほかの人のプロフィール。フォローされています、の表示とフォローバックのボタン"></a> |
| **S-06 プロフィールの編集** | <a href="docs/screenshots/s06-profile-edit.png"><img src="docs/screenshots/s06-profile-edit.png" width="640" alt="アイコン、表示名、自己紹介の編集"></a> |
| **S-07 フォロー・フォロワーの一覧** | <a href="docs/screenshots/s07-followers.png"><img src="docs/screenshots/s07-followers.png" width="640" alt="フォロワー4人の一覧"></a> |
| **S-08 ユーザー検索** | <a href="docs/screenshots/s08-search.png"><img src="docs/screenshots/s08-search.png" width="640" alt="名前の一部で検索した結果4件"></a> |
| **S-09 ページが見つからない** | <a href="docs/screenshots/s09-not-found.png"><img src="docs/screenshots/s09-not-found.png" width="640" alt="ない URL を開いたときの画面。ホームへ戻るボタンがある"></a> |
| **M-02 いいねしたユーザー** | <a href="docs/screenshots/m02-liked-users.png"><img src="docs/screenshots/m02-liked-users.png" width="640" alt="いいねしたユーザー3人の一覧"></a> |

### スマホ

| タイムライン | 投稿の詳細 | プロフィール |
|---|---|---|
| <a href="docs/screenshots/sp-timeline.png"><img src="docs/screenshots/sp-timeline.png" width="240" alt="スマホのタイムライン。下にメニュー、右下に投稿のボタン"></a> | <a href="docs/screenshots/sp-post.png"><img src="docs/screenshots/sp-post.png" width="240" alt="スマホの投稿の詳細"></a> | <a href="docs/screenshots/sp-profile.png"><img src="docs/screenshots/sp-profile.png" width="240" alt="スマホのプロフィール"></a> |

</details>

## 技術スタックと選んだ理由

| 分類 | 技術 |
|---|---|
| 画面 | React 19.3・TypeScript 7.0・Vite 8.3・Material UI 9.5・React Router 8.5・axios 1.21 |
| サーバー | Java 25・Spring Boot 4.1・Spring Security・MyBatis・Flyway・jjwt 0.13 |
| DB | PostgreSQL 18 |
| 開発環境 | Docker（PostgreSQL・S3 の代わりの S3Mock 5.2）・Node.js 24・Gradle 9.8 |
| CI | GitHub Actions |
| 本番 | AWS シドニー：CloudFront・S3・ALB・ECS Fargate・RDS（Terraform 1.17 で作る） |

テストと品質チェックの道具：

| 対象 | テスト | 書き方・安全の検査 |
|---|---|---|
| サーバー | JUnit・Mockito・Testcontainers・JaCoCo（カバレッジ） | Checkstyle・SpotBugs |
| 画面 | Vitest 5.1・React Testing Library 16.3・jsdom 31.0 | oxlint・Prettier・TypeScript の型チェック |
| E2E | Playwright 1.66・axe-core（アクセシビリティ） | Prettier・TypeScript の型チェック |
| 性能 | Gatling 3.17 | |
| AWS の構成 | | `terraform validate`・Trivy（設定の弱い所） |

React・Spring Boot・PostgreSQL・AWS は、課題の指定です。その中で、**講義の例と違うものを選んだ所**は次のとおりです。

| 分類 | 講義の例 | 選んだもの | 理由 |
|---|---|---|---|
| ログインの証明書（JWT）の置き場所 | `Authorization` ヘッダー | HttpOnly の Cookie＋CSRF 対策 | 画面の JavaScript から読めないので、悪いスクリプトが入り込んでも盗まれにくい |
| DB の読み書き | jOOQ | MyBatis | SQL をそのまま XML に書く道具なので、流れる SQL をファイルで読んで確かめられる |
| テスト用の DB | H2（メモリの DB） | Testcontainers で本物の PostgreSQL 18 | 本番と同じ DB なので、「テストだけ通って本番で壊れる」ことを防げる |

細かい版は [技術スタック](docs/tech-stack.md) にあります。

## 設計とセキュリティの工夫

1. **盗まれたログインを止める**：アクセストークンは15分、リフレッシュトークンは7日で切れます。リフレッシュトークンは使うたびに新しくし、使い終わったものがもう一度使われたら「盗まれた」とみなして、その人のものを全部取り消します。DB にはハッシュだけを保存します（[認証機能 7章](docs/features/authentication.md)）
2. **送られたファイルを信じない**：名前ではなく中身を見て、画像・動画かを確かめます。画像は作り直して WebP で保存し、撮影場所などの情報を消します（[投稿機能](docs/features/post.md)）
3. **大きい動画でサーバーを詰まらせない**：最大100MBの動画は、期限付きの URL を使ってブラウザから S3 へ直接送ります。送られたあとに、サーバーが形式・大きさ・長さを確かめます（[投稿機能](docs/features/post.md)）
4. **二重のいいね・フォローを DB で防ぐ**：「先に調べてから入れる」だけでは、同時に押されたときに2件入ることがあります。DB の一意制約と `ON CONFLICT DO NOTHING` で、何度押しても1件になります（[DB 設計書](docs/database-design.md)）
5. **他人の投稿は操作できない**：編集と削除は「ID ＋ 本人」の条件の SQL で探します。他人のものは「ない（404）」と同じ返事にします
6. **パスワードの総当たりを止める**：同じ接続元からの失敗は、15分に10回までです。CloudFront の後ろでも本当の接続元を見分けられるようにし、**偽の IP アドレスをヘッダーに付けてもだまされない**ことを AWS で確かめました（[デプロイ手順書 8章](docs/deployment.md#8-確かめた結果2026-12-20)）
7. **N+1 問題を見張る**：一覧で1件ずつ SQL が走らないように、テストで SQL の回数を数えています（[テスト方針](docs/testing.md)）

## テストと CI の結果

2027-01-02 に、手元で全部を流し直した値です。

| 種類 | 件数と結果 | 確かめること |
|---|---|---|
| サーバー（JUnit） | 312件・失敗0 | 判断の単体テスト、SQL のテスト、API から DB まで通す結合テスト |
| 画面（Vitest） | 195件・失敗0 | 関数・フック・部品。日本語の変換中の動きも |
| E2E（Playwright） | 42件 × 6ブラウザ ＝ 252件・失敗0 | 操作の流れ30件、アクセシビリティ（WCAG 2.1 AA）6件、横幅 320px のはみ出し6件 |

- **6つのブラウザ**：Chrome・Edge・Firefox・WebKit（Safari の中身）と、試験用のスマホの Chrome・Safari。本物のスマホでは、まだ確かめていません
- **カバレッジ（テストで通った行の割合）**：サーバーは行 93%・分かれ道 87%です。画面は全体で行 48%（2026-11-21）で、テストを書いた部品とフックに限ると 84〜100% です。画面全体のつながりは、E2E テストで確かめています
- **CI**：PR を出すと GitHub Actions が `frontend`・`backend`・`e2e` の3つを流し、**全部成功しないと `main` に入りません**。E2E は、CI では Chrome だけで流します。関係のないファイルだけの変更なら、テストを飛ばして合格にします

### 速さ

2026-12-19 に、投稿1万件を入れた手元の PC で測った値です。AWS では測っていません（費用のため）。サーバーと DB が同じ PC にあるので、本番では通信のぶん遅くなります。

| 測ったこと | 目安 | 結果 |
|---|---|---|
| タイムラインの API（10人が同時に使う） | 1秒以内 | 100回のうち95回が 14ミリ秒以内（p95）・失敗0 |
| 同じ API（100人まで増やす） | 限界を見る | 13ミリ秒以内（p95）・失敗0。限界は見つからなかった |
| タイムラインを開いて、最初の20件が出るまで | 1秒以内 | 252ミリ秒 |

SQL の実行計画も調べ、**データが増えると遅くなる所を4つ見つけて、直し方の案を残しました**（[性能テスト 7章](docs/performance-testing.md#7-分かったこと)）。今の量では数ミリ秒なので、直していません。

## テストで見つけて直したこと

| 見つけた方法 | 不具合 | 直し方 |
|---|---|---|
| E2E（横幅 320px） | ログイン画面が横にはみ出していた | スマホの幅のときだけ、見出しの文字を小さくした |
| E2E（Firefox） | 検索の言葉が消えることがあった | 変換が終わったときに、欄の言葉を取り込むようにした |
| サーバーの単体テスト | ログインの延長で、本人が見つからないとサーバーのエラー（500）になった | 設計書どおり、ログインし直しを求める返事（401）にした |
| 画面の部品のテスト | 動画の長さを調べている間に「投稿する」を押せて、動画なしで投稿できた | 調べ終わるまで、送れないようにした |
| AWS での確認 | サーバーを0台にしても、アラームが鳴らなかった | データが来ないときを0台と数えるようにし、約7分半で鳴ることを確かめた |

ほかの例は [テスト方針 3.1](docs/testing.md#31-49-で見つかったこと) と [E2E テスト 8章](docs/e2e-testing.md#8-分かったこと) にあります。

## AWS の構成と費用

構成は [`terraform/`](terraform/) にコードで書いています。2026-12-20 に実際に作って動きを確かめ、`terraform destroy` で全部消しました。**今は AWS で動いていません。**

```mermaid
flowchart LR
  U[ブラウザ] -->|HTTPS| CF[CloudFront]
  CF -->|画面| WEB[(S3<br>React)]
  CF -->|/api/*| ALB[ALB]
  ALB --> APP[ECS Fargate<br>Spring Boot]
  APP --> RDS[(RDS PostgreSQL)]
  APP --> FILES[(S3<br>画像・動画)]
  U -.->|動画の送信・画像の表示<br>期限付き URL| FILES
```

- **外からの入口は CloudFront だけ**：ALB・サーバー・DB を直接開こうとしても届きません
- **秘密の値は誰も見ない**：DB のパスワードと JWT の鍵は Terraform がその場で作り、Parameter Store に書き込むだけです
- **費用**：動かしている間は約 0.125 USD／時（約 3 USD／日）の見積もりです。使うときだけ作り、終わったら消します。NAT Gateway は使いません

### 本番デプロイの結果

2026-12-20 に、作る → 確かめる → 消すまでを1回行いました。

| 項目 | 結果 |
|---|---|
| 作る | AWS の部品63個（サーバー以外60個 → サーバー3個の2段階） |
| ログイン・投稿・いいね・コメント | 動いた。ログインの Cookie に Secure が付くことも確かめた |
| 画像・動画 | 画像は WebP に変わった。動画はブラウザから S3 へ直接送れた |
| 直接のアクセス | ALB とサーバーは時間切れで届かない。DB は外に公開しない設定 |
| サーバーの負荷 | メモリーは最大 約15%。CPU はふだん平均 約8%（起動のときだけ100%） |
| 消す | 63個すべて削除。約5分。消し忘れがないことも確かめた |
| 動いていた時間と費用 | 約1時間5分。計算で約 0.14 USD 以下（請求額ではない） |

**まだ確かめていないことと、今の構成の限り**

- 2つの別の接続元から、ログインの失敗が別々に数えられること（接続元が正しく記録されることまでは確認）
- 画像の URL が、期限の1時間より前に切れる場合があるか
- CloudFront → ALB の間は HTTP です（独自ドメインを使わないため）。ALB は、CloudFront だけが知っている合言葉の付いた通信だけを通します
- サーバーは1台、DB も1か所なので、障害のときに止まらない構成ではありません

手順と詳しい結果は [デプロイ手順書](docs/deployment.md)、構成の全体は [インフラ構成](docs/infrastructure.md#2-アーキテクチャ図) にあります。

## ログ・監視・運用

本番で起きたことを後から調べて直せるように、決まりを文書にしています。

| 何を | どうしているか | 文書 |
|---|---|---|
| ログ | 1行ずつ JSON で出し、項目ごとに探せる。API 1回ごとに同じ番号を付け、その間のログをまとめて追える。パスワード・トークン・メールアドレスは出さない | [ログ設計書](docs/logging.md) |
| 監視 | サーバーのエラー・サーバーが生きているか・ERROR のログ・DB の空き容量の4つを、メールで知らせる | [運用設計書](docs/operations.md) |
| 障害対応 | よくある障害9つの「症状 → 見る場所 → 直し方 → 再発の防止」 | [障害対応書](docs/incident-response.md) |

## 設計書

| 見たいもの | 文書 |
|---|---|
| 何を作るか・非機能の要件 | [要件定義書](docs/requirements.md) |
| 機能の一覧と使い方の流れ | [機能一覧](docs/features.md) |
| 機能ごとの決まりと API | [認証](docs/features/authentication.md)・[投稿](docs/features/post.md)・[タイムライン](docs/features/timeline.md)・[コメント](docs/features/comment.md)・[いいね](docs/features/like.md)・[プロフィールとフォロー](docs/features/profile.md)・[ユーザー検索](docs/features/user-search.md) |
| 画面と画面遷移 | [画面設計書](docs/screen-design.md#2-画面の移り変わり)・[動くモックアップ](mockup/)（手元に取得して `index.html` を開きます） |
| テーブルと ER 図 | [DB 設計書の ER 図](docs/database-design.md#2-er-図)（8テーブル） |
| 使う技術と版 | [技術スタック](docs/tech-stack.md) |
| テスト | [テスト方針](docs/testing.md)・[E2E テストと画面の速さ](docs/e2e-testing.md)・[性能テスト](docs/performance-testing.md) |
| AWS の構成とデプロイ | [インフラ構成](docs/infrastructure.md)・[デプロイ手順書](docs/deployment.md) |
| ログ・運用・障害対応 | [ログ設計書](docs/logging.md)・[運用設計書](docs/operations.md)・[障害対応書](docs/incident-response.md) |

API の仕様書は、開発中に Swagger UI（`http://localhost:8081/swagger-ui.html`）で見られます。本番では出しません。

## 開発の進め方

- **設計書から作る**：要件定義 → 基本設計 → 詳細設計 → 環境構築 → 実装とテスト → デプロイの順に進めました
- **テストは「TDD 風」**：先にテストを書く本来の TDD ではなく、機能を作ったあとにテストを書きました。ただし、実装は見ずに**設計書だけからテストを書き**、失敗したら設計書と見比べます。最初から通ったテストは、わざと実装を壊して、失敗することを確かめます
- **イシュー → ブランチ → PR**：`main` には直接 push せず、Squash and merge で取り込みます
- 開発には AI（Claude Code）を使っています

## 手元で動かす

必要なもの：Docker Desktop・Java 25・Node.js 24・Git・PowerShell 7。リポジトリのいちばん上から始めます。

### 1. 秘密の値を環境変数に入れる

パスワードと鍵はファイルに書かず、環境変数から読みます（そのターミナルの中だけ有効です）。

```powershell
# DB のパスワード（好きな値）
$env:SNS_DB_PASSWORD = '好きなパスワード'
# JWT の鍵（ランダムに作る）
$env:SNS_JWT_SECRET = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
```

**`SNS_DB_PASSWORD` は、2回目からも同じ値を入れてください。** DB のパスワードは、最初に起動したときの値で決まります。

### 2. DB とサーバーを起動する

```powershell
docker compose up -d
cd backend
.\gradlew.bat bootRun
```

テーブルは自動で作られます。ログに `Started RaiseTechtimelineApplication` が出たら起動しています。macOS・Linux では `./gradlew bootRun` です。

### 3. 画面を起動する

別のターミナルで、リポジトリのいちばん上から流します。

```powershell
cd frontend
npm ci
npm run dev
```

`http://localhost:5174` を開き、「新規登録」から始めます（メールは届かないので、`test@example.com` のような架空のもので構いません）。

| ポート | 使うもの |
|---|---|
| 5174 | 画面（Vite） |
| 8081 | API（Spring Boot） |
| 5433 | PostgreSQL |
| 9090 | S3 の代わり（S3Mock） |

### テストを流す

| 対象 | コマンド |
|---|---|
| サーバー（テスト・書き方の検査をまとめて） | `backend/` で `.\gradlew.bat check`（Docker を起動しておく） |
| 画面 | `frontend/` で `npm run lint`・`npm test`・`npm run build` |
| E2E（Chrome） | `e2e/` で `npm ci` → `npx playwright install chromium` → `npm run db:create`（最初の1回） → `npm test` |
| E2E（6ブラウザ） | `e2e/` で `npx playwright install` → `npm run test:all` |
| 性能 | [性能テスト 5章](docs/performance-testing.md#5-流し方) |

E2E は、先に `docker compose up -d` を流し、`frontend/` で `npm ci` を済ませておきます。サーバーと画面は自動で起動するので、**手で起動したものは止めてから**、手順1の環境変数を入れたターミナルで流します。

終わるときは、サーバーと画面を Ctrl+C で止め、`docker compose stop` を流します。

## フォルダ構成

| 場所 | 中身 |
|---|---|
| `frontend/` | React（画面） |
| `backend/` | Spring Boot（API）。`src/gatling/` は性能テスト |
| `e2e/` | E2E テストと画面の速さ（Playwright） |
| `terraform/` | AWS の構成（Terraform） |
| `deploy/` | デプロイ用の PowerShell スクリプト |
| `docs/` | 設計書・画面の画像 |
| `mockup/` | 設計のときに作った、動くモックアップ |
| `compose.yaml` | 開発用のコンテナ |
| `.github/workflows/` | CI |
