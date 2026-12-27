// Equipment (user 12-04). Rackets and shoes carry stats that change play; uniforms, grips and costumes are looks only.
// Stats run 0-100 with 50 as neutral. The shop (lobby/home.js) lists these, the match applies them
// (simulation.js gearEffect) and the online room looks the same ids up so a client cannot invent stats.
//
// Racket design follows the user's reference sheet (12-04): slim dark frame, a neon accent band on the inner sides of
// the head, a fine string grid in the accent colour, a thin shaft with an accent line, a wrapped grip with a ring.

export const RACKET_STATS = [['power', '파워'], ['control', '컨트롤'], ['defense', '수비'], ['speed', '스피드']];
export const SHOE_STATS = [['stability', '안정감'], ['forward', '전진 속도'], ['lateral', '좌우 속도']];
export const STRING_STATS = [['durability', '내구성'], ['repulsion', '탄력성'], ['speed', '스피드'], ['control', '컨트롤']];

export const SHAFT_FLEX = {
  flexible: {label: '플렉시블', level: 1, bend: 11, color: '#16a34a'},
  medium:   {label: '미디엄',   level: 2, bend: 6.8, color: '#d97706'},
  stiff:    {label: '스티프',   level: 3, bend: 3.4, color: '#ea580c'},
  xstiff:   {label: '초강성',   level: 4, bend: 1.0, color: '#dc2626'},
};

const racket = (id, name, type, [power, control, defense, speed], frame, accent, price = 0, owned = false, {note = '', weight = '4U', balance = '이븐', flex = 'medium', material = '고탄성 카본'} = {}) =>
  ({id, name, type, stats: {power, control, defense, speed}, frame, accent, price, owned, note, spec: {weight, balance, flex, material}});
