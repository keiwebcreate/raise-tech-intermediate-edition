-- E2E テスト用の DB（sns_app_e2e）を作る。npm run db:create で流す（最初の1回だけ。docs/e2e-testing.md）
-- すでにあれば何もしない。テーブルは、Playwright が e2e の設定で起動したサーバーの Flyway が作る
SELECT 'CREATE DATABASE sns_app_e2e'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sns_app_e2e')\gexec
