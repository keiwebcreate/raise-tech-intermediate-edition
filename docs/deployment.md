# デプロイ手順書：RaiseTechtimeline

最終更新：2026-12-20（AWS シドニーに作って確かめた。イシュー #78）

このアプリを AWS に公開するための手順と、その考え方をまとめた文書。AWS や Terraform を初めて使う人が、この文書だけで同じ環境を作り直し・削除できることを目指す。

- 構成の設計は [infrastructure.md](infrastructure.md)、運用の決まりは [operations.md](operations.md)、障害のときの手順は [incident-response.md](incident-response.md) を参照
- 講義のスクショは使っていない（ユーザーの判断、2026-12-20）。構成は infrastructure.md を正とした
- AWS の画面（マネジメントコンソール）は、確認と、コマンドでできない初期設定にだけ使う。作るのはすべて **Terraform** と **AWS CLI**、デプロイのスクリプト（`deploy/*.ps1`）で行う
- **2026-12-20 に実際に作って確かめ、確かめ終わったあと `terraform destroy` で片付けた**（9章）。この文書の「確かめた結果」は、その日のもの

## 1. 用語

| 用語 | 意味 |
|---|---|
| リージョン | AWS のデータセンターがある地域。このアプリはシドニー（`ap-southeast-2`）。**東京は SCP で断られるので使わない**。CloudFront だけは世界共通なので例外 |
| SCP（サービスコントロールポリシー） | 組織が、アカウントで使ってよい範囲に付けた上限の決まり。IAM の権限より上の段にあり、禁止されたものは IAM で許しても使えない |
| Terraform | 欲しい形を `.tf` ファイルに書くと、今の AWS と比べて足りないものを作り、違うものを直す道具。`plan`（何が変わるかを見る）→ `apply`（変える）の順で使う |
| state | Terraform が「何を作ったか」を覚えておく記録（`terraform.tfstate`）。秘密の値が入ることがあるので Git に入れない |
| ECR | コンテナのイメージを置く場所 |
| digest | イメージの中身から決まる、変わらない目印（`sha256:…`）。タグは付け替えられるが、digest は付け替えられない。タスク定義はこれでイメージを指す |
| Fargate | サーバーを自分で用意せずにコンテナを動かす仕組み（ECS の動かし方の1つ） |
| タスク | 動いているコンテナ1つ分。ECS の「サービス」が、決めた数（今は 1）のタスクを動かし続ける |
| ALB | リクエストをタスクに振り分ける入口（ロードバランサー） |
| CloudFront | AWS の配信の仕組み。`https://xxxx.cloudfront.net` の住所と HTTPS の証明書が無料で使える |
| OAC | CloudFront だけが S3 のファイルを読めるようにする仕組み |
| Parameter Store | 秘密の値（DB のパスワードなど）を暗号化して置く場所 |
| SNS | アラームの知らせをメールで送る仕組み。最初に確認のメールが届き、リンクを押すまで届かない |
| ephemeral・write-only | Terraform が、その場で作った秘密の値を state やログに残さず、RDS と Parameter Store に「書き込むだけ」で渡す書き方 |

## 2. 構成

### 2.1 段階（2回に分けて作る）

ECS のタスクは ECR にイメージがないと起動できない。そこで、2回に分けて作る。

| 段階 | 作るもの | 個数（`plan`） |
|---|---|---|
| 1 | サーバー以外の全部：VPC・サブネット・セキュリティグループ・ALB・RDS・ECR・S3 2つ・CloudFront・Parameter Store・IAM・ログ・SNS・アラーム A1・A3・A4 | 60 個を追加 |
| 2 | イメージを ECR に置いたあと、ECS のタスク定義・サービス・アラーム A2 | 3 個を追加 |

Terraform は `var.image_digest`（`terraform/image.auto.tfvars` に書く）が空のとき、ECS のタスク定義・サービス・A2 を作らない。`deploy/deploy-backend.ps1` が、イメージを置いたあとにこのファイルを書く。

