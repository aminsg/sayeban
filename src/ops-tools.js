'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const path = require('path');
const { execFile } = require('child_process');

/* --------------------------- 1. Rule Route Tracer --------------------------- */

function traceRouteForTarget(state, input = {}) {
  const rawTarget = String(input.target || input.domain || input.ip || '').trim().toLowerCase();
  const appName = String(input.app || '').trim().toLowerCase();
  const rulesCfg = state.rules || {};
  const routingMode = ['smart', 'global', 'direct'].includes(state.routingMode) ? state.routingMode : 'smart';
  const settings = state.settings || {};

  const host = rawTarget.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
  const isIp = net.isIP(host) !== 0;

  if (appName && Array.isArray(rulesCfg.appRules)) {
    const matchedApp = rulesCfg.appRules.find((r) => {
      const p = r && (r.process || r.app);
      return p && appName.includes(String(p).toLowerCase());
    });
    if (matchedApp) {
      const label = matchedApp.process || matchedApp.app;
      return {
        target: host || appName,
        app: appName,
        outbound: matchedApp.action === 'direct' ? 'direct' : (matchedApp.action === 'block' ? 'block' : 'proxy'),
        reason: `قانون برنامه «${label}» → ${matchedApp.action}`,
        ruleType: 'app_rule',
      };
    }
  }

  if (isIp && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|::1$)/.test(host)) {
    return { target: host, outbound: 'direct', reason: 'آدرس شبکه محلی/خصوصی (Private IP)', ruleType: 'private_ip' };
  }

  const matchList = (list = []) => {
    for (const entry of list) {
      const e = String(entry || '').trim().toLowerCase();
      if (!e) continue;
      if (e === host || (!isIp && host.endsWith('.' + e))) return e;
      if (isIp && e.includes('/') && host.startsWith(e.split('/')[0].split('.').slice(0, 3).join('.') + '.')) return e;
    }
    return null;
  };

  const hitBlock = matchList(rulesCfg.blockDomains);
  if (hitBlock) {
    return { target: host, outbound: 'block', reason: `مطابقت با لیست مسدودسازی: ${hitBlock}`, ruleType: 'block_list' };
  }

  if (routingMode === 'direct' && !settings.killSwitch) {
    return { target: host, outbound: 'direct', reason: 'حالت مسیریابی «مستقیم» فعال است', ruleType: 'routing_mode' };
  }

  if (routingMode === 'global' || settings.killSwitch) {
    return {
      target: host,
      outbound: state.selected || 'proxy',
      reason: settings.killSwitch ? 'Kill Switch فعال است — تمام ترافیک از تونل می‌گذرد' : 'حالت مسیریابی «جهانی» فعال است',
      ruleType: 'routing_mode',
    };
  }

  const hitProxy = matchList(rulesCfg.proxyDomains);
  if (hitProxy) {
    return { target: host, outbound: state.selected || 'proxy', reason: `مطابقت با لیست پروکسی: ${hitProxy}`, ruleType: 'proxy_list' };
  }

  const hitDirect = matchList(rulesCfg.directDomains);
  if (hitDirect) {
    return { target: host, outbound: 'direct', reason: `مطابقت با لیست مستقیم: ${hitDirect}`, ruleType: 'direct_list' };
  }

  if (rulesCfg.adBlock !== false && /(doubleclick|googlesyndication|adnxs|criteo|taboola|outbrain|yektanet)/i.test(host)) {
    return { target: host, outbound: 'block', reason: 'قانون مسدودسازی تبلیغات (AdBlock)', ruleType: 'adblock' };
  }

  if (rulesCfg.iranDirect !== false && !isIp && (host.endsWith('.ir') || /(aparat|digikala|divar|filimo|namava|varzesh3|snapp|alibaba|cafebazaar)\.(com|ir)$/i.test(host))) {
    return { target: host, outbound: 'direct', reason: 'قانون بایپس دامنه‌های ایرانی', ruleType: 'iran_direct' };
  }

  if (settings.flowRouting && settings.flowRouting.enabled) {
    const hitBulk = matchList(settings.flowRouting.bulkDomains);
    if (hitBulk) {
      return {
        target: host,
        outbound: settings.flowRouting.bulkTag || 'proxy',
        reason: `مسیریابی هوشمند جریان سنگین (Bulk): ${hitBulk}`,
        ruleType: 'flow_bulk',
      };
    }
    const hitInt = matchList(settings.flowRouting.interactiveDomains);
    if (hitInt) {
      return {
        target: host,
        outbound: settings.flowRouting.interactiveTag || 'proxy',
        reason: `مسیریابی هوشمند جریان تعاملی (Interactive): ${hitInt}`,
        ruleType: 'flow_interactive',
      };
    }
  }

  return {
    target: host,
    outbound: state.selected || 'proxy',
    reason: 'قانون پیش‌فرض (Final) — عبور از سرور فعال',
    ruleType: 'default_final',
  };
}

