# インフラ構成：RaiseTechtimeline

| 項目 | 内容 |
|---|---|
| 版 | 0.11 |
| 作成日 | 2026-11-08 |
| 状態 | **現時点の案**（S3＋CloudFront・ECS Fargate・ALB。Terraform（`terraform/`）とデプロイのスクリプト（`deploy/`）は書いた（#74）。2026-12-20 に AWS（シドニー）に作って確かめ、`terraform destroy` で片付けた。手順と結果は [deployment.md](deployment.md)） |
| リージョン | シドニー（ap-southeast-2）。**東京は使わない** |

---

## 1. 構成概要（設計方針）

フロントエンドは **S3＋CloudFront**、バックエンドは **ALB → ECS Fargate（Spring Boot）→ RDS** とする（2026-12-19、ユーザーの決定）。**EC2 と Nginx は使わない**。CloudFront が画面と API のリクエストを振り分け、画像・動画は画面用とは別の S3 バケットに保存する。

| 方針 | 内容 |
|---|---|
| 画面と API の入口 | 利用者が開くのは CloudFront の住所（`https://xxxx.cloudfront.net`）。画面は S3、`/api`・`/api/*` は ALB に振り分ける。ALB は自分の CloudFront からの通信だけをアプリへ転送する |
| HTTPS | CloudFront に最初から付いている証明書（`*.cloudfront.net`）を使う。**独自ドメインは使わない**（ユーザーの決定）ので、ACM の証明書・Route 53 もいらない |
| フロントエンド | React を Node.js 24 でビルドし、`dist/` を非公開の S3 に配置する。CloudFront が配信するので、Nginx は不要 |
| バックエンド | Spring Boot をコンテナにし、ECS Fargate で動かす。ALB が Spring Boot の 8081 番へ直接転送する。EC2・systemd の管理はしない |
| 画面と API は同じオリジン | 画面からは相対パス `/api/...` で呼ぶ。公開 URL のドメインが同じなので、画面と API の間の CORS 設定はいらない。メディア用 S3 の CORS は別に設定する |
| DB は RDS | PostgreSQL 18。インターネットには出さない |
| 画像・動画は S3 | メディア用バケットは公開しない。画面には期限付きの URL を渡す。画像は Spring Boot を通して保存し、大きい動画はブラウザから S3 へ直接送る（Spring Boot が作った期限付きの送り先 URL を使う） |
| 秘密の情報 | DB のパスワード・JWT の鍵は Parameter Store に入れる。コードや Git には書かない |
| 作り方 | **Terraform**（AWS の部品をコードで書いて作る道具。講義と同じ）。ファイルは `terraform/`。作り直しや片付け（`terraform destroy`）がコマンドでできる |
| 費用 | Fargate は常時1タスク、RDS は Single-AZ から始める。NAT Gateway は使わず、Fargate の外向き通信はパブリック IP を使う。使わないときは、データを残すか確認して `terraform destroy` で片付ける |

---

## 2. アーキテクチャ図

```mermaid
flowchart LR
  U[利用者のブラウザ] -->|HTTPS 443| CF[CloudFront<br>画面と API の入口]

  subgraph AWS["AWS シドニー（ap-southeast-2）"]
    subgraph VPC
      subgraph PUB["パブリックサブネット（2つの AZ）"]
        ALB[ALB<br>ロードバランサー]
        subgraph ECS["ECS Fargate サービス（常時1タスクから開始）"]
          SB[Spring Boot コンテナ :8081<br>API]
        end
      end
      subgraph PRI["プライベートサブネット（2つの AZ）"]
        RDS[(RDS PostgreSQL 18<br>Single-AZ)]
      end
    end
    WEB[(S3<br>React のビルド結果)]
    S3[(S3<br>画像・動画・アイコン)]
    ECR[ECR<br>コンテナイメージ]
    PS[Parameter Store<br>秘密の情報]
    CW[CloudWatch Logs<br>ログ]
  end

  CF -->|画面・JS・CSS<br>HTTPS・OAC| WEB
  CF -->|/api・/api/*<br>HTTP 80| ALB
  ALB -->|HTTP 8081<br>タスクのプライベート IP| SB
  SB -->|5432| RDS
  SB -->|IAM ロール| S3
  U -.->|動画の送信・メディア表示<br>HTTPS・期限付き URL| S3
  ECR -.->|起動時にイメージを取得| ECS
  PS -.->|起動時に環境変数へ注入| ECS
  ECS -.->|awslogs| CW
```

