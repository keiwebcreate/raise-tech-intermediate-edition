# RDS PostgreSQL 18（docs/infrastructure.md 4章）。インターネットからは見えず、Fargate のタスクからだけつながる

locals {
  db_name     = "sns_app"
  db_username = "sns_app_user"
}

resource "aws_db_subnet_group" "main" {
  name       = "${var.project_name}-db-subnets"
  subnet_ids = aws_subnet.private[*].id

  tags = { Name = "${var.project_name}-db-subnets" }
}

# DB のパスワード。ephemeral（その場限りの値）なので state に書かれない。
# ssm.tf の SNS_DB_PASSWORD にも、同じ実行の中で同じ値を渡す
ephemeral "random_password" "db" {
  length  = 32
  special = false # 英数字だけにして、JDBC の接続の設定で記号の扱いに困らないようにする
}

resource "aws_db_instance" "main" {
  identifier     = "${var.project_name}-db"
  engine         = "postgres"
  engine_version = "18" # 小さい版は AWS が選ぶ（auto_minor_version_upgrade）
  instance_class = var.db_instance_class

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = local.db_name
  username = local.db_username

  # write only（書き込むだけの項目）。AWS に送るだけで、state に書かれない。
  # パスワードを変えるときは、ssm.tf の value_wo_version と一緒に数字を増やす
  password_wo         = ephemeral.random_password.db.result
  password_wo_version = 1

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  availability_zone      = local.azs[0]
  multi_az               = false
  publicly_accessible    = false

  backup_retention_period = 7
  copy_tags_to_snapshot   = true

  # 確かめたあとに destroy で消す前提。最後の写しを残すかは、消す前にユーザーに相談する
  skip_final_snapshot = true
  deletion_protection = false

  auto_minor_version_upgrade = true
  apply_immediately          = true

  tags = { Name = "${var.project_name}-db" }
}