/* --------------------- 2. 1-Click VPS Provisioner Script --------------------- */

function generateVpsProvisionScript({
  protocol = 'vless-reality',
  serverIp = 'YOUR_SERVER_IP',
  port = 443,
  sni = 'www.microsoft.com',
  wsPath = '/sayeban-xhttp',
  label = 'Sayeban-VPS',
} = {}) {
  const safePort = Math.max(1, Math.min(65535, Number(port) || 443));
  const safeSni = /^[a-zA-Z0-9.-]+$/.test(String(sni || '')) ? String(sni) : 'www.microsoft.com';
  const safeIp = /^[a-zA-Z0-9.:-]+$/.test(String(serverIp || '')) ? String(serverIp) : 'YOUR_SERVER_IP';
  const safePath = String(wsPath || '/sayeban-xhttp').startsWith('/') ? String(wsPath || '/sayeban-xhttp').replace(/[^a-zA-Z0-9/_-]/g, '') : '/sayeban-xhttp';
  const uuid = crypto.randomUUID();
  const password = crypto.randomBytes(16).toString('base64url');
  const shortId = crypto.randomBytes(4).toString('hex');
  const safeLabel = String(label || 'Sayeban-VPS').replace(/[#\r\n]/g, '').slice(0, 40) || 'Sayeban-VPS';

  let script = '';
  let shareLink = '';

  if (protocol === 'hysteria2') {
    script = `#!/usr/bin/env bash
set -euo pipefail
# Sayeban 1-Click Hysteria2 Installer (Ubuntu/Debian)
apt-get update -y && apt-get install -y curl openssl
bash <(curl -fsSL https://get.hy2.sh/)
mkdir -p /etc/hysteria
openssl req -x509 -nodes -newkey ec:<(openssl ecparam -name prime256v1) \\
  -keyout /etc/hysteria/server.key -out /etc/hysteria/server.crt \\
  -subj "/CN=${safeSni}" -days 3650
cat >/etc/hysteria/config.yaml <<'EOF'
listen: :${safePort}
tls:
  cert: /etc/hysteria/server.crt
  key: /etc/hysteria/server.key
auth:
  type: password
  password: "${password}"
masquerade:
  type: proxy
  proxy:
    url: https://${safeSni}
    rewriteHost: true
EOF
systemctl enable --now hysteria-server.service
echo "=== Hysteria2 Ready ==="
echo "hysteria2://${password}@${safeIp}:${safePort}?sni=${safeSni}&insecure=1#${encodeURIComponent(safeLabel)}"
`;
    shareLink = `hysteria2://${password}@${safeIp}:${safePort}?sni=${safeSni}&insecure=1#${encodeURIComponent(safeLabel)}`;
  } else if (protocol === 'tuic') {
    script = `#!/usr/bin/env bash
set -euo pipefail
# Sayeban 1-Click sing-box TUIC v5 Installer (Ubuntu/Debian)
apt-get update -y && apt-get install -y curl openssl jq
bash <(curl -fsSL https://sing-box.app/install.sh)
mkdir -p /etc/sing-box
openssl req -x509 -nodes -newkey ec:<(openssl ecparam -name prime256v1) \\
  -keyout /etc/sing-box/tuic.key -out /etc/sing-box/tuic.crt \\
  -subj "/CN=${safeSni}" -days 3650
cat >/etc/sing-box/config.json <<'EOF'
{
  "log": { "level": "info" },
  "inbounds": [{
    "type": "tuic",
    "listen": "::",
    "listen_port": ${safePort},
    "users": [{ "uuid": "${uuid}", "password": "${password}" }],
    "congestion_control": "bbr",
    "tls": { "enabled": true, "alpn": ["h3"], "certificate_path": "/etc/sing-box/tuic.crt", "key_path": "/etc/sing-box/tuic.key" }
  }],
  "outbounds": [{ "type": "direct" }]
}
EOF
systemctl enable --now sing-box
echo "=== TUIC v5 Ready ==="
echo "tuic://${uuid}:${password}@${safeIp}:${safePort}?congestion_control=bbr&alpn=h3&sni=${safeSni}&allow_insecure=1#${encodeURIComponent(safeLabel)}"
`;
    shareLink = `tuic://${uuid}:${password}@${safeIp}:${safePort}?congestion_control=bbr&alpn=h3&sni=${safeSni}&allow_insecure=1#${encodeURIComponent(safeLabel)}`;
  } else if (protocol === 'vless-xhttp') {
    script = `#!/usr/bin/env bash
set -euo pipefail
# Sayeban 1-Click Xray VLESS + XHTTP Installer (Ubuntu/Debian)
apt-get update -y && apt-get install -y curl unzip openssl
bash -c "$(curl -L https://github.com/XTLS/Xray-install/raw/main/install-release.sh)" @ install
mkdir -p /usr/local/etc/xray
cat >/usr/local/etc/xray/config.json <<'EOF'
{
  "log": { "loglevel": "warning" },
  "inbounds": [{
    "listen": "0.0.0.0",
    "port": ${safePort},
    "protocol": "vless",
    "settings": { "clients": [{ "id": "${uuid}" }], "decryption": "none" },
    "streamSettings": { "network": "xhttp", "xhttpSettings": { "path": "${safePath}" } }
  }],
  "outbounds": [{ "protocol": "freedom" }]
}
EOF
systemctl enable --now xray
echo "=== VLESS XHTTP Ready ==="
echo "vless://${uuid}@${safeIp}:${safePort}?encryption=none&security=none&type=xhttp&path=${encodeURIComponent(safePath)}#${encodeURIComponent(safeLabel)}"
`;
    shareLink = `vless://${uuid}@${safeIp}:${safePort}?encryption=none&security=none&type=xhttp&path=${encodeURIComponent(safePath)}#${encodeURIComponent(safeLabel)}`;
  } else {
    // Default: VLESS Reality Vision (sing-box)
    script = `#!/usr/bin/env bash
set -euo pipefail
# Sayeban 1-Click sing-box VLESS + Reality Installer (Ubuntu/Debian)
apt-get update -y && apt-get install -y curl jq
bash <(curl -fsSL https://sing-box.app/install.sh)
KEYS=$(sing-box generate reality-keypair)
PRIV=$(echo "$KEYS" | awk '/PrivateKey/ {print $2}')
PUB=$(echo "$KEYS" | awk '/PublicKey/ {print $2}')
mkdir -p /etc/sing-box
cat >/etc/sing-box/config.json <<EOF
{
  "log": { "level": "info" },
  "inbounds": [{
    "type": "vless",
    "listen": "::",
    "listen_port": ${safePort},
    "users": [{ "uuid": "${uuid}", "flow": "xtls-rprx-vision" }],
    "tls": {
      "enabled": true,
      "server_name": "${safeSni}",
      "reality": {
        "enabled": true,
        "handshake": { "server": "${safeSni}", "server_port": 443 },
        "private_key": "$PRIV",
        "short_id": ["${shortId}"]
      }
    }
  }],
  "outbounds": [{ "type": "direct" }]
}
EOF
systemctl enable --now sing-box
echo "=== VLESS Reality Ready ==="
echo "vless://${uuid}@${safeIp}:${safePort}?encryption=none&flow=xtls-rprx-vision&security=reality&sni=${safeSni}&fp=chrome&pbk=$PUB&sid=${shortId}&type=tcp#${encodeURIComponent(safeLabel)}"
`;
    shareLink = `vless://${uuid}@${safeIp}:${safePort}?encryption=none&flow=xtls-rprx-vision&security=reality&sni=${safeSni}&fp=chrome&pbk=<PUBLIC_KEY_FROM_SERVER>&sid=${shortId}&type=tcp#${encodeURIComponent(safeLabel)}`;
  }

  return {
    protocol,
    serverIp: safeIp,
    port: safePort,
    sni: safeSni,
    uuid,
    shortId,
    script,
    shareLink,
    usageNote: 'اسکریپت را روی سرور خام Ubuntu/Debian با دسترسی root اجرا کنید و لینک خروجی را در سایه‌بان وارد نمایید.',
  };
}

/* --------------------- 3. Iran <-> Foreign Relay Scripts -------------------- */

function generateRelayScripts({
  tool = 'gost',
  iranIp = 'IRAN_SERVER_IP',
  foreignIp = 'FOREIGN_SERVER_IP',
  listenPort = 443,
  targetPort = 443,
  tunnelPort = 2333,
} = {}) {
  const safeIran = /^[a-zA-Z0-9.:-]+$/.test(String(iranIp || '')) ? String(iranIp) : 'IRAN_SERVER_IP';
  const safeForeign = /^[a-zA-Z0-9.:-]+$/.test(String(foreignIp || '')) ? String(foreignIp) : 'FOREIGN_SERVER_IP';
  const lp = Math.max(1, Math.min(65535, Number(listenPort) || 443));
  const tp = Math.max(1, Math.min(65535, Number(targetPort) || 443));
  const tup = Math.max(1, Math.min(65535, Number(tunnelPort) || 2333));
  const token = crypto.randomBytes(12).toString('hex');

  if (tool === 'rathole') {
    return {
      tool: 'rathole',
      iranLabel: 'سرور ایران (rathole server.toml)',
      foreignLabel: 'سرور خارج (rathole client.toml)',
      iranScript: `[server]
bind_addr = "0.0.0.0:${tup}"

[server.services.sayeban]
token = "${token}"
bind_addr = "0.0.0.0:${lp}"
`,
      foreignScript: `[client]
remote_addr = "${safeIran}:${tup}"

[client.services.sayeban]
token = "${token}"
local_addr = "127.0.0.1:${tp}"
`,
    };
  }

  if (tool === 'iptables') {
    return {
      tool: 'iptables',
      iranLabel: 'سرور ایران (iptables NAT Relay)',
      foreignLabel: 'سرور خارج (نیازی به تغییر ندارد)',
      iranScript: `#!/usr/bin/env bash
set -euo pipefail
sysctl -w net.ipv4.ip_forward=1
echo "net.ipv4.ip_forward=1" >/etc/sysctl.d/99-sayeban-relay.conf
iptables -t nat -A PREROUTING -p tcp --dport ${lp} -j DNAT --to-destination ${safeForeign}:${tp}
iptables -t nat -A PREROUTING -p udp --dport ${lp} -j DNAT --to-destination ${safeForeign}:${tp}
iptables -t nat -A POSTROUTING -j MASQUERADE
echo "iptables relay active: ${safeIran}:${lp} -> ${safeForeign}:${tp}"
`,
      foreignScript: `# سرور خارج روی پورت ${tp} آماده دریافت ترافیک از سرور ایران (${safeIran}) است.`,
    };
  }

  if (tool === 'sing-box') {
    return {
      tool: 'sing-box',
      iranLabel: 'سرور ایران (/etc/sing-box/config.json)',
      foreignLabel: 'سرور خارج',
      iranScript: JSON.stringify({
        log: { level: 'info' },
        inbounds: [{
          type: 'direct',
          tag: 'relay-in',
          listen: '::',
          listen_port: lp,
          override_address: safeForeign,
          override_port: tp,
        }],
        outbounds: [{ type: 'direct', tag: 'direct' }],
      }, null, 2),
      foreignScript: `# سرور خارج روی پورت ${tp} آماده دریافت ترافیک فورواردشده از ${safeIran}:${lp} است.`,
    };
  }

  return {
    tool: 'gost',
    iranLabel: 'سرور ایران (GOST Reverse Relay)',
    foreignLabel: 'سرور خارج (GOST Connector)',
    iranScript: `#!/usr/bin/env bash
# اجرا روی سرور ایران (${safeIran})
# دانلود GOST v3 از https://github.com/go-gost/gost/releases
gost -L "rtcp://:${lp}/127.0.0.1:${tp}" -L "relay+tls://:${tup}"
`,
    foreignScript: `#!/usr/bin/env bash
# اجرا روی سرور خارج (${safeForeign})
gost -F "relay+tls://${safeIran}:${tup}" -L "tcp://:${tp}"
`,
  };
}

/* --------------------- 4. LAN Gateway Device Monitor ------------------------ */

function parseArpTable(text = '') {
  const devices = [];
  const seen = new Set();
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    // Linux: "192.168.1.12 dev eth0 lladdr aa:bb:cc:dd:ee:ff REACHABLE"
    let m = line.match(/^(\d+\.\d+\.\d+\.\d+)\s+.*?(?:lladdr\s+)?([0-9a-f]{2}(?::[0-9a-f]{2}){5})/i);
    if (!m) {
      // Windows/macOS: "  192.168.1.12   aa-bb-cc-dd-ee-ff   dynamic"
      m = line.match(/(\d+\.\d+\.\d+\.\d+)\s+.*?([0-9a-f]{2}(?:-[0-9a-f]{2}){5})/i);
    }
    if (!m) continue;
    const ip = m[1];
    const mac = m[2].replace(/-/g, ':').toLowerCase();
    if (seen.has(ip) || /^224\.|^239\.|^255\./.test(ip) || mac === 'ff:ff:ff:ff:ff:ff') continue;
    seen.add(ip);
    const state = /REACHABLE/i.test(line) ? 'reachable' : (/STALE/i.test(line) ? 'stale' : 'seen');
    devices.push({ ip, mac, state });
  }
  return devices;
}

function getLanDevices(blockedIps = [], activeConnections = []) {
  return new Promise((resolve) => {
    const blockedSet = new Set((Array.isArray(blockedIps) ? blockedIps : []).map((x) => String(x).trim()));
    const connCounts = {};
    for (const c of (activeConnections || [])) {
      const src = String(c.source || c.sourceIp || '').split(':')[0].trim();
      if (src && net.isIP(src)) connCounts[src] = (connCounts[src] || 0) + 1;
    }

    const cmd = process.platform === 'linux' ? 'ip' : 'arp';
    const args = process.platform === 'linux' ? ['neigh', 'show'] : ['-a'];
    execFile(cmd, args, { timeout: 2500 }, (err, stdout) => {
      const parsed = err ? [] : parseArpTable(stdout);
      const byIp = new Map(parsed.map((d) => [d.ip, d]));
      for (const ip of Object.keys(connCounts)) {
        if (!byIp.has(ip)) byIp.set(ip, { ip, mac: '—', state: 'active' });
      }
      const list = Array.from(byIp.values()).map((d) => ({
        ...d,
        activeConnections: connCounts[d.ip] || 0,
        blocked: blockedSet.has(d.ip),
      })).sort((a, b) => b.activeConnections - a.activeConnections);
      resolve({ devices: list, blockedIps: Array.from(blockedSet) });
    });
  });
}

/* --------------------- 5. AES-256-GCM Encrypted Vault ----------------------- */

function vaultFilePath(dataDir) {
  return path.join(dataDir, 'vault.enc.json');
}

function deriveVaultKey(password, salt) {
  return crypto.scryptSync(String(password || ''), salt, 32, { N: 16384, r: 8, p: 1 });
}

function getVaultStatus(dataDir) {
  const file = vaultFilePath(dataDir);
  if (!fs.existsSync(file)) return { locked: false, hasVault: false, lockedAt: null };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { locked: true, hasVault: true, lockedAt: raw.lockedAt || null, nodeCount: raw.nodeCount || 0 };
  } catch {
    return { locked: true, hasVault: true, lockedAt: null };
  }
}