テキストで書くと：

```
利用者 ──HTTPS──▶ CloudFront ── 画面 ──HTTPS──▶ S3（React）
                           └─ API ──HTTP──▶ ALB ──HTTP :8081──▶ ECS Fargate（Spring Boot）
                                                                  ├──▶ RDS（PostgreSQL）
                                                                  └──▶ S3（画像・動画）
利用者 ──動画の送信・メディア表示：期限付き URL／HTTPS──▶ S3（画像・動画）
```

- CloudFront は世界中にある AWS の配信の拠点。シドニーリージョンを選ぶものではなく、AWS 全体で1つ作る
- 独自ドメインを使わない現在の方針では、CloudFront → ALB は HTTP。**この区間と ALB → Fargate の通信は暗号化されない**。「AWS 内だから暗号化されている」とは扱わない。CloudFront → ALB も HTTPS にする場合は、ALB 向けのドメインと対応する証明書を含めて設計を見直す
- 図の2つの AZ はサブネットを用意する範囲を表す。常時1タスクと RDS Single-AZ は、複数 AZ で同時稼働する構成ではない

---

## 3. AWS サービス一覧

| サービス | 役割 | 現時点の案 |
|---|---|---|
| CloudFront | 画面と API の入口 | 1つ。HTTP は HTTPS へ移す。S3 と ALB の2つのオリジン（配信元）を設定する。詳細は5章 |
| CloudFront Functions | React Router の画面 URL の書き換え | S3 向けのビヘイビアにだけ付け、画面ルートを `/index.html` に書き換える。API と静的ファイルは対象外 |
| VPC | AWS の中の自分専用のネットワーク | 2つの AZ にパブリックサブネット2つ・プライベートサブネット2つ。RDS の DB サブネットグループは2つの AZ を含める |
| ALB（Application Load Balancer） | CloudFront から受けて Spring Boot へ渡す | 1つ。HTTP（80）。ターゲットグループは `ip` 型、接続先はタスクのプライベート IP の 8081 番 |
| ECS Fargate | Spring Boot のコンテナを動かす | ECS クラスター1つ・サービス1つ。常時1タスクから開始。詳細は4章 |
| ECR | コンテナイメージの保管 | Spring Boot 用のリポジトリ。コミット ID などの変更しないタグを使い、タスク定義ではイメージの digest で版を固定する |
| RDS | PostgreSQL のデータベース | PostgreSQL 18、Single-AZ（大きさは後で決める）。自動バックアップ7日 |
| S3（フロントエンド用） | React のビルド結果の保存 | 非公開のバケット1つ。通常の S3 オリジンと OAC を使う。静的ウェブサイトホスティングは使わない |
| S3（メディア用） | 投稿の画像・動画、アイコンの保存 | 非公開のバケット1つ。`tmp/` は1日で自動削除。動画の直接アップロード用に、CloudFront のオリジンからの PUT を CORS で許可する。認可は期限付き URL で行う |
| IAM | 権限の管理 | タスク実行ロールとタスクロールを分ける（6.2） |
| Systems Manager Parameter Store | 秘密の情報の保管 | `SecureString` に保存し、ECS が起動時にコンテナの環境変数へ注入する |
| CloudWatch | ログ・監視 | `awslogs` で標準出力・標準エラーを送り14日保存。ALB の5xx・異常なターゲット、ECS のタスク不足や起動失敗、ERROR ログ、RDS の空き容量を監視する |
| SNS | 知らせ | アラームの知らせをメールで送る。トピック1つ。メールアドレスは Terraform の変数で渡し、Git には書かない |
| AWS Budgets | 料金の見張り | 料金が発生しそうなときにメール |

---

## 4. ECS Fargate の構成

