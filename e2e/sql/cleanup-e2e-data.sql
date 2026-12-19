-- E2E テストのデータ（名前が e2euser_ で始まる利用者）を消す。npm run cleanup と、テストの最後（global-teardown.ts）で流す
-- 利用者を消すと、その人の投稿・いいね・コメント・フォロー・リフレッシュトークンも一緒に消える（外部キーの ON DELETE CASCADE）

-- 安全装置：E2E テストの DB でなければ、何もせずに止める（開発用の sns_app のデータを消さないため）
DO $$
BEGIN
    IF current_database() <> 'sns_app_e2e' THEN
        RAISE EXCEPTION 'E2E テストの DB（sns_app_e2e）ではないので止めました：%', current_database();
    END IF;
END $$;

-- _ は LIKE では「どの1文字でも」の意味なので、\ を付けて文字の _ として探す
DELETE FROM users WHERE username LIKE 'e2euser\_%';
