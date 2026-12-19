# 本番（ECS Fargate）で動かす Spring Boot のコンテナ（docs/infrastructure.md 4章）。
#
# 使い方（deploy/deploy-backend.ps1 が行う）：
#   1. パソコンで jar を作る：.\gradlew.bat bootJar   → build/libs/app.jar
#   2. docker build --platform linux/amd64 -t <名前> backend
#
# - 実行するだけのイメージ。jar は先にパソコンで作る（CI で通ったテストを、イメージの中でもう一度流さない）
# - 土台は Ubuntu（glibc）。Alpine（musl）は、WebP の部品（libwebp。webp-imageio の中の .so）が動かないので使わない
# - CPU は x86_64（Fargate も x86_64。ユーザーの決定）。WebP の部品は ARM 用も入っているが、ここでは確かめない
# - root 以外のユーザー（UID 10001）で実行する
FROM eclipse-temurin:25-jre-noble

RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app

WORKDIR /app
COPY build/libs/app.jar /app/app.jar

USER 10001:10001
EXPOSE 8081

# --enable-native-access：WebP の部品（C 言語）を読み込む許可。jar の目録（MANIFEST）にも書いてあるが、ここでもはっきり渡す
# -XX:MaxRAMPercentage：Java が使うメモリを、タスクのメモリ（2GB）の 75% までにする（残りは画像の処理・OS 用）
# -XX:+ExitOnOutOfMemoryError：メモリが尽きたら、止まったまま居座らず終了する（ECS が新しいタスクを起動する）
ENTRYPOINT ["java", "--enable-native-access=ALL-UNNAMED", "-XX:MaxRAMPercentage=75.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/app.jar"]
