package io.github.keiwebcreate.raisetechtimeline.perf;

import static io.gatling.javaapi.core.CoreDsl.StringBody;
import static io.gatling.javaapi.core.CoreDsl.exec;
import static io.gatling.javaapi.core.CoreDsl.jsonPath;
import static io.gatling.javaapi.http.HttpDsl.CookieKey;
import static io.gatling.javaapi.http.HttpDsl.getCookieValue;
import static io.gatling.javaapi.http.HttpDsl.http;
import static io.gatling.javaapi.http.HttpDsl.status;

import java.time.Duration;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import io.gatling.javaapi.core.ChainBuilder;
import io.gatling.javaapi.http.HttpProtocolBuilder;

/**
 * 性能テスト（Gatling）のシナリオで共通に使うもの（docs/performance-testing.md）。
 *
 * <ul>
 *   <li>接続先：Spring Boot（8081）へ直接。画面（Vite）は通さない（API の速さを測るため）</li>
 *   <li>ログイン：仮想の利用者ごとに最初に1回だけ。パスワードの照合（BCrypt）は重いので、繰り返さない</li>
 *   <li>CSRF：GET 以外は、Cookie XSRF-TOKEN の値をヘッダー X-XSRF-TOKEN に付ける（アプリの決まり）</li>
 * </ul>
 */
public final class PerfSupport {

	/** 接続先。手元のサーバーだけ（AWS では性能テストを流さない。費用がかかるため） */
	public static final String BASE_URL = "http://localhost:8081";

	/**
	 * 性能テストの利用者（perfuser001〜100）のパスワード。seed-perf-data.sql と同じ値。
	 * 性能テストの DB（sns_app_perf）だけに入る、試し用の値（本番・開発の利用者のものではない）
	 */
	public static final String PASSWORD = "perf-pass-2026";

	/** seed-perf-data.sql で作る利用者の数 */
	public static final int USER_COUNT = 100;

	/** CSRF のヘッダーの名前（Spring Security の CookieCsrfTokenRepository の決まり） */
	private static final String XSRF_HEADER = "X-XSRF-TOKEN";

	private PerfSupport() {
	}

	/**
	 * HTTP の共通の設定。JSON で送り受けする。
	 * 最初の「慣らしのアクセス」（Gatling は初期設定で gatling.io へ1回アクセスする）は切る
	 */
	public static HttpProtocolBuilder httpProtocol() {
		return http.baseUrl(BASE_URL)
				.acceptHeader("application/json")
				.contentTypeHeader("application/json")
				.disableWarmUp();
	}

	/**
	 * 利用者の割り当て（feeder）。perfuser001 から順に1人ずつ渡し、100人を超えたら 001 に戻る
	 * （ストレスで人数が利用者の数を超えても、止まらないように）。
	 */
	public static Iterator<Map<String, Object>> users() {
		AtomicInteger next = new AtomicInteger();
		return new Iterator<>() {
			@Override
			public boolean hasNext() {
				return true;
			}

			@Override
			public Map<String, Object> next() {
				int n = next.getAndIncrement() % USER_COUNT + 1;
				return Map.of("email", "perfuser%03d@example.com".formatted(n));
			}
		};
	}

	/**
	 * ログイン（1人1回）。セッションの email の人でログインする。
	 * <ol>
	 *   <li>GET /api/auth/me：ログイン前なので 401。そのとき Cookie XSRF-TOKEN を受け取る（401 を「成功」として数える）</li>
	 *   <li>POST /api/auth/login：ヘッダー X-XSRF-TOKEN を付けて送る。ログインの Cookie（ACCESS_TOKEN など）を受け取る</li>
	 * </ol>
	 * ログインのときに CSRF のトークンは入れ替わるので、そのあとの GET 以外では {@link #xsrf()} で読み直す。
	 */
	public static ChainBuilder login() {
		return exec(http("ログインの準備（CSRF の Cookie）").get("/api/auth/me").check(status().is(401)))
				.exec(xsrf())
				.exec(http("ログイン").post("/api/auth/login")
						.header(XSRF_HEADER, "#{xsrf}")
						.body(StringBody("{\"email\":\"#{email}\",\"password\":\"" + PASSWORD + "\"}"))
						.check(status().is(200)));
	}