### 2.2 構成の全体

[infrastructure.md](infrastructure.md) の2章の図のとおり。

```
利用者 ──HTTPS──▶ CloudFront ── 画面 ──▶ S3（React）
                           └─ /api ──HTTP :80──▶ ALB ──HTTP :8081──▶ ECS Fargate（Spring Boot）
                                                                       ├──▶ RDS（PostgreSQL 18）
                                                                       └──▶ S3（画像・動画）
```

### 2.3 決めたこと

| # | 決めたこと | 理由 |
|---|---|---|
| 1 | デプロイは**パソコンから** PowerShell 7 のスクリプトで流す。GitHub Actions は使わない | 組織の制限で OIDC が作れず、鍵を GitHub に置くことになるため |
| 2 | ヘルスチェックは Actuator の readiness（`/actuator/health/readiness`） | DB につながるかも見る。`/api` の外なので CloudFront からは届かない |
| 3 | 接続元 IP は `CloudFront-Viewer-Address` の「:」より前 | ALB を通ると、ふつうの取り方では全員が ALB の住所に見え、1人の失敗で全員がログインできなくなる |
| 4 | CPU は x86_64。1 vCPU・2 GiB、RDS は `db.t4g.micro`・20 GB gp3・Single-AZ | パソコンと同じ CPU なので、手元の Docker で本番と同じイメージを確かめられる |
| 5 | NAT Gateway・EC2・Nginx は使わない。タスクはパブリックサブネットに置き、パブリック IP で外へ出る | NAT Gateway は月に約 30 USD 以上かかる |
| 6 | DB のパスワード・JWT の鍵は、Terraform がその場で作って RDS と Parameter Store に書き込むだけ（write-only）。誰も値を知らない | state・ログ・チャットに出さないため（N-29）。destroy して作り直すと値が変わり、全員がもう一度ログインする |
| 7 | CloudFront → ALB の秘密のヘッダー（`X-Origin-Verify`）は state に残る | CloudFront の設定に書く値のため。state は Git に入れない |
| 8 | アプリは DB のマスターユーザー（`sns_app_user`）をそのまま使う | VPC の中で SQL を流す仕組み（踏み台）がなく、別のユーザーを作れないため |
| 9 | ECR と2つの S3 は `force_destroy = true`（中身ごと消える） | destroy を1回で終えるため。消す前に、画像と動画を消してよいかを確かめる |
| 10 | CloudFront の価格の区分は `PriceClass_200`（日本とオーストラリアを含む）。独自ドメインは使わない | 無料の証明書（`*.cloudfront.net`）を使うため |
| 11 | AWS Budgets は Terraform では既定で作らない（`create_budget = false`） | アカウントに、0.01 USD を超えたらメールが届く予算がすでにあるため |
| 12 | 確かめるのは 1〜2 日で終えて、destroy する | 月の支出の上限が 20 USD で、動かしっぱなしだと 1 週間ほどで届くため |

## 3. 料金とクレジット

### 3.1 決まり

- AWS Projects の**月の支出の上限は 20 USD**。クレジットは `aws freetier get-account-plan-state` で残りを見る（2026-12-20 の作業前：約 159.83 USD）。0.01 USD を超えたらメールが届く「ゼロ支出予算」が、すでにある
- この構成は、動かしている間 **約 0.125 USD／時（約 3 USD／日）**。動かしっぱなしだと、1 週間ほどで月の上限に届く
- 作る前に、**今月の使った額・クレジットの残り・上限までの日数**を確かめる（4.4）。Cost Explorer の反映は 1 日ほど遅れるので、作った直後の数字は 0 のまま。**動かした時間 × 0.125 USD** で見積もる
- 高いもの（NAT Gateway など）を足すときは、先に料金を伝えて相談する

### 3.2 料金の目安（シドニー）

