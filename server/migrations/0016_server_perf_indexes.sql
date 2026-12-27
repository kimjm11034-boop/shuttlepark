-- 서버 D1 쿼리 성능 인덱스 보강 (2026-12-27):
-- 1) ranking_mode_standing_active: 리더보드 ORDER BY + 타이브레이커(account ASC) + WHERE games > 0 부분 커버링 인덱스.
-- 2) ranking_mode_standing_seasons: SELECT DISTINCT season WHERE games > 0 전용 부분 인덱스.
-- 3) sessions_account: 계정 삭제·세션 정리 시 DELETE FROM sessions WHERE account = ? 풀스캔 제거.
-- 4) gold_log_tour_recent: payTour 연승 조회(reason IN ('tour-win','tour-loss') ORDER BY at DESC, id DESC LIMIT 10)의 TEMP B-TREE 정렬 제거.
-- 5) friend_invites_expires: 만료된 대전 초대 정리 가속.

CREATE INDEX IF NOT EXISTS ranking_mode_standing_active
  ON ranking_mode_standing(season, mode, rank DESC, points DESC, mmr DESC, wins DESC, updated ASC, account ASC)
  WHERE games > 0;

CREATE INDEX IF NOT EXISTS ranking_mode_standing_seasons
  ON ranking_mode_standing(season DESC)
  WHERE games > 0;

CREATE INDEX IF NOT EXISTS sessions_account
  ON sessions(account);

CREATE INDEX IF NOT EXISTS gold_log_tour_recent
  ON gold_log(account, at DESC, id DESC)
  WHERE reason IN ('tour-win', 'tour-loss');

CREATE INDEX IF NOT EXISTS friend_invites_expires
  ON friend_invites(expires);