export const RACKETS = [
  // 12-04 (user): the starter racket every new player begins with - all white, modest stats across the board.
  racket('starter', '스타터 화이트', '입문용', [40, 42, 40, 40], '#f3f4f1', '#ffffff', 0, true, {note: '부담 없이 익히는 기본 입문 라켓', weight: '4U', balance: '이븐', flex: 'flexible', material: '알루미늄 + 카본'}),
  racket('thunder', '썬더 스트라이크', '공격형', [86, 36, 30, 74], '#15161b', '#ff3b3b', 1800, false, {note: '빠른 스윙과 강한 스매시 겸비', weight: '4U', balance: '헤드헤비', flex: 'stiff', material: '고탄성 카본 30T'}),
  racket('blaze', '블레이즈 X', '공격형', [92, 40, 34, 58], '#3a0f12', '#ff8a2a', 1900, false, {note: '묵직한 한 방을 노리는 강타형', weight: '3U', balance: '헤드헤비', flex: 'xstiff', material: '고탄성 카본 30T'}),
  racket('bolt', '볼트 제트', '공격형', [72, 42, 40, 90], '#f2f4f7', '#2f7dff', 1800, false, {note: '빠른 연타·드라이브 특화 공격형', weight: '4U', balance: '이븐', flex: 'stiff', material: '고탄성 카본 24T'}),
  racket('phoenix', '피닉스 엣지', '공격형', [80, 64, 34, 56], '#141414', '#f5c542', 1700, false, {note: '정교한 코스 공략이 가능한 공격형', weight: '4U', balance: '헤드헤비', flex: 'medium', material: '고탄성 카본 24T'}),
  racket('ironwall', '아이언 월', '수비형', [34, 80, 92, 40], '#173326', '#5ff2b0', 1700, false, {note: '강스매시도 안정적으로 받아내는 수비형', weight: '4U', balance: '헤드라이트', flex: 'medium', material: '고탄성 카본 24T'}),
  racket('mist', '미스트 가드', '수비형', [40, 86, 80, 46], '#2b2140', '#c9a7ff', 1600, false, {note: '헤어핀·리시브 제어에 강한 수비형', weight: '4U', balance: '헤드라이트', flex: 'flexible', material: '고탄성 카본 24T'}),
  racket('shield', '실드 카운터', '수비형', [36, 60, 82, 74], '#103b44', '#f4fbff', 1600, false, {note: '빠른 전환으로 역습하는 카운터형', weight: '4U', balance: '헤드라이트', flex: 'medium', material: '고탄성 카본 24T'}),
  racket('silk', '실크 터치', '컨트롤형', [46, 92, 60, 54], '#f5f1e8', '#d4a017', 1600, false, {note: '섬세한 드롭·네트 플레이 특화', weight: '4U', balance: '이븐', flex: 'flexible', material: '고탄성 카본 24T'}),
  racket('airwave', '에어 웨이브', '스피드형', [50, 60, 56, 86], '#7fc8f5', '#ffffff', 1500, false, {note: '공기 저항을 줄인 경쾌한 초고속 스윙', weight: '5U', balance: '헤드라이트', flex: 'medium', material: '고탄성 카본 24T'}),
  racket('core', '코어 올라운드', '올라운드', [60, 60, 60, 58], '#4b5563', '#3fe0e0', 1200, false, {note: '공수 어디서나 무난한 표준 밸런스', weight: '4U', balance: '이븐', flex: 'medium', material: '일체형 카본'}),
  racket('balance', '밸런스 프로', '올라운드', [66, 66, 66, 66], '#1a2340', '#d7f65a', 2400, false, {note: '전 영역 고성능 상급 올라운드', weight: '4U', balance: '이븐', flex: 'stiff', material: '고탄성 카본 30T'}),
  // 12-16 / 12-24 (user): 실사형 라켓 10종 (game/render/racket-real.js) · 무게/밸런스/샤프트 강도/소재 스펙
  racket('school100', '스쿨 100', '입문용', [50, 48, 48, 44], '#1d4fb0', '#f4f6f8', 800, false, {note: '튼튼하고 안정적인 입문 연습용', weight: '3U', balance: '이븐', flex: 'medium', material: '알루미늄 + 스틸'}),
  racket('flare300', '플레어 300', '공격형', [72, 42, 38, 58], '#121214', '#d4161e', 1300, false, {note: '스매시 입문에 알맞은 공격형 카본', weight: '4U', balance: '헤드헤비', flex: 'medium', material: '일체형 카본'}),
  racket('spark330', '스파크 330', '올라운드', [56, 56, 56, 54], '#111214', '#e3272c', 1300, false, {note: '공수 모두 편한 첫 카본 올라운드', weight: '4U', balance: '이븐', flex: 'medium', material: '일체형 카본'}),
  racket('airstream200', '에어스트림 200', '스피드형', [60, 54, 50, 84], '#0b0c0f', '#2f6fff', 1800, false, {note: '빠른 드라이브·수비 전환 스피드형', weight: '4U', balance: '헤드라이트', flex: 'stiff', material: '고탄성 카본 24T'}),
  racket('petal5u', '페탈 5U', '스피드형', [48, 60, 52, 88], '#f6f5f2', '#e58ab0', 1800, false, {note: '적은 힘으로도 경쾌한 초경량 라켓', weight: '5U', balance: '헤드라이트', flex: 'flexible', material: '고탄성 카본 24T'}),
  racket('blaze800', '블레이즈 800', '공격형', [92, 44, 36, 66], '#131315', '#d0161c', 2400, false, {note: '파워 그로밋 상급 풀스매시 공격형', weight: '4U', balance: '헤드헤비', flex: 'stiff', material: '고탄성 카본 30T'}),
  racket('mintguard70', '민트 가드 70', '수비형', [38, 82, 90, 52], '#0f1113', '#5fe0c8', 2400, false, {note: '끝까지 받아내는 상급 수비·컨트롤', weight: '4U', balance: '헤드라이트', flex: 'medium', material: '고탄성 카본 30T'}),
  racket('novapro99', '노바 프로 99', '공격형', [96, 50, 38, 72], '#1b2430', '#ff4f8b', 3000, false, {note: '강력한 반발의 대회용 프로 공격형', weight: '3U', balance: '헤드헤비', flex: 'xstiff', material: '초고탄성 카본 40T'}),
  racket('carbonx', '카본 X 제로', '올라운드', [70, 70, 68, 70], '#1b1c1f', '#d6b25e', 3200, false, {note: '3K 카본 결 노출 · 투어 최상급', weight: '4U', balance: '이븐', flex: 'stiff', material: '3K 카본 + 40T'}),
  racket('aurora', '오로라 시그니처', '올라운드', [70, 68, 70, 68], '#f3f1ec', '#d4ae5a', 3600, false, {note: '무지개빛 펄 코팅 · 한정판 컬렉션', weight: '4U', balance: '이븐', flex: 'stiff', material: '40T 카본 + 펄 코팅'}),
];

