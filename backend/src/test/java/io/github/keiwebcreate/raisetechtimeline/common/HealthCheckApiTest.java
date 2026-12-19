package io.github.keiwebcreate.raisetechtimeline.common;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import io.github.keiwebcreate.raisetechtimeline.TestcontainersConfiguration;

/**
 * ヘルスチェック（ALB がタスクの生死を確かめる住所）のテスト（docs/infrastructure.md 4章）。
 * ログインなしで 200 を返し、中身（DB の名前など）は出さない。health 以外の Actuator は公開しない。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class HealthCheckApiTest {

	@Autowired
	private MockMvc mockMvc;

	@Test
	void readinessは_ログインなしで200と_UPだけを返す() throws Exception {
		mockMvc.perform(get("/actuator/health/readiness"))
				.andExpect(status().isOk())
				.andExpect(content().json("{\"status\":\"UP\"}", true));
	}

	@Test
	void livenessも_ログインなしで200を返す() throws Exception {
		mockMvc.perform(get("/actuator/health/liveness"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"));
	}

	@Test
	void readinessは_DBなどの中身を出さない() throws Exception {
		mockMvc.perform(get("/actuator/health/readiness"))
				.andExpect(jsonPath("$.components").doesNotExist())
				.andExpect(jsonPath("$.details").doesNotExist());
	}

	@Test
	void health以外のActuatorは_公開しない() throws Exception {
		mockMvc.perform(get("/actuator/env")).andExpect(status().is4xxClientError());
		mockMvc.perform(get("/actuator/beans")).andExpect(status().is4xxClientError());
		mockMvc.perform(get("/actuator/health/db")).andExpect(status().is4xxClientError());
	}

}