| 部品 | 目安 | 備考 |
|---|---|---|
| ALB | 約 0.025 USD／時 | 置いているだけでかかる。止められない |
| ECS Fargate（1 vCPU・2 GiB） | 約 0.06 USD／時 | 段階 2 から |
| パブリック IPv4 アドレス（ALB 2つ・タスク 1つ） | 約 0.015 USD／時 | 1つごと・時間ごと |
| RDS（`db.t4g.micro`・20 GB gp3） | 約 0.025 USD／時 | 止めても 7 日で自動で動き出す |
| CloudFront・S3・ECR・CloudWatch・SNS | 確かめる程度の量ではごくわずか | 量でかかる |
| 合計 | **約 0.125 USD／時** | 段階 1 だけなら約 0.05〜0.065 USD／時 |

2026-12-20 に作った環境は、日本時間の 08:40 ごろ（段階 1 の apply）から 09:44（destroy が終わった時刻）まで、約 1 時間 5 分だけ動かした。目安は 0.125 USD × 約 1.1 時間 ＝ **約 0.14 USD 以下**（段階 1 だけの時間は単価が低い）。Cost Explorer に出るのは翌日以降なので、実際の金額は反映後に見て確かめる（9.4）。

## 4. 準備（最初に1回だけ）

### 4.1 道具を入れる

| 道具 | 版（2026-12-20） | 確かめ方 |
|---|---|---|
| Terraform | 1.17.3（`terraform/versions.tf` は `>= 1.17`） | `terraform version`。古ければ `winget upgrade Hashicorp.Terraform` |
| AWS CLI | 2.39.3 | `aws --version` |
| Docker Desktop | 29.x | `docker version` |
| PowerShell 7 | 7.7.1 | `pwsh --version` |
| Node（fnm で 24） | 24 | `deploy-frontend.ps1` が自分で切り替える |
| Trivy（設定ミスを調べる） | 0.76.1 | `trivy --version` |

プロバイダー（Terraform が AWS を操作する部品）は `aws ~> 6.75`・`random ~> 3.9`。`terraform/.terraform.lock.hcl` は Git に入れて、版を固定する。

### 4.2 AWS にログインする

IAM ユーザーのアクセスキーを `aws configure` で設定する。**リージョンは `ap-southeast-2`**（環境変数 `AWS_REGION`・`AWS_DEFAULT_REGION` も、あるならシドニーにする。`deploy/common.ps1` は違うと止まる）。

```powershell
aws configure get region                       # ap-southeast-2
aws sts get-caller-identity --query Arn --output text   # IAM ユーザーが出る
```

アクセスキー・秘密の値は、チャット・Git・コマンドの引数に出さない。

### 4.3 変数の値を書く

`terraform/terraform.tfvars.example` を `terraform/terraform.tfvars` にコピーして、自分の値を書く（**Git に入れない**。`.gitignore` で外してある）。

```
alert_email = "自分のメールアドレス"
```

### 4.4 作る前の確認

1. `aws ce get-cost-and-usage` で今月の使った額、`aws freetier get-account-plan-state` でクレジットの残りを見る
2. 上限（20 USD）までの日数を、約 3 USD／日で割って伝える
3. `terraform -chdir=terraform init`

## 5. 段階 1：サーバー以外を作る

決まり：**`apply` の前に、必ず `plan -out` の中身（数と料金の目安）を見て、確かめてから流す**。

```powershell
terraform -chdir=terraform plan -input=false -out=stage1.tfplan
# 出力の最後が「Plan: 60 to add, 0 to change, 0 to destroy.」なら想定どおり
terraform -chdir=terraform apply stage1.tfplan
```

- 作成にかかった時間（2026-12-20）：RDS 7 分 31 秒、CloudFront 2 分 52 秒、ALB 2 分 26 秒。全体で約 10 分
- 終わった `*.tfplan` は、フォルダの外へ移す
- **SNS の確認メール**（`AWS Notifications`）が届く。リンクの「Confirm subscription」を押す。押さないとアラームのメールが届かない（`aws sns list-subscriptions` が `PendingConfirmation` のままになる）
- `terraform -chdir=terraform output` で、CloudFront の URL・バケット名などが出る