const shoe = (id, name, type, [stability, forward, lateral], color, accent, price = 0, owned = false) =>
  ({id, name, type, stats: {stability, forward, lateral}, color, accent, price, owned});
export const SHOES = [
  shoe('basic', '기본 코트화', '균형', [50, 50, 50], '#f4f4f0', '#e6e7e2', 0, true),
  shoe('grip', '그립 프로', '안정형 · 흔들림 없이 때리기', [86, 44, 54], '#2b2f3a', '#ffb02e', 1100),
  shoe('light', '라이트 스텝', '전진형 · 앞뒤로 빠르게', [44, 86, 54], '#ffffff', '#ff4f7b', 1100),
  shoe('switch', '사이드 스위치', '좌우형 · 옆으로 빠르게', [50, 50, 90], '#1c6dd0', '#ffffff', 1100),
  shoe('cushion', '에어 쿠션', '안정 + 전진', [72, 70, 44], '#e8e3d9', '#2fb67c', 1300),
  shoe('sprint', '스프린트 X', '전진 특화', [34, 96, 60], '#ff5a1f', '#1c1c1c', 1400),
  shoe('allcourt', '올코트', '균형 강화', [66, 66, 66], '#111827', '#7dd3fc', 1600),
  // Real-shoe tier line (user 12-28, docs/racket-head/shoe-real-5.html): LV.1 to LV.5 quality, drawn by game/render/shoe-real.js.
  shoe('cb100', '코트 베이직 100', '입문 균형', [58, 54, 54], '#f3f2ee', '#1d1d20', 800),
  shoe('as300', '에어 스텝 300', '전진형 · 가볍게', [50, 82, 62], '#f7f7f5', '#1f2d55', 1500),
  shoe('sb500', '스톰 블랙 골드', '안정형 · 경기용', [86, 60, 64], '#1b1b1e', '#d2ab56', 2000),
  shoe('pw700', '프리즘 윙 700', '좌우형 · 대회용', [66, 64, 90], '#f6f5fa', '#9d8fe6', 2600),
  shoe('akx', '오로라 니트 X', '플래그십 올라운드', [80, 80, 80], '#1b2556', '#ff4b2b', 3200),
];

export const UNIFORM_PRICE = 400;
export const COSTUME_PRICE = 300;
// Uniforms: colours + optional pro-tour jersey pattern (game/render/uniforms-real.js). All paid uniforms share UNIFORM_PRICE (400G).
const uniform = (id, name, jersey, trim, shorts, price = UNIFORM_PRICE, owned = false, extra = {}) =>
  ({id, name, jersey, trim, shorts, price, owned, ...extra});
