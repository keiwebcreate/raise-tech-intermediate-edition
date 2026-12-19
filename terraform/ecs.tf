# ECS Fargate（docs/infrastructure.md 4章）。Spring Boot のコンテナを 1 つ動かす。
#
# 2 段階で作る：
#   段階1：image_digest が空のうちは、クラスターとログの置き場だけを作る（タスク定義とサービスは作らない）。
#          ECR にイメージを置く前にサービスを作ると、起動に失敗し続けるため
#   段階2：deploy/deploy-backend.ps1 がイメージを ECR に置き、image.auto.tfvars に image_digest を書く。
#          そのあと plan → apply で、タスク定義とサービスができる

locals {
  deploy_service = var.image_digest != ""
}

resource "aws_ecs_cluster" "main" {
  name = "${var.project_name}-cluster"

  # Container Insights は有料のメトリクスが増えるので使わない
  setting {
    name  = "containerInsights"
    value = "disabled"
  }
}

# ログ（標準出力の JSON）。14 日で消える
resource "aws_cloudwatch_log_group" "app" {
  name              = "/${var.project_name}/app"
  retention_in_days = 14
}

resource "aws_ecs_task_definition" "api" {
  count = local.deploy_service ? 1 : 0

  family                   = "${var.project_name}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = tostring(var.task_cpu)
  memory                   = tostring(var.task_memory)
  execution_role_arn       = aws_iam_role.task_execution.arn
  task_role_arn            = aws_iam_role.task.arn

  # パソコン（Docker）と同じ x86_64。イメージも linux/amd64 で作る
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([
    {
      name      = "api"
      image     = "${aws_ecr_repository.api.repository_url}@${var.image_digest}"
      essential = true

      portMappings = [{ containerPort = 8081, protocol = "tcp" }]

      # 秘密ではない設定
      environment = [
        # RDS の PostgreSQL 18 は SSL が必須の設定なので、sslmode=require で暗号化してつなぐ
        { name = "DB_URL", value = "jdbc:postgresql://${aws_db_instance.main.address}:${aws_db_instance.main.port}/${local.db_name}?sslmode=require" },
        { name = "DB_USERNAME", value = local.db_username },
        { name = "S3_BUCKET", value = aws_s3_bucket.media.bucket },
        # CloudFront-Viewer-Address から接続元を取る（CloudFront の後ろだけ true。docs/infrastructure.md 5章）
        { name = "USE_CLOUDFRONT_VIEWER_ADDRESS", value = "true" },
      ]

      # 秘密の値は、タスクを起動するとき ECS が Parameter Store から読んで環境変数に入れる
      secrets = [
        { name = "SNS_DB_PASSWORD", valueFrom = aws_ssm_parameter.db_password.arn },
        { name = "SNS_JWT_SECRET", valueFrom = aws_ssm_parameter.jwt_secret.arn },
      ]

      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.app.name
          "awslogs-region"        = var.region
          "awslogs-stream-prefix" = "api"
        }
      }

      # 止めるとき、処理中のリクエストを待つ秒数
      stopTimeout = 30
    }
  ])
}

resource "aws_ecs_service" "api" {
  count = local.deploy_service ? 1 : 0

  name            = "${var.project_name}-api"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.api[0].arn
  desired_count   = 1
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = true # NAT Gateway を使わないので、外への通信はパブリック IP で行う
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 8081
  }

  # 起動して DB につながるまで（Flyway も動く）ヘルスチェックの失敗を数えない
  health_check_grace_period_seconds = 120

  # 新しいタスクが起動に失敗し続けたら、前の版へ自動で戻す
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  # 入れ替えの間は、新旧のタスクが同時に動く（止まらないようにするため）
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200

  wait_for_steady_state = true

  # リスナーのルールができてから（ターゲットグループが ALB につながってから）サービスを作る
  depends_on = [aws_lb_listener_rule.from_cloudfront]
}
