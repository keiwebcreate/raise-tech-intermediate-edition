# 技術スタック：RaiseTechtimeline

| 項目 | 内容 |
|---|---|
| 版 | 1.5 |
| 作成日 | 2026-11-08 |
| 状態 | 確定 |

---

## 1. 方針

- 講義の指定：React（TypeScript）＋ Spring Boot ＋ PostgreSQL。インフラは AWS
- バージョンは、講義の「タスクマネジメント（前のアプリ）と同じものを使う」に合わせて、**トレロ風アプリ（`../beginner_version`）と同じ**にする。トレロ風アプリにないものは、環境構築のときの最新にする
- Node.js だけは、AWS でのデプロイの都合で **24** に決める（ユーザー指定）
- 講義の README にある Material UI と Terraform も使う（ユーザーの判断）。バージョンは最新にする

---

## 2. 一覧

### 2.1 画面（フロントエンド）

| もの | バージョン | 説明 |
|---|---|---|
| React | 19.3.1 | 画面を作るライブラリ |
| TypeScript | 7.0.2 | 型（データの形）を確かめられる JavaScript |
| Vite | 8.3.6 | 開発用のサーバーと、本番用のファイルを作る道具 |
| Material UI | **9.5.0** | ボタン・入力欄・モーダル・タブなどの部品集（講義と同じ道具。講義は 7 だが、ユーザーの判断で最新にする）。見た目の土台に Emotion 11 を使う |
| React Router | 8.5.1 | URL ごとに画面を切り替える（`react-router-dom` は 8 から `react-router` にまとめられた） |
| axios | 1.21.0 | サーバーとの通信（講義と同じ道具）。CSRF のトークンをヘッダーに付ける機能を最初から持つ |
| Node.js | **24**（24.22.2） | Vite・npm を動かす。画面のビルド（本番用のファイル作り）に使う。`frontend/.node-version` |
| Vitest | 5.1.1 | 画面のテスト。カバレッジは @vitest/coverage-v8 5.1.1（目標の数字は決めない） |
| React Testing Library | **16.3.3**（dom 10.4.2・user-event 14.6.13・jest-dom 8.0.0。2026-11-21 に最新を確認） | 画面の部品・フックのテスト。部品を描き、使う人と同じように押す・打つ操作をして、画面に出たものを確かめる（[testing.md](testing.md)） |
| jsdom | **31.0.1** | テストで使うブラウザの代わり（Node.js の中で HTML の画面を組み立てる）。happy-dom より本物のブラウザに近く、React Testing Library・Material UI の説明もこれが前提（2026-11-21、ユーザーの決定） |
| oxlint・Prettier | 1.92.0・3.9.10 | コードのチェックと書き方をそろえる道具（トレロ風アプリと同じ設定） |

### 2.2 サーバー（バックエンド）

