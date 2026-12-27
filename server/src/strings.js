// 라켓 줄 소모성 리거팅 · 내구도 차감 · 커스텀 스텐실 신고 (2026-12-14, D1 0015_strings_stencils.sql)
// Cloudflare Worker(D1)와 로컬 서버(lobby/accounts.mjs) 공용 모듈.
import {STRINGS, stringById, applyStringWear, sanitizeStencil, STENCIL_PRICE} from '../../game/rules/gear.js';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const DEFAULT_STATE = {id: 'basic', durability: 100, brokenCount: 0};
const rowChanges = res => res?.meta?.changes ?? res?.changes ?? null;

export function parseStringRow(row) {
  if (!row) return {...DEFAULT_STATE};
  const spec = stringById(row.string_id);
  return {
    id: spec.id,
    durability: spec.infinite ? 100 : Math.max(0, Math.min(100, Math.round(Number(row.durability) * 10) / 10)),
    brokenCount: Number(row.broken_count) || 0,
  };
}

export async function getStringState(db, account) {
  if (!db || !account) return {...DEFAULT_STATE};
  const row = await db.prepare('SELECT string_id, durability, broken_count FROM player_strings WHERE account = ?').bind(account).first();
  return parseStringRow(row);
}

// 새 줄 매기(리거팅): 유료 줄은 조건부 gold_log 차감 + player_strings UPSERT를 한 트랜잭션(batch)으로 처리.
export async function buyString(db, account, stringId, master = false, now = Date.now()) {
  const spec = STRINGS.find(s => s.id === stringId);
  if (!spec) fail(400, '없는 라켓 줄 상품입니다.');
  const cur = await getStringState(db, account);
  if (spec.infinite || spec.price <= 0 || master) {
    await db.prepare(
      'INSERT INTO player_strings(account, string_id, durability, broken_count, updated) VALUES(?,?,100,?,?) ' +
      'ON CONFLICT(account) DO UPDATE SET string_id = excluded.string_id, durability = 100, updated = excluded.updated'
    ).bind(account, spec.id, cur.brokenCount, now).run();
    return {id: spec.id, durability: 100, brokenCount: cur.brokenCount, paid: 0};
  }
  const ref = 'string:' + now + ':' + Math.random().toString(36).slice(2, 8);
  const res = await db.batch([
    db.prepare(
      'INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) ' +
      'SELECT ?,?,?,?,? WHERE (SELECT coalesce(sum(amount), 0) FROM gold_log WHERE account = ?) >= ?'
    ).bind(account, -spec.price, 'string', ref, now, account, spec.price),
    db.prepare(
      'INSERT INTO player_strings(account, string_id, durability, broken_count, updated) ' +
      'SELECT ?,?,100,?,? WHERE EXISTS (SELECT 1 FROM gold_log WHERE account = ? AND ref = ?) ' +
      'ON CONFLICT(account) DO UPDATE SET string_id = excluded.string_id, durability = 100, updated = excluded.updated'
    ).bind(account, spec.id, cur.brokenCount, now, account, ref),
  ]);
  const changes = rowChanges(res?.[0]);
  if (changes === 0 || (changes == null && !await db.prepare('SELECT 1 FROM gold_log WHERE account = ? AND ref = ?').bind(account, ref).first())) {
    fail(402, `금화가 부족합니다. ${spec.name} 교체는 ${spec.price.toLocaleString()} 금화입니다.`);
  }
  return {id: spec.id, durability: 100, brokenCount: cur.brokenCount, paid: spec.price};
}

// 경기 종료 시(대회 출전·싱글 정규전) EARLY/LATE/미스히트 누적에 따른 내구도 차감 및 파손 판정.
export async function wearString(db, account, stats, now = Date.now(), rng = Math.random) {
  if (!db || !account) return null;
  const cur = await getStringState(db, account);
  const {next, report} = applyStringWear(cur, stats, rng);
  if (report.damage > 0 || report.broken) {
    const breakInc = report.broken ? 1 : 0;
    await db.prepare(
      'INSERT INTO player_strings(account, string_id, durability, broken_count, updated) VALUES(?,?,?,?,?) ' +
      'ON CONFLICT(account) DO UPDATE SET string_id = excluded.string_id, durability = excluded.durability, broken_count = player_strings.broken_count + ?, updated = excluded.updated'
    ).bind(account, next.id, next.durability, next.brokenCount, now, breakInc).run();
  }
  return {...report, state: next};
}

// 커스텀 스텐실 적용 결제 (옵션 A, 2026-12-14): 새 도안 각인 시 350G 차감 (비우기·마스터 무료, 도안 자체는 줄이 끊어져도 보존).
export async function payStencil(db, account, stencil, master = false, now = Date.now()) {
  const clean = sanitizeStencil(stencil);
  if (!clean) return {stencil: null, paid: 0};
  if (master || STENCIL_PRICE <= 0) return {stencil: clean, paid: 0};
  const ref = 'stencil:' + now + ':' + Math.random().toString(36).slice(2, 8);
  const ins = await db.prepare(
    'INSERT OR IGNORE INTO gold_log(account, amount, reason, ref, at) ' +
    'SELECT ?,?,?,?,? WHERE (SELECT coalesce(sum(amount), 0) FROM gold_log WHERE account = ?) >= ?'
  ).bind(account, -STENCIL_PRICE, 'stencil', ref, now, account, STENCIL_PRICE).run();
  const changes = rowChanges(ins);
  if (changes === 0 || (changes == null && !await db.prepare('SELECT 1 FROM gold_log WHERE account = ? AND ref = ?').bind(account, ref).first())) {
    fail(402, `금화가 부족합니다. 스텐실 커스텀 적용은 ${STENCIL_PRICE.toLocaleString()} 금화입니다.`);
  }
  return {stencil: clean, paid: STENCIL_PRICE};
}

// Google Play UGC 정책 준수: 타인의 커스텀 스텐실 신고 저장.
export async function reportStencil(db, reporterAccount, payload = {}, now = Date.now()) {
  if (!db || !reporterAccount) fail(401, '로그인이 필요합니다.');
  const targetName = String(payload?.targetName || '').trim().slice(0, 24);
  if (!targetName) fail(400, '신고 대상을 확인해 주세요.');
  const targetAccount = Number.isInteger(Number(payload?.targetAccount)) && Number(payload.targetAccount) > 0
    ? Number(payload.targetAccount) : null;
  const roomCode = typeof payload?.roomCode === 'string' ? payload.roomCode.replace(/[^A-Z0-9_-]/gi, '').slice(0, 16) : null;
  const reason = ['inappropriate', 'hate', 'sexual', 'other'].includes(payload?.reason) ? payload.reason : 'inappropriate';
  const cleanStencil = sanitizeStencil(payload?.stencil);
  const stencilJson = cleanStencil ? JSON.stringify(cleanStencil).slice(0, 2000) : null;
  const id = 'sr-' + now + '-' + Math.random().toString(36).slice(2, 9);
  await db.prepare(
    'INSERT INTO stencil_reports(id, reporter, target_account, target_name, room_code, stencil_json, reason, created) VALUES(?,?,?,?,?,?,?,?)'
  ).bind(id, reporterAccount, targetAccount, targetName, roomCode, stencilJson, reason, now).run();
  return {ok: true, id};
}
