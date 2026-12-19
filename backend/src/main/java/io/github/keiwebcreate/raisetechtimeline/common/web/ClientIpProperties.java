package io.github.keiwebcreate.raisetechtimeline.common.web;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 接続元 IP の取り方の設定（application.yml の app.client-ip）。
 *
 * @param useCloudfrontViewerAddress ヘッダー CloudFront-Viewer-Address から接続元を取るか。
 *        本番（CloudFront → ALB → Fargate）だけ true にする。開発・テストは false（getRemoteAddr() を使う）
 */
@ConfigurationProperties("app.client-ip")
public record ClientIpProperties(boolean useCloudfrontViewerAddress) {
}
