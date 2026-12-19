package io.github.keiwebcreate.raisetechtimeline.perf;

import static io.gatling.javaapi.core.CoreDsl.atOnceUsers;
import static io.gatling.javaapi.core.CoreDsl.during;
import static io.gatling.javaapi.core.CoreDsl.exec;
import static io.gatling.javaapi.core.CoreDsl.scenario;
import static io.gatling.javaapi.core.CoreDsl.slo;

import java.time.Duration;

import io.gatling.javaapi.core.ScenarioBuilder;
import io.gatling.javaapi.core.Simulation;

/**
 * ① 基準：1人だけでタイムラインを読み、ほかの人がいないときの速さを測る（要件 N-12 の目安。docs/performance-testing.md）。
 *
 * <ol>
 *   <li>perfuser001（10人をフォロー）：1分間、「すべて」→ 続き → 「フォロー中」をくり返す</li>
 *   <li>そのあと perfuser100（投稿5件の1人だけをフォロー＝「フォロー中」タブの最悪の形）：30秒間、「フォロー中」をくり返す</li>
 * </ol>
 * 2人は同時ではなく順に流す（どちらも「1人だけのとき」の速さにするため）。
 * 流し方：.\gradlew.bat perfTest（② 負荷と続けて）または .\gradlew.bat perfTestBaseline（これだけ）
 */
public class TimelineBaselineSimulation extends Simulation {

	private static final String FOLLOWING_FEW = "タイムライン（フォロー中・フォローの少ない人）";

	private final ScenarioBuilder usual = scenario("① 基準：ふつうの利用者")
			.exec(session -> session.set("email", "perfuser001@example.com"))
			.exec(PerfSupport.login())
			.exec(during(Duration.ofMinutes(1)).on(
					exec(PerfSupport.timelineAll())
							.pause(Duration.ofMillis(500))
							.exec(PerfSupport.timelineAllNext())
							.pause(Duration.ofMillis(500))
							.exec(PerfSupport.timelineFollowing("タイムライン（フォロー中）"))
							.pause(Duration.ofMillis(500))));

	private final ScenarioBuilder fewFollows = scenario("① 基準：フォローの少ない利用者")
			.exec(session -> session.set("email", "perfuser100@example.com"))
			.exec(PerfSupport.login())
			.exec(during(Duration.ofSeconds(30)).on(
					exec(PerfSupport.timelineFollowing(FOLLOWING_FEW))
							.pause(Duration.ofMillis(500))));

	{
		setUp(usual.injectOpen(atOnceUsers(1))
				.andThen(fewFollows.injectOpen(atOnceUsers(1))))
				.protocols(PerfSupport.httpProtocol())
				// 合格の目安（N-12）：タイムラインの p95（95% のリクエストがこれより速い）が1秒未満。失敗なし。
				// 満たさないと Gatling（と Gradle）が失敗で終わる。
				// SLO（サービスの目標値）は Gatling 3.17 からの書き方（前の assertions は推奨されなくなった）
				.slos(
						slo.request("タイムライン（すべて）").responseTime().percentile(95).lt(1000),
						slo.request("タイムライン（フォロー中）").responseTime().percentile(95).lt(1000),
						slo.request(FOLLOWING_FEW).responseTime().percentile(95).lt(1000),
						slo.requests().errorCount().is(0));
	}

}