## 6. 段階 2：サーバーを載せる

```powershell
git checkout main; git pull --ff-only          # 変更のない main でだけ流せる
pwsh -File deploy\deploy-backend.ps1
terraform -chdir=terraform plan -input=false -out=stage2.tfplan
# 「Plan: 3 to add, 0 to change, 0 to destroy.」
terraform -chdir=terraform apply stage2.tfplan
```

`deploy-backend.ps1` がすること：

1. main で、手元に変更がなく、origin/main と同じかを確かめる
2. タグは、コミットの短い ID。ECR は同じタグを上書きできない（`IMMUTABLE`）ので、同じタグのイメージがあれば、作り直さずその digest を使う
3. `gradlew.bat bootJar` → `docker build --platform linux/amd64` → ECR にログイン（パスワードは標準入力で渡す）→ `docker push`
4. タグで digest を引き直し、`terraform/image.auto.tfvars` に書く
5. **apply はしない**。「次は plan」と表示して終わる

タスクが healthy になったかを確かめる（`aws` の出力に改行コードが混じることがあるので、Git Bash では `tr -d '\r'` を付ける）：

```powershell
aws elbv2 describe-target-health --target-group-arn <ターゲットグループの ARN>
# State が healthy になる（2026-12-20：ECS サービスの作成に約 1 分）
```

## 7. 画面を載せる

```powershell
pwsh -File deploy\deploy-frontend.ps1
```

1. main で変更なしを確かめる → fnm で Node 24 → `npm ci`
2. **`MEDIA_BUCKET_ORIGIN`（画像・動画用バケットの住所）を付けて**ビルド。CSP の `img-src`・`media-src`・`connect-src` が、このバケットだけに絞られる
3. `aws s3 sync`（**`--delete` は付けない**。1つ前の画面が使うハッシュ付きのファイルを残すため）。ハッシュ付きの JS・CSS は長いキャッシュ（`immutable`）、`index.html` は最後に `no-cache` で置く
4. CloudFront のキャッシュを消す（`create-invalidation`）
5. `.js` の Content-Type が `text/javascript` かを確かめる（Windows では種類の当て方がずれることがあるため、`--content-type` をはっきり付けている）

## 8. 確かめた結果（2026-12-20）

URL は `https://<CloudFront の住所>.cloudfront.net`。ブラウザは Chrome DevTools（MCP）、API は `curl`。