| 項目 | 内容 |
|---|---|
| コンテナ | Spring Boot の1コンテナ。`backend/Dockerfile`（土台は `eclipse-temurin:25-jre-noble`＝Ubuntu 24.04・glibc。Alpine〈musl〉は WebP の部品が動かないので使わない）。root 以外のユーザー（UID 10001）で jar を実行する。jar はパソコンで作ってからイメージに入れる。CPU は x86_64（ユーザーの決定）。Nginx・Node.js は実行用コンテナに入れない |
| ポート | 現在の `backend/src/main/resources/application.yml` に合わせて **8081** |
| タスク数 | 常時1タスク。ECS サービスが異常なタスクを置き換える。更新時には一時的に新旧のタスクが重なる |
| リソース | 1 vCPU・2 GiB（決定済み）。2026-12-20 の実測：メモリは最大 約 15%（約 300 MB）、CPU は起動時だけ 100%・ふだんは平均 約 8%、Spring Boot の起動は約 20 秒。余裕があるので、費用を下げたいときは 0.5 vCPU・1 GiB も候補（起動が遅くなる。未確認） |
| ネットワーク | `awsvpc`。パブリックサブネットに配置し、`assign_public_ip` を有効にする。インターネットゲートウェイへの経路を用意し、ECR・Parameter Store・CloudWatch などへ外向き通信できるようにする。受信は ALB からだけ許可 |
| 設定 | `DB_URL`・`DB_USERNAME`・`S3_BUCKET` などはタスク定義の環境変数。`SNS_DB_PASSWORD`・`SNS_JWT_SECRET` は Parameter Store を参照する `secrets` で注入する。DB 接続先は RDS の 5432 番 |
| ログ | 既存の構造化 JSON ログを標準出力に出し、`awslogs` で CloudWatch Logs へ送る。EC2 用のログエージェントは使わない |
| ヘルスチェック | **Spring Boot Actuator の readiness**（`/actuator/health/readiness`。DB につながるかも見る）を ALB が 8081 番で確認する（2026-12-20、ユーザーの決定。#72）。ログインなしで 200・`{"status":"UP"}` だけを返し、DB の名前などの中身は出さない。`health` 以外の Actuator は公開しない。`/api` の外なので、CloudFront からは届かない。手元の Docker で、200 と中身を出さないことを確かめた。AWS でも、ALB のターゲットが healthy になることを確かめた（2026-12-20） |
| 更新 | 新しいイメージのタスク定義を登録し、ECS サービスを更新する。デプロイサーキットブレーカーと自動ロールバックを有効にし、起動猶予を設定する |

- WebP のネイティブライブラリ（libwebp）がコンテナの OS・CPU アーキテクチャで動くことと、Java 25 の `--enable-native-access=ALL-UNNAMED` を実行時に渡すことを確認する
- アプリのログイン失敗回数は現在タスク内のメモリに保存する。タスク交換で記録が消え、新旧タスクが重なる間は共有されない。常時複数タスクに増やす前に、回数制限の共有と定期処理の重複実行への対応を検討する
- 1タスク構成は障害時の無停止を保証しない。プライベートサブネットへ移す場合は、NAT Gateway または必要な VPC エンドポイントと、その費用を設計し直す

## 5. CloudFront と API の配信設定

| URL・対象 | 行き先 | 設定 |
|---|---|---|
| `/api`・`/api/*` | ALB → Spring Boot | API のビヘイビアを画面より優先する。`CachingDisabled` でキャッシュしない。GET・HEAD・OPTIONS・PUT・POST・PATCH・DELETE を許可する |
| `/assets/*` | フロントエンド用 S3 | ハッシュ付きの JS・CSS を長くキャッシュする |
| `/index.html` | フロントエンド用 S3 | 短いキャッシュ、または毎回再検証する。更新時に古い HTML が残らないようにする |
| `/`・React Router の画面 URL | フロントエンド用 S3 | S3 向けの CloudFront Functions で `/index.html` に書き換える。静的ファイルのパスは書き換えない |