	/** Cookie XSRF-TOKEN の今の値を、セッションの xsrf に入れる（GET 以外を送る直前に呼ぶ） */
	public static ChainBuilder xsrf() {
		return exec(getCookieValue(CookieKey("XSRF-TOKEN").saveAs("xsrf")));
	}

	/**
	 * タイムライン（「すべて」タブ）の最初の20件を読み、続き・詳細・新しい投稿の数に使う投稿の ID を覚える。
	 * <ul>
	 *   <li>newestId：いちばん新しい投稿（新しい投稿の数を数える目印）</li>
	 *   <li>postId：上から4件目（詳細・コメント・いいねを試す投稿）</li>
	 *   <li>beforeId：20件目（続きを読む目印。N-13）</li>
	 * </ul>
	 */
	public static ChainBuilder timelineAll() {
		return exec(http("タイムライン（すべて）").get("/api/posts?tab=all")
				.check(status().is(200),
						jsonPath("$.posts[0].id").saveAs("newestId"),
						jsonPath("$.posts[3].id").saveAs("postId"),
						jsonPath("$.posts[19].id").saveAs("beforeId")));
	}

	/** タイムライン（「すべて」タブ）の続き。timelineAll のあとに呼ぶ */
	public static ChainBuilder timelineAllNext() {
		return exec(http("タイムライン（続き）").get("/api/posts?tab=all&before=#{beforeId}")
				.check(status().is(200)));
	}

	/** タイムライン（「フォロー中」タブ）の最初の20件 */
	public static ChainBuilder timelineFollowing(String name) {
		return exec(http(name).get("/api/posts?tab=following").check(status().is(200)));
	}

	/**
	 * 利用者の一回りの動き（② 負荷・③ ストレスで繰り返す）。画面での使い方に合わせ、間に考える時間を入れる。
	 * タイムライン（2つのタブ）→ 続きを読む → 投稿の詳細・コメント → いいね・取り消し → 投稿 → ユーザー検索 → 新しい投稿の数
	 */
	public static ChainBuilder oneRound() {
		return exec(timelineAll())
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(3))
				.exec(timelineAllNext())
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(2))
				.exec(timelineFollowing("タイムライン（フォロー中）"))
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(3))
				.exec(http("投稿の詳細").get("/api/posts/#{postId}").check(status().is(200)))
				.exec(http("コメント").get("/api/posts/#{postId}/comments").check(status().is(200)))
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(2))
				.exec(xsrf())
				.exec(http("いいね").put("/api/posts/#{postId}/like")
						.header(XSRF_HEADER, "#{xsrf}").check(status().is(200)))
				.exec(xsrf())
				.exec(http("いいねの取り消し").delete("/api/posts/#{postId}/like")
						.header(XSRF_HEADER, "#{xsrf}").check(status().is(200)))
				.pause(Duration.ofSeconds(2), Duration.ofSeconds(5))
				.exec(xsrf())
				.exec(http("投稿する").post("/api/posts")
						.header(XSRF_HEADER, "#{xsrf}")
						.body(StringBody("{\"content\":\"性能テストの投稿（#{email}）\"}"))
						.check(status().is(201)))
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(3))
				.exec(http("ユーザー検索").get("/api/users").queryParam("q", "太郎").check(status().is(200)))
				.pause(Duration.ofSeconds(1), Duration.ofSeconds(2))
				.exec(http("新しい投稿の数").get("/api/posts/new-count?tab=all&after=#{newestId}")
						.check(status().is(200)));
	}

}