export const UNIFORMS = [
  // Reference club kit and the original white outfit are both free starter looks.
  uniform('basic', '클럽 블루', '#3158b7', '#fbfaf4', '#191e29', 0, true),
  uniform('white', '기본 흰 티', '#f4f4f0', '#f4f4f0', '#d6d8d3', 0, true),
  uniform('blue', '블루 경기복', '#2f7de1', '#ffffff', '#1b2735'),
  uniform('lime', '라임 스트라이프', '#c8f03c', '#1b2735', '#1b2735'),
  uniform('redwhite', '화이트 레드', '#f6f6f2', '#e23b3b', '#e23b3b'),
  uniform('blackgold', '블랙 골드', '#17181c', '#f5c542', '#17181c'),
  uniform('sky', '스카이 블루', '#8fd3ff', '#ffffff', '#24476b'),
  uniform('pink', '파스텔 핑크', '#ffb7cf', '#ffffff', '#6b4b5e'),
  uniform('purple', '미드나잇 퍼플', '#4b2c83', '#c9a7ff', '#1c1330'),
  uniform('sunset', '오렌지 썬셋', '#ff8a3d', '#ffe08a', '#3b2316'),
  // 12-27 (user): 8 pro-tour patterned badminton uniforms (400G flat price).
  uniform('taegeuk', '코리아 네이비 태극', '#13285e', '#e11d48', '#0f1f45', UNIFORM_PRICE, false, {pattern: 'taegeuk', note: '국가대표 태극 웨이브 · 투어 저지'}),
  uniform('thunder', '썬더 볼트 지오메트릭', '#14171f', '#a3e635', '#14171f', UNIFORM_PRICE, false, {pattern: 'thunder', note: '네온 라임·시안 번개 절개 패턴'}),
  uniform('sakura', '사쿠라 블로섬 투어', '#fbcfe8', '#be185d', '#5b2a44', UNIFORM_PRICE, false, {pattern: 'sakura', note: '파스텔 핑크 그라데이션 · 벚꽃 잎'}),
  uniform('blaze', '블레이즈 파이어 웨이브', '#b91c1c', '#fbbf24', '#18181b', UNIFORM_PRICE, false, {pattern: 'blaze', note: '크림슨 불꽃 3중 V-쉐브론'}),
  uniform('aqua', '아쿠아 스피드 메쉬', '#0284c7', '#5eead4', '#f1f5f9', UNIFORM_PRICE, false, {pattern: 'aqua', note: '스카이블루·민트 사선 · 쿨링 메쉬'}),
  uniform('champgold', '챔프 블랙 & 24K 골드', '#111318', '#fde68a', '#111318', UNIFORM_PRICE, false, {pattern: 'champgold', note: '매트 블랙 & 24K 골드 더블 쉐브론'}),
  uniform('clubpolo', '클럽 클래식 민트 폴로', '#124e41', '#fbf7ec', '#1b2a24', UNIFORM_PRICE, false, {pattern: 'clubpolo', note: '명문 클럽 아이보리 카라 폴로'}),
  uniform('aurora', '오로라 프리즘 리미티드', '#f8f7f4', '#c9a24e', '#e7e5e4', UNIFORM_PRICE, false, {pattern: 'aurora', note: '펄 화이트 · 파스텔 오로라 웨이브'}),
];

// Grips: any colour; these are the shelf colours (a custom colour can be picked too).
export const GRIP_COLORS = ['#f4f4f0', '#1f2a38', '#111111', '#e23b3b', '#ff8a2a', '#f5c542', '#c8f03c', '#2fb67c', '#3fe0e0', '#2f7dff', '#7b5cff', '#ff6fa8'];
export const GRIP_PRICE = 200;

// 라켓 줄(거트) (user 2026-12-14): 4종 스펙(내구성·탄력성·스피드·컨트롤), 소모성 저가 리거팅(Gold Sink).
// 기본 거트(basic)는 무료·무제한 안전망이며, 유료 스펙 줄은 대회·싱글 정규전에서 EARLY/LATE/미스히트가 누적되면
// 경기 종료 시 끊어져 기본 줄로 자동 전환됩니다.
const strItem = (id, name, type, [durability, repulsion, speed, control], price, note, infinite = false) =>
  ({id, name, type, stats: {durability, repulsion, speed, control}, price, note, infinite, owned: price === 0});