function lockVault(dataDir, store, password) {
  const pw = String(password || '');
  if (pw.length < 4) throw new Error('رمز گاوصندوق باید حداقل ۴ کاراکتر باشد');
  const st = store.get();
  const payload = {
    nodes: st.nodes || [],
    subscriptions: st.subscriptions || [],
    rules: st.rules || {},
  };
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveVaultKey(pw, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = {
    v: 1,
    alg: 'aes-256-gcm-scrypt',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
    nodeCount: payload.nodes.length,
    lockedAt: Date.now(),
  };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(vaultFilePath(dataDir), JSON.stringify(envelope, null, 2), { mode: 0o600 });
  store.update((s) => {
    s.nodes = [];
    s.subscriptions = [];
    s.selected = 'auto';
  });
  return { locked: true, nodeCount: envelope.nodeCount, lockedAt: envelope.lockedAt };
}

function unlockVault(dataDir, store, password) {
  const file = vaultFilePath(dataDir);
  if (!fs.existsSync(file)) throw new Error('گاوصندوق قفل‌شده‌ای پیدا نشد');
  const envelope = JSON.parse(fs.readFileSync(file, 'utf8'));
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const enc = Buffer.from(envelope.data, 'base64');
  const key = deriveVaultKey(String(password || ''), salt);
  let decrypted = '';
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    decrypted = decipher.update(enc, undefined, 'utf8') + decipher.final('utf8');
  } catch {
    throw new Error('رمز گاوصندوق اشتباه است');
  }
  const payload = JSON.parse(decrypted);
  store.update((s) => {
    s.nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    s.subscriptions = Array.isArray(payload.subscriptions) ? payload.subscriptions : [];
    if (payload.rules && typeof payload.rules === 'object') s.rules = payload.rules;
  });
  try { fs.unlinkSync(file); } catch {}
  return { unlocked: true, nodeCount: (payload.nodes || []).length };
}

