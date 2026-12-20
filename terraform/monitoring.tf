# 監視（docs/operations.md 2.1）。大事な数か所だけ、CloudWatch アラーム → SNS → メール

resource "aws_sns_topic" "alerts" {
  name = "${var.project_name}-alerts"
}

# 作ったあとに届く確認のメールのリンクを押すと、知らせが届くようになる
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# A1：サーバーのエラー（5xx）が 5 分で 5 回以上（ALB が返したもの＋タスクが返したもの）
resource "aws_cloudwatch_metric_alarm" "alb_5xx" {
  alarm_name          = "${var.project_name}-A1-alb-5xx"
  alarm_description   = "5xx errors: 5 or more in 5 minutes (docs/operations.md A1)"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 5
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]

  metric_query {
    id          = "total"
    expression  = "FILL(target, 0) + FILL(elb, 0)"
    label       = "5xx total"
    return_data = true
  }

  metric_query {
    id = "target"

    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "HTTPCode_Target_5XX_Count"
      period      = 300
      stat        = "Sum"
      dimensions  = { LoadBalancer = aws_lb.main.arn_suffix }
    }
  }

  metric_query {
    id = "elb"

    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "HTTPCode_ELB_5XX_Count"
      period      = 300
      stat        = "Sum"
      dimensions  = { LoadBalancer = aws_lb.main.arn_suffix }
    }
  }
}

# A2：正常なタスクが 0 の状態が 5 分続く。タスクがないとき（段階1）に鳴り続けないよう、サービスと同じ条件で作る
# タスクが 0 になると、ALB は HealthyHostCount のデータ自体を出さなくなる。treat_missing_data = "breaching" だけでは
# 鳴らなかった（2026-12-20 に AWS で確かめた）ので、FILL で「データなし」を 0 として数える
resource "aws_cloudwatch_metric_alarm" "no_healthy_task" {
  count = local.deploy_service ? 1 : 0

  alarm_name          = "${var.project_name}-A2-no-healthy-task"
  alarm_description   = "No healthy task for 5 minutes (docs/operations.md A2)"
  comparison_operator = "LessThanThreshold"
  threshold           = 1
  evaluation_periods  = 5
  treat_missing_data  = "breaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]

  metric_query {
    id          = "healthy"
    expression  = "FILL(raw, 0)"
    label       = "healthy hosts"
    return_data = true
  }

  metric_query {
    id = "raw"

    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "HealthyHostCount"
      period      = 60
      stat        = "Minimum"
      dimensions = {
        LoadBalancer = aws_lb.main.arn_suffix
        TargetGroup  = aws_lb_target_group.api.arn_suffix
      }
    }
  }
}

# A3：アプリのログに ERROR が 5 分で 1 回以上。ECS 形式の JSON のログは {"log":{"level":"ERROR"}} の入れ子
resource "aws_cloudwatch_log_metric_filter" "app_error" {
  name           = "${var.project_name}-app-error"
  log_group_name = aws_cloudwatch_log_group.app.name
  pattern        = "{ $.log.level = \"ERROR\" }"

  metric_transformation {
    name          = "AppErrorCount"
    namespace     = var.project_name
    value         = "1"
    default_value = "0"
  }
}

resource "aws_cloudwatch_metric_alarm" "app_error" {
  alarm_name          = "${var.project_name}-A3-app-error"
  alarm_description   = "ERROR log lines: 1 or more in 5 minutes (docs/operations.md A3)"
  namespace           = var.project_name
  metric_name         = aws_cloudwatch_log_metric_filter.app_error.metric_transformation[0].name
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

# A4：RDS の空き容量が 2GB 未満
resource "aws_cloudwatch_metric_alarm" "rds_free_storage" {
  alarm_name          = "${var.project_name}-A4-rds-free-storage"
  alarm_description   = "RDS free storage under 2 GiB (docs/operations.md A4)"
  namespace           = "AWS/RDS"
  metric_name         = "FreeStorageSpace"
  statistic           = "Minimum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 2147483648
  comparison_operator = "LessThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.main.identifier
  }
}

# A5：月の予算。アカウントにゼロ支出予算がすでにあり、Budgets が組織の決まりで断られるかも分からないので、
# 既定では作らない（create_budget = true のときだけ）。ふだんは、今ある予算と AWS Projects の月 20 USD の上限で見張る
resource "aws_budgets_budget" "monthly" {
  count = var.create_budget ? 1 : 0

  name         = "${var.project_name}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.budget_limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }
}
