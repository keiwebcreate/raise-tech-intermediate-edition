-- 性能テストのデータを消す。.\gradlew.bat cleanPerfData で流す（docs/performance-testing.md）
-- 性能テストの利用者は、名前が perfuser で始まる人だけ（seed-perf-data.sql）。
-- その人の投稿・いいね・コメント・フォロー・リフレッシュトークンは、外部キーの ON DELETE CASCADE で一緒に消える
-- （負荷テストの途中で投稿したものも）

-- 安全装置：性能テストの DB でなければ、何もせずに止める（開発用の sns_app のデータを消さないため）
DO $$
BEGIN
    IF current_database() <> 'sns_app_perf' THEN
        RAISE EXCEPTION '性能テストの DB（sns_app_perf）ではないので止めました：%', current_database();
    END IF;
END $$;

DELETE FROM users WHERE username LIKE 'perfuser%';