/* --------------------- 6. Safe WebHook Notifier ----------------------------- */

function isBlockedWebhookHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h || h === 'localhost' || h === '::1') return true;
  if (/^(127\.|10\.|169\.254\.|192\.168\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(h)) return true;
  return false;
}

function sendWebhookNotification(urlStr, payload = {}, { allowLocalTest = false, timeoutMs = 4500 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(String(urlStr || '').trim());
    } catch {
      return reject(new Error('آدرس WebHook نامعتبر است'));
    }
    if (!['https:', 'http:'].includes(u.protocol)) {
      return reject(new Error('فقط پروتکل HTTP/HTTPS برای WebHook مجاز است'));
    }
    if (!allowLocalTest && isBlockedWebhookHost(u.hostname)) {
      return reject(new Error('ارسال WebHook به آدرس‌های شبکه داخلی/لوپ‌بک مجاز نیست'));
    }
    const body = JSON.stringify({
      source: 'sayeban',
      timestamp: new Date().toISOString(),
      ...payload,
    });
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: timeoutMs,
    }, (res) => {
      res.resume();
      res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, statusCode: res.statusCode }));
    });
    req.on('timeout', () => req.destroy(new Error('Webhook timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = {
  traceRouteForTarget,
  generateVpsProvisionScript,
  generateRelayScripts,
  parseArpTable,
  getLanDevices,
  getVaultStatus,
  lockVault,
  unlockVault,
  sendWebhookNotification,
  isBlockedWebhookHost,
};
