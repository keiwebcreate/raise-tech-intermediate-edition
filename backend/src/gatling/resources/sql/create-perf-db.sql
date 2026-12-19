-- 性能テスト用の DB（sns_app_perf）を作る。.\gradlew.bat createPerfDb で流す（docs/performance-testing.md）
-- 開発用の sns_app とは別の DB にして、開発の確認用のデータ（太郎・花子など）を汚さない。
-- すでにあれば何もしない（CREATE DATABASE には IF NOT EXISTS がないので、psql の \gexec で「ないときだけ」流す）
SELECT 'CREATE DATABASE sns_app_perf'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sns_app_perf')\gexec