- API のオリジンリクエストポリシーは、認証用 Cookie、`X-XSRF-TOKEN` などの必要なヘッダー、検索・ページング用のクエリ文字列を転送する。`Set-Cookie` もブラウザへ届くことを確認する。API の応答を共有キャッシュに保存しない
- SPA 対応のために、配信全体の 403・404 を一律で `index.html`／200 に置き換えない。API の 401・403・404 と JSON のエラー応答をそのまま返す
- フロントエンド用 S3 は OAC（CloudFront からのアクセスを許可する仕組み）を使い、その配信の ARN を条件に読み取りを許可する。API の Cookie は S3 へ転送しない
- セキュリティヘッダーは CloudFront のレスポンスヘッダーポリシーと Spring Security で設定し、重複や矛盾がないようにする
- 画像は1枚ずつ API に送る。現行の Spring Boot の上限はファイル 6MB・リクエスト 7MB、画像の業務上の上限は1枚5MB。動画は期限付き URL で S3 へ直接送るので、ALB・Spring Boot は通らない
- 接続元 IP は、CloudFront が付ける **`CloudFront-Viewer-Address`**（「住所:ポート」）の「:」より前を使う（2026-12-20、ユーザーの決定。`ClientIpResolver`、設定 `app.client-ip.use-cloudfront-viewer-address` を本番だけオン）。API のオリジンリクエストポリシーでこのヘッダーを ALB へ渡す。利用者が付けた `X-Forwarded-For` の先頭は信じない。ヘッダーがない・形が違うときは `getRemoteAddr()`。このヘッダーを ALB へ渡すことは、AWS の管理ポリシー `Managed-AllViewerAndCloudFrontHeaders-2022-06` が `CloudFront-Viewer-Address` を含むことを `aws cloudfront get-origin-request-policy` で確かめた（2026-12-20）。**AWS で確かめた（2026-12-20）**：偽の `CloudFront-Viewer-Address`・`X-Forwarded-For` を付けても記録されず、本当の接続元（自分の公開 IP）が記録された。CloudFront は IPv6 の接続元も渡すので、`clientIp` に IPv6 が出ることがある
- ALB が見るのは HTTP なので、`request.isSecure()` は false になる。これに左右されないよう、認証の Cookie と `XSRF-TOKEN` の Cookie の Secure は設定（`app.auth.cookie-secure`）で付ける
- 認証 Cookie の `Secure` は有効にする。Cookie の Domain を ALB のドメインに固定せず、CloudFront の住所で認証・更新・ログアウトが動くことを確認する

## 6. セキュリティ（ポート・アクセス制限）

### 6.1 セキュリティグループ（通信の許可の一覧）

| 相手 | 受け付けるポート | どこから |
|---|---|---|
| ALB | 80 | **CloudFront からだけ**（AWS が用意している CloudFront の住所の一覧〈マネージドプレフィックスリスト〉を使う） |
| Fargate のタスク | 8081 | **ALB のセキュリティグループからだけ** |
| RDS | 5432 | **Fargate のセキュリティグループからだけ** |

- CloudFront の住所の一覧は、ほかの人の CloudFront も含む。そこで、CloudFront から ALB へ送るときに秘密の値のヘッダーを付け、ALB はそのヘッダーがある通信だけをタスクへ転送する。それ以外のデフォルト応答は403にする。秘密の値はコード・ログに書かない
- Fargate にはパブリック IP を付けるが、インターネット全体からの受信は許可しない。SSH（22番）も開けない。ALB はタスクのプライベート IP へ接続する
- RDS は「インターネットから使えない」設定（`publicly_accessible = false`）にし、プライベートサブネットに置く

### 6.2 そのほか

| 項目 | 内容 |
|---|---|
| S3 | 両バケットで「パブリックアクセスをすべてブロック」を有効。フロントエンド用は CloudFront の OAC に読み取りを許可。メディア用はタスクロールと期限付き URL で読み書きする |
| タスク実行ロール | ECS が ECR のイメージ取得、CloudWatch Logs への送信、Parameter Store の `ssm:GetParameters` を行う。カスタマー管理 KMS キーを使う場合は必要な `kms:Decrypt` も許可する |
| タスクロール | Spring Boot がメディア用 S3 で必要なオブジェクトの読み取り・保存・コピー・削除を行う。フロントエンド用 S3 への書き込み権限は付けない |
| 暗号化 | RDS・S3 は保存するデータを暗号化。利用者 → CloudFront、CloudFront → S3、利用者 → メディア用 S3 は HTTPS。API のオリジン側の HTTP 区間は2章に記載 |
| 秘密の情報 | Parameter Store（`SecureString`＝暗号化して保存） |

- Parameter Store の値を変えても、起動済みコンテナの環境変数は変わらない。新しいタスクを起動して反映する
- S3 の CORS はブラウザによる通信の許可であり、アクセスの認可ではない。メディア用 S3 の非公開設定と期限付き URL を併用する
- Terraform の state に秘密の値が入る可能性があるため、state を Git に入れず、保管先のアクセス権を制限する

## 7. デプロイ手順（概要）

