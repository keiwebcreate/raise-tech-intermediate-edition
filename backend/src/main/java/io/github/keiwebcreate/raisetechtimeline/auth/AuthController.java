package io.github.keiwebcreate.raisetechtimeline.auth;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.github.keiwebcreate.raisetechtimeline.auth.AuthService.AuthResult;
import io.github.keiwebcreate.raisetechtimeline.auth.dto.LoginRequest;
import io.github.keiwebcreate.raisetechtimeline.auth.dto.SignupRequest;
import io.github.keiwebcreate.raisetechtimeline.auth.dto.UserResponse;
import io.github.keiwebcreate.raisetechtimeline.common.error.RefreshTokenInvalidException;
import io.github.keiwebcreate.raisetechtimeline.common.web.ClientIpResolver;
import io.github.keiwebcreate.raisetechtimeline.media.MediaService;
import io.github.keiwebcreate.raisetechtimeline.user.User;
import io.github.keiwebcreate.raisetechtimeline.user.UserMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/**
 * 認証の API（docs/features/authentication.md 8）。
 *
 * | POST /api/auth/signup  | 新規登録。2つの Cookie を返す |
 * | POST /api/auth/login   | ログイン。2つの Cookie を返す |
 * | POST /api/auth/refresh | リフレッシュトークンで、2つの Cookie を新しくする |
 * | POST /api/auth/logout  | リフレッシュトークンを取り消し、2つの Cookie を消す |
 * | GET  /api/auth/me      | ログインしている本人 |
 */
@Tag(name = "認証", description = "新規登録・ログイン・ログアウト（docs/features/authentication.md 8章）")
@RestController
@RequestMapping("/api/auth")
public class AuthController {

	private final AuthService authService;
	private final RefreshTokenService refreshTokenService;
	private final AuthCookies authCookies;
	private final UserMapper userMapper;
	private final MediaService mediaService;
	private final ClientIpResolver clientIpResolver;

	public AuthController(AuthService authService, RefreshTokenService refreshTokenService, AuthCookies authCookies,
			UserMapper userMapper, MediaService mediaService, ClientIpResolver clientIpResolver) {
		this.authService = authService;
		this.refreshTokenService = refreshTokenService;
		this.authCookies = authCookies;
		this.userMapper = userMapper;
		this.mediaService = mediaService;
		this.clientIpResolver = clientIpResolver;
	}

	@Operation(summary = "新規登録")
	@SecurityRequirements
	@ApiResponse(responseCode = "201", description = "登録してログインした。Cookie ACCESS_TOKEN・REFRESH_TOKEN が付く")
	@ApiResponse(responseCode = "400",
			description = "入力の誤り（VALIDATION_ERROR。errors[].field は email・password・username・displayName）")
	@ApiResponse(responseCode = "409", description = "メールアドレス・ユーザー名が使われている（EMAIL_DUPLICATED・USERNAME_DUPLICATED）")
	@PostMapping("/signup")
	ResponseEntity<UserResponse> signup(@Valid @RequestBody SignupRequest request) {
		return withTokens(HttpStatus.CREATED, authService.signup(request));
	}

	@Operation(summary = "ログイン")
	@SecurityRequirements
	@ApiResponse(responseCode = "200", description = "ログインした。Cookie ACCESS_TOKEN・REFRESH_TOKEN が付く")
	@ApiResponse(responseCode = "400", description = "入力の誤り（VALIDATION_ERROR。errors[].field は email・password）")
	@ApiResponse(responseCode = "401", description = "メールアドレスかパスワードが違う（LOGIN_FAILED）")
	@ApiResponse(responseCode = "429", description = "失敗が多すぎる。15分に10回まで（RATE_LIMITED。Retry-After ヘッダーに待つ秒数）")
	@PostMapping("/login")
	ResponseEntity<UserResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest servletRequest) {
		return withTokens(HttpStatus.OK, authService.login(request, clientIpResolver.resolve(servletRequest)));
	}

	@Operation(summary = "ログインの延長", description = "Cookie REFRESH_TOKEN（7日）で、期限の切れた ACCESS_TOKEN（15分）を取り直す")
	@SecurityRequirements
	@ApiResponse(responseCode = "200", description = "Cookie ACCESS_TOKEN・REFRESH_TOKEN を新しくした")
	@ApiResponse(responseCode = "401", description = "リフレッシュトークンが使えない（REFRESH_INVALID。2つの Cookie を消す）")
	@PostMapping("/refresh")
	ResponseEntity<UserResponse> refresh(
			@CookieValue(name = AuthCookies.REFRESH_TOKEN, required = false) @Nullable String refreshToken) {
		if (refreshToken == null) {
			throw new RefreshTokenInvalidException("リフレッシュトークンがありません");
		}
		return withTokens(HttpStatus.OK, authService.refresh(refreshToken));
	}

	@Operation(summary = "ログアウト", description = "ログインの期限が切れていても呼べる")
	@SecurityRequirements
	@ApiResponse(responseCode = "204", description = "ログアウトした（リフレッシュトークンを取り消し、2つの Cookie を消す）")
	@PostMapping("/logout")
	ResponseEntity<Void> logout(
			@CookieValue(name = AuthCookies.REFRESH_TOKEN, required = false) @Nullable String refreshToken) {
		refreshTokenService.revoke(refreshToken);
		return ResponseEntity.noContent().headers(setCookies(authCookies.clear())).build();
	}

	@Operation(summary = "ログインしている本人")
	@ApiResponse(responseCode = "200", description = "本人")
	@GetMapping("/me")
	ResponseEntity<UserResponse> me(@AuthenticationPrincipal LoginUser loginUser) {
		// JWT は正しいが、ユーザーがもういない（退会など）ときは、ログインしていない扱い
		return userMapper.findById(loginUser.id())
				.map(user -> ResponseEntity.ok(toResponse(user)))
				.orElseThrow(() -> new RefreshTokenInvalidException("ユーザーがいません"));
	}

	private ResponseEntity<UserResponse> withTokens(HttpStatus status, AuthResult result) {
		return ResponseEntity.status(status)
				.headers(setCookies(authCookies.issue(result.accessToken(), result.refreshToken())))
				.body(toResponse(result.user()));
	}

	private UserResponse toResponse(User user) {
		return UserResponse.from(user, mediaService.iconUrl(user.iconImageKey()));
	}

	private static HttpHeaders setCookies(List<ResponseCookie> cookies) {
		HttpHeaders headers = new HttpHeaders();
		cookies.forEach(cookie -> headers.add(HttpHeaders.SET_COOKIE, cookie.toString()));
		return headers;
	}

}
