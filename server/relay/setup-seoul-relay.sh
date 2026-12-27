#!/usr/bin/env bash
# Shuttle Park ?쒖슱 WebSocket 以묎퀎 ?쒕쾭 ?먮룞 ?ㅼ튂 ?ㅽ겕由쏀듃 (Ubuntu 22.04/24.04 쨌 Debian 12)
# ?ъ슜踰? sudo RELAY_HOST=relay.example.com bash setup-seoul-relay.sh
set -euo pipefail

RELAY_HOST="${RELAY_HOST:-${1:-}}"
if [[ -z "$RELAY_HOST" || ! "$RELAY_HOST" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  echo "?ъ슜踰? sudo RELAY_HOST=relay.example.com bash setup-seoul-relay.sh" >&2
  exit 1
fi

echo "[1/5] Caddy ?⑦궎吏 ??μ냼 ?깅줉 諛??ㅼ튂..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl gnupg
if [[ ! -f /usr/share/keyrings/caddy-stable-archive-keyring.gpg ]]; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
fi
if [[ ! -f /etc/apt/sources.list.d/caddy-stable.list ]]; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
fi
apt-get update -qq
apt-get install -y -qq caddy

echo "[2/5] /etc/caddy/Caddyfile 諛곗튂..."
cat > /etc/caddy/Caddyfile <<'EOF'
(worker) {
	reverse_proxy https://mwg-server.mwg-server.workers.dev {
		header_up Host mwg-server.mwg-server.workers.dev
		header_up -Cookie
		header_up -Authorization
	}
}

{$RELAY_HOST} {
	@match {
		method GET
		path_regexp socket ^/ws/(room/[A-Z0-9]{5}|queue)$
		header Upgrade websocket
	}
	@edge {
		method GET OPTIONS
		path /api/edge
	}
	handle @match {
		import worker
	}
	handle @edge {
		import worker
	}
	handle {
		respond 404
	}
}
EOF

echo "[3/5] systemd RELAY_HOST=${RELAY_HOST} ?섍꼍 蹂???ㅼ젙..."
mkdir -p /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/override.conf <<EOF
[Service]
Environment="RELAY_HOST=${RELAY_HOST}"
EOF

echo "[4/5] 諛⑺솕踰?80/443) 媛쒕갑 諛?Caddy ?쒖옉..."
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi
# Oracle Cloud Ubuntu ?대?吏 湲곕낯 iptables REJECT 洹쒖튃 ???if command -v iptables >/dev/null 2>&1; then
  iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT || true
  iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT || true
  if command -v netfilter-persistent >/dev/null 2>&1; then
    netfilter-persistent save || true
  fi
fi

systemctl daemon-reload
systemctl enable caddy
systemctl restart caddy

echo "[5/5] HTTPS ?먮룞 諛쒓툒 諛?/api/edge ?숈옉 ?뺤씤..."
sleep 4
curl -fsS "https://${RELAY_HOST}/api/edge" && echo ""
echo "?꾨즺! ?댁젣 濡쒖뺄 ??μ냼 server/wrangler.toml [vars]???꾨옒瑜??ｊ퀬 npx wrangler deploy ?섏꽭??"
echo "SEOUL_RELAY_ORIGIN = \"https://${RELAY_HOST}\""
