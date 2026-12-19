# IAM ロール（docs/infrastructure.md 6.2）。ECS の 2 つのロールを分ける：
#   タスク実行ロール：ECS 自身が使う（イメージを ECR から取る・ログを送る・Parameter Store の値を環境変数に入れる）
#   タスクロール：アプリ（Spring Boot）が使う（メディア用 S3 の操作だけ）

data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }

    # このアカウントの ECS からだけ引き受けられる（ほかのアカウントに使われないように）
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

# --- タスク実行ロール -----------------------------------------------------

resource "aws_iam_role" "task_execution" {
  name               = "${var.project_name}-task-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

# ECR から取る・CloudWatch Logs へ送る、の標準の権限
resource "aws_iam_role_policy_attachment" "task_execution_managed" {
  role       = aws_iam_role.task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

# 2 つのパラメータだけ読める
data "aws_iam_policy_document" "task_execution_ssm" {
  statement {
    actions = ["ssm:GetParameters"]
    resources = [
      aws_ssm_parameter.db_password.arn,
      aws_ssm_parameter.jwt_secret.arn,
    ]
  }
}

resource "aws_iam_role_policy" "task_execution_ssm" {
  name   = "read-parameters"
  role   = aws_iam_role.task_execution.id
  policy = data.aws_iam_policy_document.task_execution_ssm.json
}

# --- タスクロール ---------------------------------------------------------

resource "aws_iam_role" "task" {
  name               = "${var.project_name}-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

# メディア用バケットだけ。MediaStorage が使う操作：
#   putObject（画像を置く）・copyObject（tmp/ → posts/ にコピー。元の GetObject と先の PutObject が要る）・
#   deleteObject・headObject（GetObject の権限。ないファイルを 404 と見分けるには ListBucket も要る）・
#   getObject（WebP 変換のために取り出す）・期限付き URL の署名（GET・PUT。このロールの権限で署名する）
data "aws_iam_policy_document" "task_media" {
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.media.arn}/*"]
  }

  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.media.arn]
  }
}

resource "aws_iam_role_policy" "task_media" {
  name   = "media-bucket"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task_media.json
}