export const STRINGS = [
  strItem('basic', '기본 거트', '입문 · 무제한', [100, 50, 50, 50], 0, '끊어지지 않는 기본 줄 (파손 시 자동 교체)', true),
  strItem('durable', '듀라맥스 70', '내구형 · 0.70mm', [94, 52, 50, 62], 80, '최고 내구도 · 가성비 오래가는 줄'),
  strItem('allround', '올라운드 68', '밸런스 · 0.68mm', [72, 74, 70, 72], 120, '탄력·스피드·컨트롤 균형형 거트'),
  strItem('control', '실크컨트롤 66', '컨트롤 · 0.66mm', [64, 62, 58, 92], 140, '빗맞음 감소 · 헤어핀·드롭 정밀도 강화'),
  strItem('speed', '에어로젯 63', '스피드 · 0.63mm', [50, 78, 92, 60], 160, '넓은 타이밍 창 · 빠른 드라이브 반응'),
  strItem('power', '하이퍼소닉 61', '초고반발 · 0.61mm', [36, 94, 86, 54], 200, '최강 반발·스피드 · 빗맞음 시 수명 주의'),
];
export const stringById = id => STRINGS.find(s => s.id === id) ?? STRINGS[0];
export const STRING_COLORS = ['#f4f4f0', '#c8f03c', '#f5c542', '#ff8a2a', '#e23b3b', '#ff6fa8', '#7b5cff', '#2f7dff', '#3fe0e0', '#2fb67c', '#94a3b8', '#151821'];
export const STRING_COLOR_PRICE = 150;
export const STENCIL_PRICE = 350;
export const STENCIL_WIDTHS = [{id: 1, name: '얇게', ratio: 0.018}, {id: 2, name: '보통', ratio: 0.028}, {id: 3, name: '굵게', ratio: 0.044}];
export const STENCIL_COLORS = ['#111827', '#e23b3b', '#2f7dff', '#16a34a', '#f5c542', '#9333ea', '#ff4f87', '#ffffff'];
// 프리셋 스텐실 (0..100 정규화 좌표; 얇고 날렵한 기본 굵기 w=2 적용)
export const STENCIL_PRESETS = [
  {id: 'none', name: '없음', strokes: []},
  {id: 'bolt', name: '번개', strokes: [[[56, 16], [34, 52], [52, 52], [42, 84], [68, 46], [50, 46], [56, 16]]]},
  {id: 'crown', name: '왕관', strokes: [[[22, 68], [20, 34], [38, 52], [50, 28], [62, 52], [80, 34], [78, 68], [22, 68]]]},
  {id: 'star', name: '별', strokes: [[[50, 18], [59, 41], [82, 42], [63, 56], [70, 79], [50, 65], [30, 79], [37, 56], [18, 42], [41, 41], [50, 18]]]},
  // 부드러운 베지어 곡선 하트 (37점, 40점 제한 내 매끄러운 둥근 곡선)
  {id: 'heart', name: '하트', strokes: [[[50, 77], [47, 73], [42, 69], [38, 66], [33, 62], [28, 58], [23, 53], [19, 49], [17, 44], [16, 38], [17, 33], [19, 28], [23, 25], [28, 23], [33, 22], [38, 23], [42, 25], [47, 29], [50, 34], [53, 29], [58, 25], [62, 23], [67, 22], [72, 23], [77, 25], [81, 28], [83, 33], [84, 38], [83, 44], [81, 49], [77, 53], [72, 58], [67, 62], [62, 66], [58, 69], [53, 73], [50, 77]]]},
];