| もの | バージョン | 説明 |
|---|---|---|
| Java | **25**（最新の LTS＝長く使える版） | |
| Spring Boot | **4.1.2**（2026-11-08 に公式サイトで最新を確認。トレロ風と同じ） | Java で Web の API を作る土台 |
| Gradle | 9.8.2 | ビルドの道具 |
| Spring Security | Spring Boot が決める | ログイン・JWT の確認・CSRF の対策 |
| **MyBatis**（mybatis-spring-boot-starter） | **4.1.0**（Spring Boot 4 対応） | DB の読み書き（ユーザーの判断。講義は jOOQ）。SQL は `src/main/resources/mapper/*.xml` に書く |
| Spring Boot Actuator（`spring-boot-starter-actuator`） | Spring Boot が決める（4.1.2） | ヘルスチェック（`/actuator/health/readiness`）だけを公開する。ALB がタスクの生死を確かめる（infrastructure.md 4章） |
| Flyway | Spring Boot が決める | テーブルの作成・変更（講義と同じ）。SQL は `src/main/resources/db/migration/` |
| **jjwt** | **0.13.0** | JWT を作る・確かめる道具（講義と同じ。講義は 0.12 系） |
| AWS SDK for Java | **2.57.11** | S3 への画像・動画の保存、期限付き URL |
| Thumbnailator | **0.4.21** | 画像の縮小。写真の向き（Exif の Orientation）も直す |
| TwelveMonkeys imageio-webp | **3.15.3** | Java で WebP を読めるようにする |
| webp-imageio（`com.github.usefulness`） | **0.11.0** | Java で WebP を書けるようにする。中に C 言語の libwebp が入っている（Windows・Linux の x86_64／aarch64 用）。Java 25 では `--enable-native-access=ALL-UNNAMED` が必要（`build.gradle` で設定） |
| metadata-extractor | **2.22.0** | MP4 の長さ・映像の形式（H.264）を読む |
| Adobe S3Mock | **5.2.3** | 開発・テストで S3 の代わりに動かす（Docker。テストは Testcontainers のモジュール）。MinIO は公式の Docker イメージをやめ、LocalStack は起動にアカウントのトークンが要るので使わない |
| springdoc-openapi（`springdoc-openapi-starter-webmvc-ui`） | **3.2.0**（Spring Boot 4.1.2 に合わせた版。2026-11-21 に確認。最新の 3.2.1 は Spring Boot 4.2 用） | API 仕様書（OpenAPI）をコードから作り、Swagger UI で見せる。開くのは開発中だけ（`http://localhost:8081/swagger-ui.html`）。本番では切る |
| JUnit・Testcontainers | Spring Boot が決める | サーバーのテスト（テスト用の PostgreSQL 18 を Docker で動かす） |
| Mockito | Spring Boot が決める | 単体テストで、DB・S3 などの「にせもの」を作る（[testing.md](testing.md)） |
| JaCoCo | **0.8.16**（2026-11-21 に最新を確認。Java 25 に対応） | サーバーのカバレッジ（テストが通った行・分かれ道の割合）の報告。目標の数字は決めない |
| Checkstyle・SpotBugs | 14.4.0・4.10.5 | コードのチェック（トレロ風アプリと同じ設定。`.\gradlew.bat check` で走る） |
| **Gatling**（公式の Gradle プラグイン `io.gatling.gradle`） | **3.17.0**（2026-12-19 に Gradle Plugin Portal・Maven Central で最新を確認。プラグインと本体は同じ版） | 性能テスト（講義と同じ道具）。利用者の動き（シナリオ）を Java で書き、たくさんの利用者のふりをして API を呼び、応答時間（p95 など）を測る。HTML の報告を作る。`check` では流れず、`.\gradlew.bat perfTest` などで好きなときに流す（[performance-testing.md](performance-testing.md)） |
| **Playwright**（`@playwright/test`） | **1.66.1**（2026-12-19 に npm で最新を確認） | E2E テストと画面の速さ（講義と同じ道具）。本物のブラウザ（Chrome・Edge・Firefox・WebKit・スマホのまね）を動かして画面を操作する。フォルダは `e2e/`（画面とは別の npm のまとまり。Node.js 24・TypeScript 7.1）。好きなときに流す（[e2e-testing.md](e2e-testing.md)） |
| **@axe-core/playwright** | **4.14.1**（2026-12-19 に npm で最新を確認） | E2E テストの中で、アクセシビリティ（WCAG 2.1 AA）の違反を調べる（講義と同じ道具） |

### 2.3 データベース

| もの | バージョン | 説明 |
|---|---|---|
| PostgreSQL | **18** | 開発は Docker の `postgres:18`、本番は RDS の PostgreSQL 18（2026-12-20 に作った RDS は 18.3） |

### 2.4 インフラ・開発の道具

| もの | 説明 |
|---|---|
| AWS | シドニーリージョン（ap-southeast-2）。画面は S3＋CloudFront、API は CloudFront → ALB → **ECS Fargate**（Spring Boot のコンテナ）→ RDS。画像・動画は S3（[infrastructure.md](infrastructure.md)）。EC2・Nginx は使わない（2026-12-19、ユーザーの決定） |
| Terraform | **1.17**（2026-12-20 に最新を確認。1.17.3）。AWS の部品をコードで書いて作る道具（講義と同じ）。AWS 用のプロバイダー（`hashicorp/aws`）は 6 系（6.75.0）、`hashicorp/random` は 3.9（3.9.1）。ファイルは `terraform/`。設定ミスの検査は Trivy（`terraform/.trivyignore`） |
| ECS Fargate・ECR | 本番の Spring Boot を、コンテナ（Java 25 の Linux のイメージ）にして動かす。イメージは ECR に置く。イメージの土台は `eclipse-temurin:25-jre-noble`（Ubuntu 24.04 LTS・Java 25。2026-12-20 に Docker Hub で確認。CPU は x86_64）。`backend/Dockerfile`（infrastructure.md 4章） |
| Docker | 開発中の PostgreSQL・S3Mock と、テスト（Testcontainers）。本番のイメージ作り |
| Git・GitHub | ソース管理。PR と main への push で、**GitHub Actions** が自動でテストを流す（CI。#66。`.github/workflows/` の3つ。[testing.md](testing.md) 6章） |
| GitHub Actions の部品 | `actions/checkout` v7・`actions/setup-node` v7・`actions/setup-java` v6・`actions/upload-artifact` v7（GitHub 公式。大きい版の番号で指定）、`dorny/paths-filter` v4.0.3（変わったファイルを見る。公式でないので版の印〈コミット〉で固定） |

---

## 3. 認証の方式

| 項目 | 内容 |
|---|---|
| 方式 | JWT（講義の方針）。**アクセストークン（15分）＋リフレッシュトークン（7日）**（ユーザーの判断） |
| 保存場所 | HttpOnly・SameSite の Cookie（本番は Secure も。画面の JavaScript から読めない）。講義は Authorization ヘッダーだが、JWT を盗まれにくくするため Cookie にした（ユーザーの判断） |
| CSRF | Cookie を使うので対策を有効にする（Cookie `XSRF-TOKEN`＋ヘッダー `X-XSRF-TOKEN`。トレロ風アプリと同じ） |
| 細かい点 | [authentication.md](features/authentication.md)（ユーザー登録・ログインの実装のときに書き足す） |