| # | 確かめたこと | 結果 |
|---|---|---|
| 1 | ログイン画面が出る・新規登録・ログイン・`/api/auth/refresh` | OK。`ACCESS_TOKEN`・`REFRESH_TOKEN`・`XSRF-TOKEN` の Cookie に **Secure** が付く（`ACCESS_TOKEN`・`REFRESH_TOKEN` は HttpOnly・SameSite=Lax） |
| 2 | 投稿・いいね・コメント（Cookie と `X-XSRF-TOKEN` が ALB まで届く） | OK（curl とブラウザ） |
| 3 | `/users/<ユーザー名>` を直接開く・再読み込み | OK（200・画面が出る） |
| 3 | `/assets/nope.js` | **403**（`index.html` にならない） |
| 3 | `/actuator/health`（CloudFront 経由） | 画面の HTML（ALB のヘルスチェックには届かない） |
| 3 | `/api/posts/999999999` | ログイン前は 401、ログイン後は **404 の JSON**（`POST_NOT_FOUND`・Problem Details） |
| 4 | 画像の送信 | OK。コンテナの中で WebP になる（`.webp`） |
| 4 | 動画をブラウザから S3 へ直接 PUT（CORS） | OK。preflight が 200、`Access-Control-Allow-Origin` は CloudFront の住所だけ |
| 4 | 期限付き URL で画像・動画を取得 | OK（期限は 3600 秒。送り先の URL は 900 秒） |
| 4 | ブラウザのコンソール | CSP の違反なし（出たのはログイン前の 401 だけ） |
| 4 | ログに `restricted method`・ERROR | **0 件** |
| 5 | わざと失敗させたログインの WARN の `clientIp` | 自分の公開 IP（**IPv6**。CloudFront は IPv6 も受ける）と同じ |
| 5 | 偽の `CloudFront-Viewer-Address: 1.2.3.4:1`・`X-Forwarded-For: 1.2.3.4` を付けて失敗させる | **記録されない**（CloudFront に上書きされ、本当の接続元が記録された） |
| 5 | 2つの接続元で別々に数える（スマホ回線） | **未確認**（ユーザーの判断で、やらなかった）。記録される IP が本物の接続元で、ALB の住所ではないことまでは確かめた |
| 6 | `http://<ALB の DNS 名>/api/auth/me` | **時間切れ**（ALB のセキュリティグループが CloudFront 以外を通さない。固定の 403 までも届かない） |
| 6 | タスクのパブリック IP の 8081 番 | 時間切れ（届かない） |
| 6 | RDS の `PubliclyAccessible` | `false` |
| 7 | DB の照合順序：小文字の `é` で、表示名の `É` を検索 | ヒットした（`lower()` が ASCII 以外にも効く） |
| 8 | アラーム A1〜A4 | すべて OK。**A2 はタスクが 0 のときに鳴らなかった**（下の「A2 の直し」） |
| 9 | メモリ・CPU | メモリは最大 約 15%（約 300 MB／2 GiB）。CPU は起動時だけ 100%、ふだんは平均 約 8%。Spring Boot の起動は約 20 秒 |
| 10 | 性能テスト | **流していない**（AWS では流さない） |

**A2 の直し（#76）**：タスクが 0 になると、ALB は `HealthyHostCount` のデータ自体を出さなくなる。`treat_missing_data = "breaching"` だけでは、約 12 分たっても ALARM にならなかった。A1 と同じ `FILL(…, 0)` のメトリクス計算にしたところ、タスクを 0 にして約 7 分半で ALARM になり、SNS に通知が出た。**作った直後（タスクが healthy になる前）にも A2 は一度 ALARM になる**。確認メールのリンクを押す前だと、そのメールは届かない（正常）。

**未確認だったもので、確かめられたこと**：

- ALB のセキュリティグループのルール数（CloudFront の住所の一覧が約 55 件、上限は 60）：**収まった**
- RDS に `sslmode=require` でつながる：タスクが healthy になった（DB につながる readiness）ことで確認
- 期限付き URL の期限（3600 秒）と、タスクロールの一時的な認証情報の寿命：**1 時間以内の動作は確認。認証情報の寿命のほうが短くなる場面は未確認**

## 9. 消す・作り直す

### 9.1 消す前に決めること

1. RDS のスナップショット（DB の写し）を残すか。残さないなら、そのまま消える（確かめ用のデータだけなら不要）。**ユーザーに聞く**
2. S3（画像・動画）と ECR のイメージは、`force_destroy` で中身ごと消える。消してよいかを確かめる
3. destroy のあとで消えるもの：ユーザー・投稿・画像・動画のすべて

### 9.2 消す

```powershell
terraform -chdir=terraform plan -destroy -input=false -out=destroy.tfplan
# 消える数を見せて、ユーザーが確かめてから
terraform -chdir=terraform apply destroy.tfplan
```

そのあと：

- `terraform/image.auto.tfvars` を、フォルダの外へ移す（`rm` は使わない）
- コンソールで、シドニーと CloudFront に残っているものがないか見る（ECS・ALB・RDS・ECR・S3・CloudFront・Parameter Store・CloudWatch Logs）

### 9.3 作り直す

5〜7章をもう一度行う。ECR は空になっているので、段階 2 の `deploy-backend.ps1` でイメージを置き直す。DB のパスワード・JWT の鍵は新しく作られるので、前のログインは使えない。