// 경량 스텐실 검증 (최대 16요소, 요소당 40점, 총 260점, 0..100 정수 좌표 -> JSON < 1.8KB)
// 구 포맷([[x,y],...])과 신 포맷({c, w, p} / {t:'circle', c, w, cx, cy, rx, ry}) 모두 안전하게 정규화.
export function sanitizeStencil(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cleanHex = v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null);
  const clampCoord = v => Math.max(4, Math.min(96, Math.round(Number(v))));
  const cleanW = v => ([1, 2, 3].includes(Number(v)) ? Number(v) : 2);
  const color = cleanHex(raw.color) || STENCIL_COLORS[0];
  if (!Array.isArray(raw.strokes)) return null;
  const strokes = [];
  let totalPts = 0;
  for (const s of raw.strokes) {
    if (strokes.length >= 16 || totalPts >= 260) break;
    if (s && !Array.isArray(s) && typeof s === 'object' && s.t === 'circle') {
      const cx = clampCoord(s.cx), cy = clampCoord(s.cy);
      const rx = Math.max(3, Math.min(44, Math.round(Number(s.rx)))), ry = Math.max(3, Math.min(44, Math.round(Number(s.ry))));
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rx) || !Number.isFinite(ry)) continue;
      strokes.push({t: 'circle', c: cleanHex(s.c) || color, w: cleanW(s.w), cx, cy, rx, ry});
      totalPts += 4;
      continue;
    }
    const rawPts = Array.isArray(s) ? s : (s && Array.isArray(s.p) ? s.p : null);
    if (!rawPts || rawPts.length < 2) continue;
    const pts = [];
    for (const pt of rawPts) {
      if (pts.length >= 40 || totalPts >= 260) break;
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = clampCoord(pt[0]), y = clampCoord(pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (pts.length && pts[pts.length - 1][0] === x && pts[pts.length - 1][1] === y) continue;
      pts.push([x, y]);
      totalPts++;
    }
    if (pts.length >= 2) {
      const sc = (!Array.isArray(s) && cleanHex(s.c)) || color;
      const sw = (!Array.isArray(s) && cleanW(s.w)) || 2;
      strokes.push({c: sc, w: sw, p: pts});
    }
  }
  return strokes.length ? {color, strokes} : null;
}

// 라켓 줄 내구도 소모 & 경기 종료 시 파손 판정 (순수 함수 — 서버·클라이언트·테스트 공용)
// EARLY/LATE가 한 경기에서 매우 많이 떠도 최약 내구 줄(power 36) 기준 최소 4~5경기 이상 쓸 수 있도록 완만하게 설계.
export function applyStringWear(state, stats = {}, rng = Math.random) {
  const spec = stringById(state?.id);
  const cur = Number.isFinite(Number(state?.durability)) ? Math.max(0, Math.min(100, Number(state.durability))) : 100;
  const early = Math.max(0, Math.min(80, Number(stats?.early) | 0));
  const late = Math.max(0, Math.min(80, Number(stats?.late) | 0));
  const mishit = Math.max(0, Math.min(80, Number(stats?.mishit) | 0));
  if (spec.infinite) {
    return {
      next: {id: spec.id, durability: 100, brokenCount: state?.brokenCount ?? 0},
      report: {stringId: spec.id, name: spec.name, before: 100, after: 100, damage: 0, breakChance: 0, broken: false, early, late, mishit, price: 0},
    };
  }
  const wearUnits = early * 0.75 + late * 0.75 + mishit * 1.1;
  const res = 0.75 + (spec.stats.durability / 100) * 1.45;
  const maxPerMatch = Math.max(12, Math.round((22 - (spec.stats.durability - 36) * 0.14) * 10) / 10);
  const damage = wearUnits > 0 ? Math.min(maxPerMatch, Math.round((wearUnits * 1.05 / res) * 10) / 10) : 0;
  const after = Math.max(0, Math.round((cur - damage) * 10) / 10);
  // 내구도 25% 미만부터 파손 확률 점진 상승, 0% 도달 시 확정 파손 (이번 경기 데미지 없으면 파손 안 함)
  let breakChance = 0;
  if (after <= 0) breakChance = 1;
  else if (damage > 0 && after < 25) breakChance = Math.round(((25 - after) / 25) ** 1.6 * 0.48 * 1000) / 1000;
  const broken = breakChance >= 1 || (breakChance > 0 && rng() < breakChance);
  const brokenCount = (state?.brokenCount ?? 0) + (broken ? 1 : 0);
  return {
    next: broken ? {id: 'basic', durability: 100, brokenCount} : {id: spec.id, durability: after, brokenCount},
    report: {stringId: spec.id, name: spec.name, before: cur, after: broken ? 0 : after, damage, breakChance, broken, early, late, mishit, price: spec.price},
  };
}

