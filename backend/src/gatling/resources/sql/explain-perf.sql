-- 遅くなりそうな SQL の実行計画（PostgreSQL が SQL をどう進めたか）と、かかった時間を出す。
-- .\gradlew.bat explainPerf で流す（seedPerfData のあと。docs/performance-testing.md）
-- SQL は src/main/resources/mapper の PostMapper.xml・UserMapper.xml と同じ形にし、#{…} の値をここで決める。
-- 手で写したものなので、Mapper の SQL を変えたら、ここも同じように直す（直さないと、違う SQL を測ることになる）。
-- 読み方：「Index Scan」＝索引を使って必要な行だけ読んだ。「Seq Scan」＝表を頭から全部読んだ。
--         「actual time」の右の数＝かかったミリ秒。「Buffers」＝読んだデータの量

\pset pager off

-- 見る人：perfuser001（10人をフォロー）と perfuser100（投稿5件の1人だけをフォロー＝「フォロー中」タブの最悪の形）
SELECT id AS viewer_many FROM users WHERE username = 'perfuser001' \gset
SELECT id AS viewer_few FROM users WHERE username = 'perfuser100' \gset
-- 「続き」の目印：「すべて」タブの20件目の投稿
SELECT id AS before_id FROM posts ORDER BY created_at DESC, id DESC OFFSET 19 LIMIT 1 \gset

\echo
\echo '==== 1. 「すべて」タブの最初の20件（PostMapper.findTimeline、following = false）===='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.user_id, p.content, p.edited_at, p.created_at,
    u.username, u.display_name, u.icon_image_key,
    (SELECT count(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = :viewer_many) AS liked,
    (SELECT count(*) FROM comments c WHERE c.post_id = p.id AND c.parent_comment_id IS NULL) AS comment_count
FROM posts p
JOIN users u ON u.id = p.user_id
ORDER BY p.created_at DESC, p.id DESC
LIMIT 21;

\echo
\echo '==== 2. 「すべて」タブの続き（before = 20件目）===='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.created_at
FROM posts p
JOIN users u ON u.id = p.user_id
WHERE (p.created_at, p.id) < (SELECT b.created_at, b.id FROM posts b WHERE b.id = :before_id)
ORDER BY p.created_at DESC, p.id DESC
LIMIT 21;

\echo
\echo '==== 3. 「フォロー中」タブ：10人をフォローしている人（perfuser001）===='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.user_id, p.content, p.edited_at, p.created_at,
    u.username, u.display_name, u.icon_image_key,
    (SELECT count(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = :viewer_many) AS liked,
    (SELECT count(*) FROM comments c WHERE c.post_id = p.id AND c.parent_comment_id IS NULL) AS comment_count
FROM posts p
JOIN users u ON u.id = p.user_id
WHERE (p.user_id = :viewer_many
    OR p.user_id IN (SELECT f.following_id FROM follows f WHERE f.follower_id = :viewer_many))
ORDER BY p.created_at DESC, p.id DESC
LIMIT 21;

\echo
\echo '==== 4. 「フォロー中」タブ：投稿の少ない1人だけをフォローしている人（perfuser100。最悪の形）===='
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.user_id, p.content, p.edited_at, p.created_at,
    u.username, u.display_name, u.icon_image_key,
    (SELECT count(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = :viewer_few) AS liked,
    (SELECT count(*) FROM comments c WHERE c.post_id = p.id AND c.parent_comment_id IS NULL) AS comment_count
FROM posts p
JOIN users u ON u.id = p.user_id
WHERE (p.user_id = :viewer_few
    OR p.user_id IN (SELECT f.following_id FROM follows f WHERE f.follower_id = :viewer_few))
ORDER BY p.created_at DESC, p.id DESC
LIMIT 21;

\echo
\echo '==== 5. 新しい投稿の数（PostMapper.countNewer、「すべて」タブ、after = 20件目。最大100件まで数える）===='
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM (
    SELECT 1
    FROM posts p
    WHERE p.user_id <> :viewer_many
        AND (p.created_at, p.id) > (SELECT a.created_at, a.id FROM posts a WHERE a.id = :before_id)
    LIMIT 100
) AS newer;

\echo
\echo '==== 6. ユーザー検索「太郎」（UserMapper.search。表示名の部分一致）===='
EXPLAIN (ANALYZE, BUFFERS)
WITH matched AS (
    SELECT u.id, u.username, u.display_name, u.bio, u.icon_image_key,
        lower(normalize(u.display_name, NFKC)) AS name_key
    FROM users u
)
SELECT m.id AS user_id, m.username, m.display_name, m.bio, m.icon_image_key,
    EXISTS (SELECT 1 FROM follows v WHERE v.follower_id = :viewer_many AND v.following_id = m.id) AS following,
    EXISTS (SELECT 1 FROM follows v WHERE v.follower_id = m.id AND v.following_id = :viewer_many) AS followed_by
FROM matched m
WHERE m.username LIKE '%太郎%' ESCAPE '\' OR m.name_key LIKE '%太郎%' ESCAPE '\'
ORDER BY
    CASE
        WHEN m.username = '太郎' THEN 0
        WHEN m.username LIKE '太郎%' ESCAPE '\' OR m.name_key LIKE '太郎%' ESCAPE '\' THEN 1
        ELSE 2
    END,
    (SELECT count(*) FROM follows f WHERE f.following_id = m.id) DESC,
    m.id
LIMIT 21 OFFSET 0;
