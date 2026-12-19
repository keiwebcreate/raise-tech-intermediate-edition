# 出力。deploy/*.ps1 が terraform output -raw で読む

output "cloudfront_url" {
  description = "アプリの住所（ブラウザで開く）"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "cloudfront_distribution_id" {
  description = "キャッシュを消す（create-invalidation）ときの配信の ID"
  value       = aws_cloudfront_distribution.main.id
}

output "web_bucket" {
  description = "画面用バケット（deploy-frontend.ps1 が送る先）"
  value       = aws_s3_bucket.web.id
}

output "media_bucket" {
  description = "画像・動画用バケット"
  value       = aws_s3_bucket.media.id
}

output "media_bucket_origin" {
  description = "画面のビルドの CSP を 1 つに絞る住所（MEDIA_BUCKET_ORIGIN）"
  value       = "https://${aws_s3_bucket.media.id}.s3.${var.region}.amazonaws.com"
}

output "ecr_repository_url" {
  description = "サーバーのイメージの置き場"
  value       = aws_ecr_repository.api.repository_url
}

output "ecr_repository_name" {
  description = "ECR のリポジトリ名"
  value       = aws_ecr_repository.api.name
}

output "ecs_cluster_name" {
  description = "ECS のクラスター名"
  value       = aws_ecs_cluster.main.name
}

output "ecs_service_name" {
  description = "ECS のサービス名（段階2まではない）"
  value       = one(aws_ecs_service.api[*].name)
}

output "log_group_name" {
  description = "アプリのログの置き場（CloudWatch Logs）"
  value       = aws_cloudwatch_log_group.app.name
}

output "alb_dns_name" {
  description = "ALB の住所（直接開いても 403 になることの確認用）"
  value       = aws_lb.main.dns_name
}