トレロ風アプリはセッション方式（サーバーにログインの状態を持つ）だったので、今回は違う方式を学ぶことになる。

---

## 4. 確認元

| もの | 確認したところ |
|---|---|
| Spring Boot | https://spring.io/projects/spring-boot （2026-11-08。4.1.2） |
| Material UI | `npm view @mui/material`（2026-11-08。9.5.0。React 19 に対応） |
| Terraform | HashiCorp の更新確認 API（2026-12-20。1.17.3）、プロバイダーは Terraform Registry（aws 6.75.0・random 3.9.1） |
| MyBatis・jjwt | Maven Central（2026-11-08。4.1.0・0.13.0）。MyBatis の Spring Boot 4 対応は公式サイトの対応表で確認 |
| 画像・動画・S3 の道具 | Maven Central（2026-11-08。AWS SDK 2.57.11、Thumbnailator 0.4.21、TwelveMonkeys 3.15.3、webp-imageio 0.11.0、metadata-extractor 2.22.0、S3Mock 5.2.3） |
| 画面のライブラリ | `npm view`（2026-11-08。環境構築のときに入れた版） |
| Gatling | Gradle Plugin Portal（`io.gatling.gradle`）・Maven Central（`gatling-charts-highcharts`）の maven-metadata.xml（2026-12-19。3.17.0） |
| Playwright・axe-core | `npm view @playwright/test`・`npm view @axe-core/playwright`（2026-12-19。1.66.1・4.14.1） |
| GitHub Actions の部品 | 各部品の GitHub の最新のリリース（`gh api repos/<部品>/releases/latest`。2026-12-19） |

実際に使っている版の正は、`backend/build.gradle` と `frontend/package.json`・`e2e/package.json` と各 `package-lock.json`、`.github/workflows/*.yml`。この表は人が読むための一覧なので、版を上げたらここも直す。

## 5. 改訂履歴

| 版 | 日付 | 内容 |
|---|---|---|
| 0.1 | 2026-11-08 | たたき台を作成 |
| 0.2 | 2026-11-08 | 講義の README に合わせ、Material UI 9 と Terraform 1.17 を追加（ユーザーの判断）。HTTPS は CloudFront |
| 0.3 | 2026-11-08 | 環境構築で実際に入れた版にした。DB の読み書きを Spring Data JPA から MyBatis に、JWT の道具に jjwt、通信に axios を追加。認証はアクセス＋リフレッシュトークン・Cookie・CSRF 有効（ユーザーの判断） |
| 0.4 | 2026-11-08 | 画像・動画の投稿で、AWS SDK・Thumbnailator・TwelveMonkeys・webp-imageio・metadata-extractor・S3Mock を追加（版も確定） |
| 0.5 | 2026-11-21 | API 仕様書（Swagger）のために springdoc-openapi 3.2.0 を追加 |
| 0.6 | 2026-11-21 | 単体テスト（#49）のために Mockito・JaCoCo 0.8.16 を追加 |
| 0.7 | 2026-11-21 | 画面の部品・フックのテスト（#53）のために React Testing Library 16.3.3・jsdom 31.0.1・Vitest のカバレッジを追加。Vitest を 5.1.1 に |
| 0.8 | 2026-12-19 | 性能テスト（#61）のために Gatling 3.17.0 を追加 |
| 0.9 | 2026-12-19 | E2E テスト（#64）のために Playwright 1.66.1・@axe-core/playwright 4.14.1 を追加 |
| 1.0 | 2026-12-19 | CI（#66）のために GitHub Actions の部品の版を追加（#66 で書き漏らした行を #70 で足した） |
| 1.1 | 2026-12-19 | AWS の構成の変更（infrastructure.md 0.7）に合わせ、AWS の行を S3＋CloudFront・ECS Fargate にし、Nginx の行を ECS Fargate・ECR に置きかえた（#70） |
| 1.2 | 2026-12-20 | デプロイの準備（#72）のために Spring Boot Actuator と、コンテナの土台（`eclipse-temurin:25-jre-noble`）を追加 |
| 1.3 | 2026-12-20 | Terraform とデプロイのスクリプト（#74）のために、Terraform 1.17.3・aws プロバイダー 6.75.0・random 3.9.1 に版を確定 |
| 1.4 | 2026-12-20 | AWS で確かめた版：Terraform 1.17.3・aws プロバイダー 6.75.0・random 3.9.1・RDS PostgreSQL 18.3・Docker 29・AWS CLI 2.39.3（#78） |
| 1.5 | 2027-01-02 | 状態を「確定」にした（#82） |
