-- E2E テストのデータを入れる。テストの最初（global-setup.ts）と npm run seed で流す（docs/e2e-testing.md）
-- 先にサーバーを e2e の設定で1回起動して、Flyway でテーブルを作っておくこと（Playwright は先にサーバーを起動する）。
-- 何度流しても同じ形に戻る（最初に前のデータを消してから入れる）。乱数は使わない
--
-- 入れるもの
--   利用者  e2euser_alice（アリス）・e2euser_bob（ボブ）・e2euser_charlie（チャーリー）：テストで操作する3人（講義と同じ）
--           e2euser_filler：タイムラインを埋める人（投稿1万件。要件 N-12・続きの読み込み N-13 を試すため）
--   投稿    アリス2件・ボブ3件・チャーリー1件（ここ数時間）、filler 1万件（30日前〜1日前）
--   フォロー アリス → ボブ（アリスの「フォロー中」タブには、アリスとボブの投稿だけが出る）
--   コメント ボブの投稿1件目に、チャーリーのコメント1件
--   いいね  ボブの投稿1件目に、チャーリーのいいね1件

-- 安全装置：E2E テストの DB でなければ、何もせずに止める（開発用の sns_app のデータを消さないため）
DO $$
BEGIN
    IF current_database() <> 'sns_app_e2e' THEN
        RAISE EXCEPTION 'E2E テストの DB（sns_app_e2e）ではないので止めました：%', current_database();
    END IF;
END $$;

-- 前のデータを消す（cleanup-e2e-data.sql と同じ消し方）
DELETE FROM users WHERE username LIKE 'e2euser\_%';

-- パスワードを BCrypt にする道具（pgcrypto）。E2E の DB だけで使う（Flyway には入れない）
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 利用者。パスワードはみな同じ（e2e/fixtures/users.ts の PASSWORD と同じ。E2E 専用の値）。
-- アプリは BCryptPasswordEncoder（強さ 10）。pgcrypto の bf（強さ 10）で作ったハッシュをそのまま照合できる
WITH hashed AS (
    SELECT crypt('E2eTestPass1', gen_salt('bf', 10)) AS password_hash
)
INSERT INTO users (email, password_hash, username, display_name, bio)
SELECT u.username || '@example.com', hashed.password_hash, u.username, u.display_name, u.bio
FROM hashed, (VALUES
    ('e2euser_alice', 'E2E アリス', 'E2E テストの利用者です（アリス）。'),
    ('e2euser_bob', 'E2E ボブ', 'E2E テストの利用者です（ボブ）。'),
    ('e2euser_charlie', 'E2E チャーリー', NULL),
    ('e2euser_filler', 'E2E たくさん投稿する人', 'タイムラインを埋めるための利用者です。')
) AS u(username, display_name, bio);

-- 投稿：filler の1万件（番号の小さいものほど古い。30日前〜1日前）
INSERT INTO posts (user_id, content, created_at, updated_at)
SELECT u.id, format('タイムラインを埋める投稿 %s 件目です。', i),
    now() - interval '30 days' + (interval '29 days') * i / 10000,
    now() - interval '30 days' + (interval '29 days') * i / 10000
FROM generate_series(1, 10000) AS i, users u
WHERE u.username = 'e2euser_filler';

-- 投稿：3人の分（ここ数時間。filler より新しい）
INSERT INTO posts (user_id, content, created_at, updated_at)
SELECT u.id, p.content, now() - p.ago, now() - p.ago
FROM (VALUES
    ('e2euser_alice', 'アリスの投稿 1 件目', interval '5 hours'),
    ('e2euser_alice', 'アリスの投稿 2 件目', interval '4 hours'),
    ('e2euser_bob', 'ボブの投稿 1 件目', interval '3 hours 30 minutes'),
    ('e2euser_bob', 'ボブの投稿 2 件目', interval '3 hours'),
    ('e2euser_bob', 'ボブの投稿 3 件目', interval '2 hours 30 minutes'),
    ('e2euser_charlie', 'チャーリーの投稿 1 件目', interval '2 hours')
) AS p(username, content, ago)
JOIN users u ON u.username = p.username;

-- フォロー：アリス → ボブ
INSERT INTO follows (follower_id, following_id)
SELECT a.id, b.id FROM users a, users b
WHERE a.username = 'e2euser_alice' AND b.username = 'e2euser_bob';

-- コメントといいね：ボブの投稿1件目に、チャーリーから
INSERT INTO comments (post_id, user_id, content, created_at)
SELECT p.id, c.id, 'チャーリーのコメント', now() - interval '1 hour'
FROM posts p JOIN users b ON b.id = p.user_id, users c
WHERE b.username = 'e2euser_bob' AND p.content = 'ボブの投稿 1 件目' AND c.username = 'e2euser_charlie';

INSERT INTO likes (post_id, user_id)
SELECT p.id, c.id
FROM posts p JOIN users b ON b.id = p.user_id, users c
WHERE b.username = 'e2euser_bob' AND p.content = 'ボブの投稿 1 件目' AND c.username = 'e2euser_charlie';

-- 入れたデータの統計を取り直す（PostgreSQL が SQL の進め方〈実行計画〉を正しく選べるように）
ANALYZE;

-- 入れた件数（確かめ用）
SELECT
    (SELECT count(*) FROM users WHERE username LIKE 'e2euser\_%') AS users,
    (SELECT count(*) FROM posts) AS posts,
    (SELECT count(*) FROM follows) AS follows,
    (SELECT count(*) FROM comments) AS comments,
    (SELECT count(*) FROM likes) AS likes;
