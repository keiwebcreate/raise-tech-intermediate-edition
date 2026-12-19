package io.github.keiwebcreate.raisetechtimeline.common.web;

import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import jakarta.servlet.http.HttpServletRequest;

/**
 * リクエストの「接続元 IP」を決める（ログイン失敗の回数制限・ログの clientIp に使う。docs/infrastructure.md 5章）。
 *
 * 本番は CloudFront → ALB → Fargate なので、getRemoteAddr() は ALB の住所になる。全員が同じ接続元に見えて、
 * 誰か1人が10回失敗すると全員がログインできなくなってしまう。そこで、CloudFront が付けるヘッダー
 * CloudFront-Viewer-Address（「住所:ポート」）から本当の接続元を取る。
 *
 * - このヘッダーを信じてよいのは、ALB が「CloudFront だけ」から受けるため（ALB は秘密のヘッダーがない通信を断る。
 *   infrastructure.md 6.1）。CloudFront は利用者が付けた同じ名前のヘッダーを上書きするはずだが、
 *   AWS に出したときに実際に確かめる（偽の値を付けて、本当の接続元が記録されること）
 * - 設定（app.client-ip.use-cloudfront-viewer-address）がオンのときだけ使う。開発・テストは getRemoteAddr()
 * - X-Forwarded-For の先頭は、利用者が嘘を書けるので使わない
 */
@Component
public class ClientIpResolver {

	static final String VIEWER_ADDRESS_HEADER = "CloudFront-Viewer-Address";

	/** 住所として許す文字（IPv4・IPv6 の 16進数・「.」「:」だけ）と長さ。ログや回数制限の鍵に変なものを入れないため */
	private static final Pattern ADDRESS = Pattern.compile("[0-9A-Fa-f.:]{2,45}");

	private final ClientIpProperties properties;

	public ClientIpResolver(ClientIpProperties properties) {
		this.properties = properties;
	}

	/** 接続元の住所を返す。ヘッダーが使えないとき（オフ・ない・形が違う）は getRemoteAddr() */
	public String resolve(HttpServletRequest request) {
		if (properties.useCloudfrontViewerAddress()) {
			String fromHeader = parse(request.getHeader(VIEWER_ADDRESS_HEADER));
			if (fromHeader != null) {
				return fromHeader;
			}
		}
		return request.getRemoteAddr();
	}

	/** 「住所:ポート」（IPv6 は「[住所]:ポート」のこともある）から、住所だけを取る。取れなければ null */
	private static String parse(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		// 最後の「:」より前が住所（IPv6 の住所の中の「:」は残る）
		int colon = trimmed.lastIndexOf(':');
		if (colon <= 0) {
			return null;
		}
		String address = trimmed.substring(0, colon);
		if (address.startsWith("[") && address.endsWith("]")) {
			address = address.substring(1, address.length() - 1);
		}
		return ADDRESS.matcher(address).matches() ? address : null;
	}

}
