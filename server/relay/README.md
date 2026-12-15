# 서울 중계 서버 (Proposal B · 방법 2)

KT 등 일부 국내 회선이 무료 `*.workers.dev` 주소에 접속할 때 서울(ICN)이 아니라 미국 LA(LAX)로 우회되어 왕복 지연(RTT)이 160~294ms까지 늘어나는 문제를 해결하기 위한 서울 WebSocket 중계 설정입니다.

## 동작 방식

- 계정·상점·랭킹 등 일반 API와 라이브 공원은 기존 경로 그대로 유지합니다.
- 경기용 WebSocket(`/ws/room/:code`, `/ws/queue`)과 진입 지점 조회(`/api/edge`)만 서울 중계 서버(`SEOUL_RELAY_ORIGIN`)를 거칩니다.
- 중계 서버는 `Cookie`·`Authorization` 헤더를 제거한 뒤 `mwg-server.mwg-server.workers.dev`로 넘기며(경기 소켓은 서명된 `?t=` 티켓만 사용), 서울 리전 VM에서 Cloudflare 서울(ICN)으로 직접 연결됩니다.
- Worker에 `SEOUL_RELAY_ORIGIN`이 설정되면 방 Durable Object는 항상 `apac`(서울/아시아)에 생성됩니다(`server/src/placement.js` `matchSocketBase`, `server/src/index.js`, `server/src/queue.js`).
- 중계가 응답하지 않으면 클라이언트가 4초 안에 Worker 직결 주소(`wsDirect`)로 자동 전환하고 10분 동안 중계를 건너뜁니다(`game/online/online.js` `openWithFallback`). VM이 꺼져도 경기 접속은 끊기지 않습니다.
- `SEOUL_RELAY_ORIGIN`을 비워 두면 즉시 기존 직결 경로(`*.workers.dev` + 진입 지점별 `apac`/`wnam` 자동 배치)로 되돌아갑니다.

## 설치 순서 (서울 리전 VM)

1. 서울(또는 춘천) 리전 Linux VM을 준비하고 TCP `80`, `443` 포트를 엽니다(예: Oracle Cloud Free Tier 춘천/서울, AWS Lightsail 서울 등).
2. 중계 전용 도메인(예: `relay.example.com`)의 DNS `A` 레코드를 VM 공인 IP로 연결합니다.
3. VM에 [Caddy](https://caddyserver.com/)를 설치하고 이 폴더의 `Caddyfile`을 배치합니다.
   ```bash
   sudo cp Caddyfile /etc/caddy/Caddyfile
   # systemd 환경 파일 또는 /etc/systemd/system/caddy.service.d/override.conf 에 추가:
   # Environment="RELAY_HOST=relay.example.com"
   sudo systemctl reload caddy
   ```
4. 중계 동작 확인:
   ```bash
   curl -s https://relay.example.com/api/edge
   # 기대 결과: {"colo":"ICN"} (또는 NRT/KIX 등 아시아 엣지)
   ```
5. Worker 환경 변수(`server/wrangler.toml` `[vars]` 또는 Cloudflare 대시보드)에 설정 후 배포:
   ```toml
   SEOUL_RELAY_ORIGIN = "https://relay.example.com"
   ```
   ```bash
   cd server && npx wrangler deploy
   ```

## 통신사별 검증 (KT · SKT · LG U+)

1. 각 통신사 회선(PC 유선 또는 휴대폰 Wi-Fi 끈 LTE/5G)에서:
   - `GET https://<RELAY_HOST>/api/edge` → `colo`가 `ICN` 등 아시아인지 확인
   - `node tools/net-probe.mjs` 또는 실제 방 접속으로 왕복 지연(RTT p50/p95) 측정
2. 장애 시 롤백: `SEOUL_RELAY_ORIGIN`을 제거하고 `npx wrangler deploy`하면 즉시 직결 경로로 복귀합니다.