// Costumes: one per slot (head, face). Upgraded realistic 3D models + 3 new items, all at flat COSTUME_PRICE (300G).
const costume = (id, name, slot, price = COSTUME_PRICE) => ({id, name, slot, price});
export const COSTUMES = [
  costume('cap', '프로 볼캡', 'head'), costume('beanie', '리브 니트 비니', 'head'), costume('headband', '프로 테리 헤드밴드', 'head'),
  costume('visor', '투어 스포츠 썬캡', 'head'), costume('bucket', '코튼 트윌 버킷햇', 'head'), costume('crown', '챔프 골드 크라운', 'head'),
  costume('bandana', '프로 스포츠 반다나', 'head'), costume('headphones', '스튜디오 무선 헤드폰', 'head'),
  costume('round', '티타늄 라운드 안경', 'face'), costume('sunglasses', '웨이페어러 선글라스', 'face'), costume('goggles', '에어로 스포츠 고글', 'face'),
  costume('browline', '하프림 브로우라인 안경', 'face'),
];

export const racketById = id => RACKETS.find(r => r.id === id) ?? RACKETS[0];
export const shoeById = id => SHOES.find(s => s.id === id) ?? SHOES[0];
export const uniformById = id => UNIFORMS.find(u => u.id === id) ?? UNIFORMS[0];
// Stats a player brings to a match: racket + shoes + string by id (unknown ids fall back to starter/basic).
export function gearStats(equipment = {}) {
  const st = stringById(equipment?.string).stats;
  return {...racketById(equipment?.racket).stats, ...shoeById(equipment?.shoes).stats,
    strRepulsion: st.repulsion, strSpeed: st.speed, strControl: st.control};
}

// 기타 (user 12-06): how my banner looks in matches, how my profile card looks, and the nickname change ticket.
// Looks change the design only. The basic look is free; master accounts own everything.
const look = (id, name, price, note) => ({id, name, price, note, owned: price === 0});
export const BANNER_LOOKS = [
  look('basic', '기본 배너', 0, '원본 배너'), look('gold', '황금 배너', 800, '금빛 테두리가 반짝입니다'),
  look('neon', '네온 배너', 800, '푸른 네온이 은은하게 빛납니다'), look('sakura', '벚꽃 배너', 1000, '분홍빛 벚꽃 배너'),
  look('flame', '불꽃 배너', 1200, '붉은 불꽃이 일렁입니다'), look('aurora', '오로라 배너', 1500, '색이 천천히 바뀝니다'),
];
export const PROFILE_LOOKS = [
  look('basic', '기본 카드', 0, '원본 선수 카드'), look('holo', '홀로그램 코팅', 800, '무지개 코팅이 더 진해집니다'),
  look('gold', '골드 프레임', 1000, '카드가 금빛으로 빛납니다'), look('sakura', '벚꽃 카드', 1000, '분홍빛 벚꽃 코팅'),
  look('galaxy', '별빛 카드', 1200, '밤하늘 별이 반짝입니다'), look('flame', '불꽃 오라', 1500, '붉은 오라가 타오릅니다'),
];
export const RENAME_TICKET = {id: 'rename', name: '닉네임 변경권', price: 1000};