詳しいコマンドと結果は [deployment.md](deployment.md)。AWS リソースは Terraform で作り、アプリのビルド・イメージ登録・S3 への配置は分けて実行する。

1. VPC・サブネット・経路・セキュリティグループ、RDS、S3 の2バケット、ECR、IAM ロール、Parameter Store、ログの保存先を用意する
2. バックエンドをビルド・コンテナ化し、ECR へ登録する。WebP 変換がコンテナ内で動くことを確認する
3. 登録済みイメージを参照する ECS タスク定義とサービスを作り、ALB の `ip` 型ターゲットグループへ 8081 番で接続する。ECR にまだイメージがない状態で初回タスクを起動しないよう、構築を段階に分ける
4. Spring Boot の起動時に Flyway がマイグレーションを適用する。既存 DB を更新するときは、先にスナップショットを取る
5. CloudFront に S3・ALB のオリジン、ビヘイビア、OAC、画面 URL の書き換え、ALB への秘密のヘッダーを設定する。メディア用 S3 の CORS に CloudFront のオリジンを設定する
6. React を Node.js 24 でビルドし、`dist/` をフロントエンド用 S3 に配置する。静的ファイルを先に、`index.html` を最後に配置し、必要な CloudFront のキャッシュ無効化を行う。直前の画面が参照するハッシュ付きファイルを直ちに消さない
7. ログイン・トークン更新・ログアウト・投稿・画像と動画の送信と表示、画面 URL の直接アクセスと再読み込み、API のエラー応答を確認する。ALB・Fargate への直接アクセスが拒否されることと、監視・ログも確認する

更新に失敗したら、バックエンドは直前の正常なイメージを参照するタスク定義へ、フロントエンドは保存しておいた直前のビルド結果へ戻す。DB の変更は ECS のロールバックでは戻らないため、旧アプリとの互換性か DB の復元を別に判断する。

## 8. 未決事項

| 項目 | 選択肢 |
|---|---|
| Fargate・RDS の大きさ | 決定済み（2026-12-20、ユーザー）：Fargate は 1 vCPU・2 GiB（x86_64）、RDS は `db.t4g.micro`・20 GB gp3・Single-AZ。目安は全部で約 0.125 USD／時（約 3 USD／日）。実際の使われ方は 4章。費用は、動かした時間 × 約 0.125 USD／時で見積もる（Cost Explorer の反映は翌日以降） |
| ビルド・デプロイの実行場所 | 決定済み（2026-12-20、ユーザー）：パソコンから PowerShell 7 のスクリプト（`deploy/deploy-backend.ps1`・`deploy-frontend.ps1`）。GitHub Actions は使わない（組織の制限で OIDC が作れず、鍵を GitHub に置くことになるため）。サーバーの版は `terraform/image.auto.tfvars` の digest で決め、置き直しは `terraform apply`（毎回ユーザーが確かめてから） |
| ヘルスチェック | 決定済み（4章）。数字は Terraform に書いた：ALB は 15 秒おき・時間切れ 5 秒・正常 2 回・異常 3 回、ECS の起動猶予は 120 秒、タスクの入れ替えを待つ時間 30 秒。2026-12-20 に、この数字でタスクは約 1 分で healthy になった |
| プロキシ経由の情報 | 接続元 IP の取り方は決定済み（5章）。確かめた（2026-12-20。deployment.md 8章）：偽のヘッダーは記録されず、Cookie・`X-XSRF-TOKEN` は ALB まで届いた。2つの別の接続元で別々に数えることは未確認 |
| 可用性・スケール | 初期は常時1タスク・RDS Single-AZ。複数タスク化の際はログイン失敗回数の共有・定期処理の重複実行を検討する |
| 動画の配信 | 今は S3 の期限付き URL から直接。見る人が増えて費用や速さが気になったら、S3 も CloudFront から配る |

### 8.1 関連文書の追従（#70 で直した）

0.7 の構成の変更に合わせて、次の文書の EC2・Nginx 前提の記述を直した（2026-12-19、#70）。

- [operations.md](operations.md) 0.2：
  - 監視：EC2 の状態の監視を、ALB の正常なターゲットの数と ECS の監視へ
  - ログと定期の作業：systemd・ログのエージェント・OS の更新を、`awslogs` とイメージの作り直しへ
  - 片付け・費用：ECR と2つの S3 を含む片付け、費用の対象（Fargate・パブリック IP・ECR）
  - デプロイと戻し方：タスク定義の版で戻す形へ
