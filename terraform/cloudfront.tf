# CloudFront（docs/infrastructure.md 4章・5章）。HTTPS の入口。
#   /api と /api/* → ALB（キャッシュしない。Cookie・CSRF のヘッダー・接続元を渡す）
#   /assets/*      → 画面用 S3（ハッシュ付きのファイル。長くキャッシュする）
#   それ以外       → 画面用 S3（React Router の URL は index.html に書き換える）

# AWS が用意している設定
data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

# Cookie・URL の後ろの値・利用者のヘッダーをすべて ALB に渡す。
# CloudFront が付ける CloudFront-Viewer-Address（本当の接続元）も含む（2026-12-20 に aws cloudfront get-origin-request-policy で確かめた）
data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewerAndCloudFrontHeaders-2022-06"
}

locals {
  web_origin_id = "web"
  alb_origin_id = "alb"
}

resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "${var.project_name}-web"
  description                       = "OAC for the web bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# 画面の URL（/users/taro など）を開いたり再読み込みしたりしても画面が出るように、index.html に書き換える。
# 最後の部分に「.」がなければ画面の URL とみなす（ユーザー名は英数字と _ だけ・画面の URL に「.」はない・
# public/ のファイルは favicon.svg だけ）。API の 403・404 は書き換えない（この関数は S3 向けにだけ付ける）
resource "aws_cloudfront_function" "spa_rewrite" {
  name    = "${var.project_name}-spa-rewrite"
  runtime = "cloudfront-js-2.0"
  comment = "Rewrite SPA routes to /index.html"
  publish = true

  code = <<-EOT
    function handler(event) {
      var request = event.request;
      var last = request.uri.substring(request.uri.lastIndexOf('/') + 1);
      if (last.indexOf('.') === -1) {
        request.uri = '/index.html';
      }
      return request;
    }
  EOT
}

# 画面用のレスポンスヘッダー。CSP の frame-ancestors（ほかのサイトへの埋め込みの禁止）は <meta> では効かないので、ここで付ける。
# ほかの CSP は index.html の <meta>（frontend/vite.config.ts）
resource "aws_cloudfront_response_headers_policy" "web" {
  name = "${var.project_name}-web"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      override                   = true
    }

    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "DENY"
      override     = true
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }

    content_security_policy {
      content_security_policy = "frame-ancestors 'none'"
      override                = true
    }
  }
}

# API 用は HSTS だけ。ほかのヘッダー（CSP など）は Spring Security が付ける。
# ALB の後ろの Spring は HTTP で受けるので HSTS を付けないため、ここで付ける
resource "aws_cloudfront_response_headers_policy" "api" {
  name = "${var.project_name}-api"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = true
      override                   = true
    }
  }
}

resource "aws_cloudfront_distribution" "main" {
  enabled             = true
  comment             = var.project_name
  default_root_object = "index.html"
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  # 日本とオーストラリアを含む範囲
  price_class = "PriceClass_200"

  # 画面用 S3（OAC で、この配信だけが読める）
  origin {
    origin_id                = local.web_origin_id
    domain_name              = aws_s3_bucket.web.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  # ALB。秘密のヘッダーを付けて、CloudFront を通った通信だけが ALB のルールに当たるようにする
  origin {
    origin_id   = local.alb_origin_id
    domain_name = aws_lb.main.dns_name

    custom_header {
      name  = "X-Origin-Verify"
      value = random_password.origin_secret.result
    }

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # 1. /api と /api/*：ログインした人ごとに中身が違うので保存しない
  dynamic "ordered_cache_behavior" {
    for_each = ["/api", "/api/*"]

    content {
      path_pattern               = ordered_cache_behavior.value
      target_origin_id           = local.alb_origin_id
      viewer_protocol_policy     = "redirect-to-https"
      allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
      origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer.id
      response_headers_policy_id = aws_cloudfront_response_headers_policy.api.id
    }
  }

  # 2. /assets/*：ファイル名が中身ごとに変わるので長く保存する。書き換えはしない（ないファイルは 403・404 のまま）
  ordered_cache_behavior {
    path_pattern               = "/assets/*"
    target_origin_id           = local.web_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.web.id
  }

  # 3. それ以外：画面の URL は index.html に書き換える
  default_cache_behavior {
    target_origin_id           = local.web_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.web.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa_rewrite.arn
    }
  }

  # 配信全体で 403・404 を index.html にすることは「しない」（API のエラーを HTML／200 にしてしまうため）

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # 独自ドメインは使わず、*.cloudfront.net の証明書を使う
  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = { Name = "${var.project_name}-cdn" }
}