// 스매시 연출 (user 12-13): PERFECT 스매시 타격 시 발동.
// - 기본 무료(1종): 아케이드 펀치
// - 상점 금화 판매(5종): 등급 1 (1,200) · 등급 2 (2,000) · 등급 3 (3,200)
// - 랭킹 급수 달성 전용 혜택(4종 · 구매 불가): A조(블레이즈) · 자강조(하이볼트) · 실업 선수(잔상 메테오) · 국가대표(수묵 일섬)
const smashFx = (id, name, price, accent, hitStopMs, note, {grade = 0, unlockTier = 0, benefitOnly = false} = {}) =>
  ({id, name, price, accent, hitStopMs, note, owned: price === 0 && !benefitOnly, ...(grade ? {grade, type: '등급 ' + grade} : {}), ...(unlockTier ? {unlockTier} : {}), ...(benefitOnly ? {benefitOnly} : {})});
export const DASH_EFFECTS = [
  {id:'none', name:'효과 없음', price:0, note:'기본 대쉬', accent:'#b7c5cb', mark:'—'},
  {id:'wind', name:'에어로 윈드 컷', price:1200, note:'공기 파동과 세 줄의 민트빛 바람', accent:'#82f5d2', mark:'≋'},
  {id:'skid', name:'코트 마찰 스파크', price:1200, note:'신발 끝에서 튀는 불꽃과 스키드 자국', accent:'#ffb55c', mark:'✷'},
  {id:'phantom', name:'팬텀 잔상 스텝', price:2000, note:'이동 경로에 남는 세 겹의 잔상', accent:'#80ddff', mark:'◌'},
  {id:'boost', name:'아케이드 부스트 쉐브론', price:2000, note:'진행 방향으로 켜지는 코트 화살표', accent:'#ffe175', mark:'❯❯❯'},
  {id:'feather', name:'셔틀 깃털 웨이브', price:3200, note:'바람에 흩날리는 여섯 장의 깃털', accent:'#f0fcff', mark:'❧'}
];
export const SMASH_EFFECTS = [
  smashFx('arcade', '아케이드 펀치', 0, '#fbbf24', 48, '기본 지급 · 화이트 8광선 & 골드·핑크 링'),
  smashFx('sonic', '마하 소닉붐', 1200, '#5eead4', 42, '마하 콘 공기 충격파 & 나선 기류', {grade: 1}),
  smashFx('paint', '페인트 스플래시', 1200, '#ff3b7f', 46, '3색 페인트 방울 & 코트 스플랫 자국', {grade: 1}),
  smashFx('comic', '코믹 팝 버스트', 2000, '#a3e635', 56, '방사형 집중선 · 깃털 비산 · SMASH!!', {grade: 2}),
  smashFx('prism', '크리스탈 파쇄', 2000, '#a5f3fc', 50, '다면체 보석 파편 16개 & 프리즘 궤적', {grade: 2}),
  smashFx('laser', '네온 레이저', 3200, '#e879f9', 45, '직선 관통 레이저 빔 & 육각 홀로그램', {grade: 3}),
  smashFx('blaze', '블레이즈 피니시', 0, '#fb7185', 65, '화염 혜성 & 크레이터 · A조 달성 전용 혜택', {unlockTier: 4, benefitOnly: true}),
  smashFx('volt', '하이볼트 전격', 0, '#38bdf8', 52, '3D 7갈래 번개 & 지면 전격 아크 · 자강조 전용 혜택', {unlockTier: 5, benefitOnly: true}),
  smashFx('meteor', '팬텀 잔상 메테오', 0, '#a855f7', 62, '라켓·셔틀 잔상 & 3중 중력파 · 실업 선수 전용 혜택', {unlockTier: 6, benefitOnly: true}),
  smashFx('ink', '수묵 일섬', 0, '#f43f5e', 60, '먹물 일섬 검기 & 낙인 · 국가대표 전용 혜택', {unlockTier: 7, benefitOnly: true}),
];
export const smashEffectById = id => SMASH_EFFECTS.find(s => s.id === id) ?? SMASH_EFFECTS[0];
