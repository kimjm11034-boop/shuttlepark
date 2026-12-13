-- 라켓 줄(거트) 소모성 내구도 상태 및 커스텀 스텐실 UGC 신고 기록 (2026-12-14)
-- - player_strings: 계정별 현재 장착 줄(string_id)과 잔여 내구도(0~100). 파손 시 basic(무료·무제한)으로 자동 전환.
-- - stencil_reports: 온라인 경기에서 타인의 커스텀 스텐실 신고 기록 (Google Play UGC 정책 대응).

CREATE TABLE IF NOT EXISTS player_strings (
  account INTEGER PRIMARY KEY REFERENCES accounts(id),
  string_id TEXT NOT NULL DEFAULT 'basic',
  durability REAL NOT NULL DEFAULT 100,
  broken_count INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS stencil_reports (
  id TEXT PRIMARY KEY,
  reporter INTEGER NOT NULL REFERENCES accounts(id),
  target_account INTEGER,
  target_name TEXT NOT NULL,
  room_code TEXT,
  stencil_json TEXT,
  reason TEXT NOT NULL DEFAULT 'inappropriate',
  created INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS stencil_reports_target ON stencil_reports(target_account, created);
CREATE INDEX IF NOT EXISTS stencil_reports_reporter ON stencil_reports(reporter, created);
