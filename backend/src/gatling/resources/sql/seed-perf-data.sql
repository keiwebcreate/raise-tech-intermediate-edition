-- 性能テストのデータを入れる。.\gradlew.bat seedPerfData で流す（docs/performance-testing.md）
-- 先にサーバーを perf で1回起動して、Flyway でテーブルを作っておくこと。
-- 何度流しても同じ形に戻る（最初に前のデータを消してから入れる）。乱数は使わず、番号から決まる形にする
--
-- 入れるもの（要件 N-12「投稿が1万件あっても」に合わせる）
--   利用者    100人（perfuser001〜perfuser100。ストレスで100人まで増やすため）
--   投稿      1万件（30日分に日時をばらす。画像・動画なし）
--   フォロー  1人10人ずつ。perfuser100 だけは「フォローが1人・その人の投稿は5件」（「フォロー中」タブの最悪の形）
--   いいね    3万件（投稿1件に3人）
--   コメント  5千件（投稿2件に1件）＋返信 500件

-- 安全装置：性能テストの DB でなければ、何もせずに止める（開発用の sns_app のデータを消さないため）
DO $$
BEGIN
    IF current_database() <> 'sns_app_perf' THEN
        RAISE EXCEPTION '性能テストの DB（sns_app_perf）ではないので止めました：%', current_database();
    END IF;
END $$;

-- 前のデータを消す（cleanup-perf-data.sql と同じ消し方）
DELETE FROM users WHERE username LIKE 'perfuser%';

-- パスワードを BCrypt にする道具（pgcrypto）。性能テストの DB だけで使う（Flyway には入れない）
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 利用者 100人。パスワードはみな同じ（Gatling のシナリオの PerfUsers.PASSWORD と同じ。性能テスト専用の値）。
-- アプリは BCryptPasswordEncoder（強さ 10）。pgcrypto の bf（強さ 10）で作ったハッシュをそのまま照合できる。
-- BCrypt は重いので、ハッシュは1回だけ作って全員で使う
WITH hashed AS (
    SELECT crypt('perf-pass-2026', gen_salt('bf', 10)) AS password_hash
)
INSERT INTO users (email, password_hash, username, display_name, bio)
SELECT
    format('perfuser%s@example.com', lpad(n::text, 3, '0')),
    hashed.password_hash,
    format('perfuser%s', lpad(n::text, 3, '0')),
    -- 表示名は「山田 太郎 1」のような形（ユーザー検索の部分一致を試すため）
    (ARRAY['山田', '佐藤', '鈴木', '田中', '高橋'])[n % 5 + 1] || ' '
        || (ARRAY['太郎', '花子', '次郎', '三郎', '桜'])[(n / 5) % 5 + 1] || ' ' || n,
    '性能テストの利用者です。'
FROM generate_series(1, 100) AS n, hashed
ORDER BY n;

-- 利用者の番号（1〜100）と ID の対応。ID は消して入れ直すたびに変わるので、番号で指す
CREATE TEMP TABLE perf_users AS
SELECT id, substring(username FROM 9)::int AS n
FROM users
WHERE username LIKE 'perfuser%';

-- 投稿 1万件。番号の小さいものほど古い（30日前〜1分前）。同じ日時の投稿は作らない。
-- 投稿した人：1〜5 件目は perfuser099（投稿の少ない人）、残りは perfuser001〜098 に順に割り当てる。perfuser100 は投稿しない
INSERT INTO posts (user_id, content, created_at, updated_at)
SELECT
    pu.id,
    format('性能テストの投稿 %s 件目です。', i) || repeat('タイムラインの表示の速さを測るための本文。', i % 4),
    now() - interval '30 days' + (interval '30 days' - interval '1 minute') * i / 10000,
    now() - interval '30 days' + (interval '30 days' - interval '1 minute') * i / 10000
FROM generate_series(1, 10000) AS i
JOIN perf_users pu ON pu.n = CASE WHEN i <= 5 THEN 99 ELSE i % 98 + 1 END
ORDER BY i;

-- 投稿の番号（1〜1万。古い順）と ID の対応
CREATE TEMP TABLE perf_posts AS
SELECT p.id, row_number() OVER (ORDER BY p.created_at, p.id) AS n
FROM posts p
JOIN perf_users pu ON pu.id = p.user_id;

-- フォロー：perfuser001〜099 は、自分の次の10人（001〜099 の中で一回り）をフォローする。
-- perfuser100 は perfuser099（投稿5件）だけをフォローする
INSERT INTO follows (follower_id, following_id)
SELECT f.id, t.id
FROM generate_series(1, 99) AS u
CROSS JOIN generate_series(1, 10) AS k
JOIN perf_users f ON f.n = u
JOIN perf_users t ON t.n = (u - 1 + k) % 99 + 1;

INSERT INTO follows (follower_id, following_id)
SELECT f.id, t.id
FROM perf_users f, perf_users t
WHERE f.n = 100 AND t.n = 99;

-- いいね 3万件：投稿1件に3人（同じ投稿に同じ人は1回だけ）
INSERT INTO likes (post_id, user_id)
SELECT pp.id, pu.id
FROM perf_posts pp
CROSS JOIN generate_series(0, 2) AS j
JOIN perf_users pu ON pu.n = (pp.n * 3 + j) % 100 + 1;

-- コメント 5千件：偶数番目の投稿に1件ずつ（投稿への直接のコメント）
INSERT INTO comments (post_id, user_id, content, created_at)
SELECT pp.id, pu.id, format('性能テストのコメント（投稿 %s 件目へ）', pp.n), now() - interval '1 minute' * (10001 - pp.n)
FROM perf_posts pp
JOIN perf_users pu ON pu.n = pp.n % 100 + 1
WHERE pp.n % 2 = 0;

-- 返信 500件：新しい投稿のコメントから順に、1件ずつ返信を付ける
INSERT INTO comments (post_id, user_id, parent_comment_id, root_comment_id, content, created_at)
SELECT c.post_id, pu.id, c.id, c.id, '性能テストの返信', c.created_at + interval '10 seconds'
FROM (
    SELECT c.id, c.post_id, c.created_at, row_number() OVER (ORDER BY c.created_at DESC, c.id DESC) AS n
    FROM comments c
    JOIN perf_posts pp ON pp.id = c.post_id
    WHERE c.parent_comment_id IS NULL
) AS c
JOIN perf_users pu ON pu.n = (c.n + 50) % 100 + 1
WHERE c.n <= 500;

-- 入れたデータの統計を取り直す（PostgreSQL が SQL の進め方〈実行計画〉を正しく選べるように）
ANALYZE;

-- 入れた件数（確かめ用）
SELECT
    (SELECT count(*) FROM users WHERE username LIKE 'perfuser%') AS users,
    (SELECT count(*) FROM posts) AS posts,
    (SELECT count(*) FROM follows) AS follows,
    (SELECT count(*) FROM likes) AS likes,
    (SELECT count(*) FROM comments WHERE parent_comment_id IS NULL) AS comments,
    (SELECT count(*) FROM comments WHERE parent_comment_id IS NOT NULL) AS replies;