### 9.4 destroy の結果

2026-12-20 の実績：

| 項目 | 結果 |
|---|---|
| plan | 0 追加・0 変更・63 削除（RDS の最終スナップショットは残さない：`skip_final_snapshot = true`） |
| apply | 63 件すべて削除。terraform の state は 0 件。約 5 分（ECS サービス 2 分 32 秒・RDS 1 分 54 秒・CloudFront 3 分 19 秒） |
| 動かした時間 | 08:40 ごろ〜09:44（約 1 時間 5 分）。目安の費用は約 0.14 USD 以下 |
| 残りものの確認（読むだけの `aws` コマンド、シドニー） | ECS クラスター・ALB・RDS・ECR・S3（`raisetechtimeline` を含む名前）・Parameter Store（`/raisetechtimeline/`）・ロググループ・SNS トピック・アラーム・VPC・IAM ロール・NAT ゲートウェイ・Elastic IP はすべて 0 件。CloudFront のディストリビューションも 0 件 |
| RDS の自動スナップショット | destroy の直後（09:44）は `rds:` で始まる名前のものが 1 件見えたが、数分後には 0 件になった（下の注） |
| 消えたデータ | 確かめ用のユーザー・投稿・画像・動画（DB と S3 ごと）。新しく作ると JWT の鍵が変わるので、前のログインは使えない |

> 注：`rds:` で始まるスナップショットは、RDS が自動で取るバックアップ。インスタンスを消すと一緒に消える設定（`delete_automated_backups` の既定は true）だが、消えるまで少し時間がかかる。destroy の直後に見えたときは、しばらくしてからもう一度 `aws rds describe-db-snapshots` で確かめる。

## 10. 安全のための決まり

### 10.1 品質チェック

Terraform・`deploy/`・`backend/Dockerfile` を変えたら、スキル `quality-check`（範囲「インフラ」）で確かめる：

```powershell
terraform -chdir=terraform fmt -check -recursive
terraform -chdir=terraform validate
trivy config --skip-files "**/*.tfplan" --ignorefile terraform/.trivyignore terraform
```

Trivy で承知のうえで外したもの（`terraform/.trivyignore` に理由と日付がある）：

| ID | 指摘 | 外す理由 |
|---|---|---|
| AWS-0053 | ALB がインターネットに公開されている | CloudFront の入口にするため。入口は CloudFront の住所の一覧からの 80 番だけで、秘密のヘッダーがない通信は固定の 403 |
| AWS-0054 | ALB のリスナーが HTTP | 独自ドメインがなく、ALB に付ける証明書がないため。CloudFront → ALB は暗号化されない（infrastructure.md に明記） |
| AWS-0033・0017・0132 | ECR・ログ・S3 を自分の KMS 鍵で暗号化していない | AWS が管理する鍵で暗号化されている。自分の鍵は月 1 USD かかる |
| AWS-0034 | Container Insights がない | 有料のメトリクスが増える。監視は大事な数か所だけ |
| AWS-0095 | SNS のトピックを暗号化していない | AWS 管理の鍵だと、CloudWatch のアラームが知らせを送れなくなる。中身はアラームの名前と状態だけ |
| AWS-0089・0090 | S3 のアクセスの記録・バージョン管理がない | 記録の置き場が要り、料金が増える。短い期間だけ動かす前提 |
| AWS-0010 | CloudFront のアクセスの記録がない | アクセスの記録は Spring Boot が CloudWatch Logs に出している |
| AWS-0011 | CloudFront に WAF がない | 月 5 USD〜で、月 20 USD の上限の中では重い。ログインの総当たりは、アプリの回数制限で守る |
| AWS-0178 | VPC フローログがない | 保存に料金がかかる。短い期間だけ動かす前提 |
| AWS-0133・0176・0177 | RDS の Performance Insights・IAM 認証・削除の保護がない | 今の規模では要らない・パスワードでつなぐ・確かめたらすぐ消す前提 |
| AWS-0104 | タスクが外の 443 番をすべての住所に許している | AWS の API へ、パブリック IP から出るため。絞るには VPC エンドポイント（有料）が要る |

