package io.github.keiwebcreate.raisetechtimeline.common.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/**
 * 接続元 IP の取り方のテスト（docs/infrastructure.md 5章・docs/features/authentication.md）。
 *
 * 本番は CloudFront → ALB → Fargate なので、getRemoteAddr() は ALB の住所になる。
 * CloudFront が付ける CloudFront-Viewer-Address（「住所:ポート」）から本当の接続元を取る。
 */
class ClientIpResolverTest {

	private static final String HEADER = "CloudFront-Viewer-Address";
	private static final String REMOTE_ADDR = "10.0.1.25";

	private final ClientIpResolver enabled = new ClientIpResolver(new ClientIpProperties(true));
	private final ClientIpResolver disabled = new ClientIpResolver(new ClientIpProperties(false));

	private MockHttpServletRequest request(String headerValue) {
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setRemoteAddr(REMOTE_ADDR);
		if (headerValue != null) {
			request.addHeader(HEADER, headerValue);
		}
		return request;
	}

	@Test
	void 設定がオフなら_ヘッダーがあっても接続元の住所を返す() {
		assertThat(disabled.resolve(request("198.51.100.10:46532"))).isEqualTo(REMOTE_ADDR);
	}

	@Test
	void IPv4の住所とポートから_住所だけを取る() {
		assertThat(enabled.resolve(request("198.51.100.10:46532"))).isEqualTo("198.51.100.10");
	}

	@Test
	void IPv6の住所とポートから_住所だけを取る() {
		assertThat(enabled.resolve(request("2001:db8::1:46532"))).isEqualTo("2001:db8::1");
	}

	@Test
	void 角かっこ付きのIPv6でも_住所だけを取る() {
		assertThat(enabled.resolve(request("[2001:db8::1]:46532"))).isEqualTo("2001:db8::1");
	}

	@Test
	void 前後の空白は取り除く() {
		assertThat(enabled.resolve(request("  198.51.100.10:46532  "))).isEqualTo("198.51.100.10");
	}

	@Test
	void ヘッダーがなければ_接続元の住所を返す() {
		assertThat(enabled.resolve(request(null))).isEqualTo(REMOTE_ADDR);
	}

	@Test
	void でたらめな値なら_接続元の住所を返す() {
		assertThat(enabled.resolve(request("evil<script>:1"))).isEqualTo(REMOTE_ADDR);
		assertThat(enabled.resolve(request("not an address"))).isEqualTo(REMOTE_ADDR);
		assertThat(enabled.resolve(request(""))).isEqualTo(REMOTE_ADDR);
		assertThat(enabled.resolve(request(":"))).isEqualTo(REMOTE_ADDR);
		assertThat(enabled.resolve(request("198.51.100.10"))).isEqualTo(REMOTE_ADDR);
	}

}
