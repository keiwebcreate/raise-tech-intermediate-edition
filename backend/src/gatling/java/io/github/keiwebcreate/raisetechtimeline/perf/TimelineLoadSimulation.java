package io.github.keiwebcreate.raisetechtimeline.perf;

import static io.gatling.javaapi.core.CoreDsl.during;
import static io.gatling.javaapi.core.CoreDsl.rampUsers;
import static io.gatling.javaapi.core.CoreDsl.scenario;
import static io.gatling.javaapi.core.CoreDsl.slo;

import java.time.Duration;

import io.gatling.javaapi.core.ScenarioBuilder;
import io.gatling.javaapi.core.Simulation;

/**
 * ② 負荷：10人が同時に使う（要件 N-11「同時に使う人は10人ほど」・N-12。docs/performance-testing.md）。
 *
 * <ul>
 *   <li>10人を30秒かけて少しずつ入れる（慣らし。Java は起動直後が遅いため、いきなり全員にしない）</li>
 *   <li>1人は最初に1回だけログインし、5分間 {@link PerfSupport#oneRound()} をくり返す。
 *       人を入れ替えない（入れ替えると毎回ログインし、パスワードの照合の重さを測ってしまう）</li>
 *   <li>全体で6分ほど。アクセストークンの期限（15分）より短い</li>
 * </ul>
 * 合格の目安（SLO）に届かないと、Gatling（と Gradle）が失敗で終わる。
 * 流し方：.\gradlew.bat perfTest（① 基準と続けて）または .\gradlew.bat perfTestLoad（これだけ）
 */
public class TimelineLoadSimulation extends Simulation {

	/** 同時に使う人の数（N-11） */
	private static final int USERS = 10;

	private final ScenarioBuilder users = scenario("② 負荷：10人")
			.feed(PerfSupport.users())
			.exec(PerfSupport.login())
			.exec(during(Duration.ofMinutes(5)).on(PerfSupport.oneRound()));

	{
		setUp(users.injectOpen(rampUsers(USERS).during(Duration.ofSeconds(30))))
				.protocols(PerfSupport.httpProtocol())
				// 合格の目安。SLO（サービスの目標値）は Gatling 3.17 からの書き方（前の assertions は推奨されなくなった）
				.slos(
						// N-12：タイムラインの最初の20件が、おおむね1秒以内（95% のリクエストが1秒未満）
						slo.request("タイムライン（すべて）").responseTime().percentile(95).lt(1000),
						slo.request("タイムライン（フォロー中）").responseTime().percentile(95).lt(1000),
						// ほかの API も同じ目安。ログインはパスワードの照合で重いが、1人1回なので全体の p95 にはほぼ響かない
						slo.requests().responseTime().percentile(95).lt(1000),
						// 失敗（期待した番号が返らない・つながらない）は 1% 未満（単位は %）
						slo.requests().errorRatio().lt(1));
	}

}