### 10.2 決まり

- **秘密の値（DB のパスワード・JWT の鍵・AWS のアクセスキー・CloudFront の秘密のヘッダー）は、チャット・Git・ログ・コマンドの引数に出さない**（N-29）。本番は Parameter Store に置く。Docker に渡すときは `-e 名前` だけを書く
- `terraform apply`・`destroy` は、**`plan -out` を見て、ユーザーが確かめてから** `apply 名前.tfplan` で流す
- デプロイのスクリプトは、**変更のない main でだけ**流す。流した版がどのコミットかをはっきりさせるため。途中でコードの直しが要ったら、`fix/…` のイシューと PR でなおして、main に入れてから流す
- Terraform で作ったものを、コンソールで手で直さない（ファイルと実物がずれる）。確かめのために `aws ecs update-service` などで一時的に変えたときは、すぐ元に戻す
- AWS では性能テスト（Gatling）を流さない
- 外からの入口は、ALB（CloudFront からだけ）と CloudFront だけ。RDS とタスクの 8081 番は外から届かない

## 11. 困ったとき

| 症状 | 原因と対処 |
|---|---|
| `explicit deny in a service control policy` で断られる | リージョンがシドニー以外。`aws configure get region` と環境変数 `AWS_REGION` を確かめる。IAM の権限を足しても直らない |
| `deploy-*.ps1` が「main でだけ流します」「手元に変更があります」で止まる | 決まりどおりの動き。main に切り替え、変更をコミットか片付けしてから流す |
| Git Bash で `aws logs … /raisetechtimeline/app` が「logGroupName の形が違う」と断られる | 先頭の `/` を Windows のパスに直されている。その `aws` の行にだけ `MSYS_NO_PATHCONV=1` を付ける。**付けたまま `terraform -chdir=/c/…` や `curl @/c/…` を流すと、今度はそちらが失敗する**（パスは `C:/…` にする） |
| `aws` の結果を変数に入れたら「ARN の形が違う」 | 出力の行末に `\r` が混じっている。`tr -d '\r'` を付ける |
| `aws logs filter-log-events` の出力で日本語が化ける・Python の `utf-8` で読めない | Windows の文字コード（cp932）で出ている。読む側を `encoding='cp932'` にする |
| ログに利用者のメールアドレスで検索してもヒットしない | ログにメールアドレスは出さない設計（logging.md）。時刻と `log.level` で探す |
| Cost Explorer の今日の費用が 0 のまま | 反映は 1 日ほど遅れる。動かした時間 × 0.125 USD で見積もる |
| SNS のメールが届かない | 確認メールのリンクを押していない。`aws sns list-subscriptions` が `PendingConfirmation` なら押す |
| アラーム A2 が、作った直後に一度 ALARM になる | タスクが healthy になる前の状態。5 分以内に OK に戻る |
| `docker push` が「tag invalid: the tag is immutable」で断られる | 同じタグは上書きできない。`deploy-backend.ps1` は同じタグがあれば作り直さず、その digest を使う |
| `terraform plan` が `image_digest` の形で断られる | `terraform/image.auto.tfvars` の値が `sha256:` ＋ 64 桁の英数字ではない。`deploy-backend.ps1` を流し直す |
| ブラウザで古い画面が出る | CloudFront のキャッシュ。`deploy-frontend.ps1` はキャッシュを消す。消えるまで 1〜2 分かかることがある |

## 12. 改訂履歴

| 版 | 日付 | 内容 |
|---|---|---|
| 1.0 | 2026-12-20 | 新規作成。AWS シドニーに段階 1（60 個）・段階 2（3 個）・画面を載せて確かめた結果、A2 の直し（#76）、消す手順（#78） |
