# Parameter Store（docs/infrastructure.md 6.2）。ECS が、タスクを起動するときにここから読んで環境変数に入れる。
# 名前はアプリの環境変数と同じにする。暗号化には AWS が管理する鍵（aws/ssm）を使う。
# 値は write only（書き込むだけの項目）で渡すので、state にもログにも残らず、誰も値を知らない

locals {
  parameter_prefix = "/${var.project_name}/prod"
}

resource "aws_ssm_parameter" "db_password" {
  name = "${local.parameter_prefix}/SNS_DB_PASSWORD"
  type = "SecureString"

  # rds.tf と同じ値
  value_wo         = ephemeral.random_password.db.result
  value_wo_version = 1
}

# JWT の署名の鍵。アプリは Base64 の文字列を読み、32 バイト以上が要る。
# 英数字 64 文字は、正しい Base64 として 48 バイトになる（64 は 4 の倍数で、使う文字も Base64 の中）
ephemeral "random_password" "jwt" {
  length  = 64
  special = false
}

resource "aws_ssm_parameter" "jwt_secret" {
  name = "${local.parameter_prefix}/SNS_JWT_SECRET"
  type = "SecureString"

  value_wo         = ephemeral.random_password.jwt.result
  value_wo_version = 1
}