- [incident-response.md](incident-response.md) 0.3：
  - 見る場所：EC2・Nginx の確認の手順を、ECS のサービスのイベント・停止の理由・コンテナのログ・ALB のターゲットの確認へ
  - 足したもの：画面のファイルの 403・404、タスクのメモリ・一時ファイルの置き場
- [requirements.md](requirements.md) 0.4（N-30・公開先・未決事項）
- [tech-stack.md](tech-stack.md) 1.1（Nginx の行を ECS Fargate・ECR に）
- [logging.md](logging.md) 0.2（本番のログの送り方・接続元）
- [features/post.md](features/post.md) 0.9
- README

デプロイの作業（Dockerfile・Terraform・ヘルスチェックの追加など）で決まったことは、そのときにこれらの文書にも書き足す。

### 8.2 AWS 公式資料

- [CloudFront による SPA と API の配信](https://docs.aws.amazon.com/solutions/improved-single-page-application-performance-using-amazon-cloudfront/)
- [S3 オリジンのアクセス制限（OAC）](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [ALB の CloudFront 向けアクセス制限](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html)
- [Fargate のネットワーク](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-task-networking.html)
- [ECS と ALB の連携](https://docs.aws.amazon.com/en_en/AmazonECS/latest/developerguide/alb.html)
- [ECS のタスク実行ロール](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_execution_IAM_role.html)
- [Parameter Store の値を環境変数で渡す](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-ssm-paramstore.html)

## 9. 改訂履歴

| 版 | 日付 | 内容 |
|---|---|---|
| 0.1 | 2026-11-08 | 講義の方針（ALB・EC2・RDS・S3）をもとに、現時点の案を作成 |
| 0.2 | 2026-11-08 | 動画の追加に合わせ、動画はブラウザから S3 へ直接送る形にした。S3 のライフサイクル・CORS、Nginx の上限を変更 |
| 0.3 | 2026-11-08 | HTTPS は ALB の前に置いた CloudFront で付けることにした（ユーザーの決定）。ALB は CloudFront からだけ受け付ける。独自ドメインは使わない（ユーザーの決定。ACM・Route 53 も使わない） |
| 0.4 | 2026-11-08 | AWS は Terraform で作ることにした（講義に合わせたユーザーの判断）。未決事項から外した |
| 0.5 | 2026-11-08 | 画像も選んだときに `tmp/` へ置く形になったので、S3 の `tmp/` の説明を直した。EC2 で WebP の道具（libwebp）が動くかは、デプロイのときに確かめる |
| 0.6 | 2026-11-21 | 運用設計書（#57）に合わせて、CloudWatch のアラームと SNS（メールの知らせ）を足した（ユーザーの決定）。運用は [operations.md](operations.md)、障害の手順は [incident-response.md](incident-response.md) |
| 0.7 | 2026-12-19 | ユーザーの決定により、画面を S3＋CloudFront、API を ALB → ECS Fargate（Spring Boot）へ変更し、EC2・Nginx を廃止。ECR・OAC・タスクの権限とネットワーク、キャッシュ・認証情報の転送、デプロイと戻し方、未決事項・関連文書への影響を整理 |
| 0.8 | 2026-12-19 | 8.1 の関連文書（operations.md・incident-response.md など）を新しい構成に合わせて直したので、8.1 を「直した」に書きかえた（#70） |
| 0.9 | 2026-12-20 | デプロイの準備（#72）で決めたことを書いた：ヘルスチェックは Actuator の readiness・接続元 IP は `CloudFront-Viewer-Address`・コンテナの土台と実行ユーザー・CPU は x86_64。`XSRF-TOKEN` の Cookie にも Secure を付ける |
| 0.10 | 2026-12-20 | Terraform とデプロイのスクリプト（#74）を書いたので、Fargate・RDS の大きさ・デプロイの実行場所・ヘルスチェックの数字を決定済みにした。管理ポリシーが `CloudFront-Viewer-Address` を含むことを確かめた |
| 0.11 | 2026-12-20 | AWS（シドニー）に作って確かめた（#78）：Fargate の実測・ヘルスチェック・接続元 IP（偽のヘッダーは記録されない）・ALB のセキュリティグループのルール数が収まったこと。確かめたあと destroy で片付けた。手順書は [deployment.md](deployment.md) |
