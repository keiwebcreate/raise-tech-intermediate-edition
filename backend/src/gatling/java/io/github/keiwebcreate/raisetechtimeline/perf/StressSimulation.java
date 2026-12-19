package io.github.keiwebcreate.raisetechtimeline.perf;

import static io.gatling.javaapi.core.CoreDsl.during;
import static io.gatling.javaapi.core.CoreDsl.nothingFor;
import static io.gatling.javaapi.core.CoreDsl.rampUsers;
import static io.gatling.javaapi.core.CoreDsl.scenario;

import java.time.Duration;

import io.gatling.javaapi.core.ScenarioBuilder;
import io.gatling.javaapi.core.Simulation;

/**
 * ③ ストレス：人数を 10 → 25 → 50 → 100人と段階で増やし、どこで遅くなる・失敗が出るかを見る（docs/performance-testing.md）。
 *
 * <ul>
 *   <li>2分ごとに人を足す（足すのは30秒かけて少しずつ）。足した人は、最後まで {@link PerfSupport#oneRound()} をくり返す</li>
 *   <li>全員が同じ時刻（始めてから8分30秒）に終わる。最初に入った人でも15分（アクセストークンの期限）より短い</li>
 *   <li>合格の目安（assertions）は付けない。要件（N-11）より多い人数なので、限界を知るための記録として使う。
 *       報告の「同時の人数」と「応答時間」のグラフを見比べる</li>
 * </ul>
 * 流し方：.\gradlew.bat perfTestStress
 */
public class StressSimulation extends Simulation {

	/** 始めてから終わるまでの時間 */
	private static final Duration TOTAL = Duration.ofSeconds(510);

	/** 人を足す間隔（足し終えてから、次に足すまで） */
	private static final Duration HOLD = Duration.ofSeconds(90);

	/** 人を足すのにかける時間 */
	private static final Duration RAMP = Duration.ofSeconds(30);

	/** シナリオを組み立てた時刻（全員が同じ時刻に終わるように、ここから数える） */
	private final long startMillis = System.currentTimeMillis();

	private final ScenarioBuilder users = scenario("③ ストレス：10 → 100人")
			.feed(PerfSupport.users())
			.exec(PerfSupport.login())
			.exec(during(session -> remaining()).on(PerfSupport.oneRound()));

	{
		setUp(users.injectOpen(
				rampUsers(10).during(RAMP), nothingFor(HOLD),        // 0〜2分：10人
				rampUsers(15).during(RAMP), nothingFor(HOLD),        // 2〜4分：25人
				rampUsers(25).during(RAMP), nothingFor(HOLD),        // 4〜6分：50人
				rampUsers(50).during(RAMP)))                         // 6分〜：100人
				.protocols(PerfSupport.httpProtocol());
	}

	/** 終わりの時刻までの残り */
	private Duration remaining() {
		long left = startMillis + TOTAL.toMillis() - System.currentTimeMillis();
		return Duration.ofMillis(Math.max(left, 0));
	}

}
