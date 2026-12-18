(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const PROTOCOLS = [
    { value: 'vless', label: 'VLESS' },
    { value: 'vmess', label: 'VMess' },
    { value: 'trojan', label: 'Trojan' },
    { value: 'shadowsocks', label: 'Shadowsocks (SS)' },
    { value: 'hysteria2', label: 'Hysteria2' },
    { value: 'tuic', label: 'TUIC' },
    { value: 'anytls', label: 'AnyTLS' },
    { value: 'wireguard', label: 'WireGuard' },
    { value: 'socks', label: 'SOCKS5' },
    { value: 'http', label: 'HTTP / HTTPS' },
  ];

  const FINGERPRINTS = ['chrome', 'firefox', 'edge', 'safari', '360', 'qq', 'ios', 'android', 'random', 'randomized', 'unsafe'];
  const SS_METHODS = [
    '2022-blake3-aes-128-gcm', '2022-blake3-aes-256-gcm', '2022-blake3-chacha20-poly1305',
    'aes-256-gcm', 'aes-128-gcm', 'chacha20-ietf-poly1305', 'none',
  ];

  function extractDraft(node) {
    const isNew = !node;
    const n = node || {
      name: '',
      protocol: 'vless',
      host: '',
      port: 443,
      detourNodeId: '',
      fragment: null,
      mux: null,
      outbound: {
        type: 'vless',
        server: '',
        server_port: 443,
        uuid: '',
        tls: { enabled: true, server_name: '', utls: { enabled: true, fingerprint: 'chrome' } },
      },
    };
    const ob = JSON.parse(JSON.stringify(n.outbound || {}));
    const proto = String(n.protocol || ob.type || 'vless').toLowerCase();
    const tr = ob.transport || {};
    const tls = ob.tls || {};
    const reality = tls.reality || {};
    const security = tls.enabled ? (reality.enabled ? 'reality' : 'tls') : 'none';
    const netType = tr.type === 'http' ? 'h2' : (tr.type || 'tcp');
    const netHost = (tr.headers && tr.headers.Host) || (Array.isArray(tr.host) ? tr.host.join(',') : tr.host) || '';
    const netPath = tr.path || tr.service_name || '';

    return {
      isNew,
      id: n.id || null,
      name: n.name || '',
      protocol: proto,
      host: n.host || ob.server || '',
      port: Number(n.port || ob.server_port || 443),
      uuid: ob.uuid || '',
      password: ob.password || '',
      username: ob.username || '',
      method: ob.method || ob.security || 'auto',
      alterId: Number(ob.alter_id || 0),
      flow: ob.flow || '',
      wgPriv: ob.private_key || '',
      wgPub: ob.peer_public_key || '',
      wgAddr: Array.isArray(ob.local_address) ? ob.local_address.join(',') : '172.16.0.2/32',
      wgMtu: Number(ob.mtu || 1280),
      wgReserved: Array.isArray(ob.reserved) ? ob.reserved.join(',') : '',
      obfsType: (ob.obfs && ob.obfs.type) || '',
      obfsPass: (ob.obfs && ob.obfs.password) || '',
      cc: ob.congestion_control || 'bbr',
      network: netType,
      wsPath: netPath,
      wsHost: netHost,
      security,
      sni: tls.server_name || '',
      fp: (tls.utls && tls.utls.fingerprint) || 'chrome',
      alpn: Array.isArray(tls.alpn) ? tls.alpn.join(',') : '',
      insecure: Boolean(tls.insecure),
      pbk: reality.public_key || '',
      sid: reality.short_id || '',
      detourNodeId: n.detourNodeId || '',
      fragEnabled: Boolean(n.fragment && n.fragment.enabled),
      fragDelay: (n.fragment && n.fragment.fallbackDelay) || '200ms',
      recordFrag: Boolean(n.fragment && n.fragment.recordFragment),
      muxEnabled: Boolean(n.mux && n.mux.enabled),
      muxProtocol: (n.mux && n.mux.protocol) || 'h2mux',
      cipherSuites: (n.pattng && Array.isArray(n.pattng.cipherSuites)) ? n.pattng.cipherSuites.join(':') : '',
      finalMask: (n.pattng && n.pattng.finalMask) ? (typeof n.pattng.finalMask === 'string' ? n.pattng.finalMask : JSON.stringify(n.pattng.finalMask)) : '',
      echConfig: (n.pattng && n.pattng.echConfig) || '',
      rawOutbound: ob,
    };
  }

  function buildPayloadFromDraft(d) {
    const p = d.protocol;
    const ob = {
      type: p,
      server: String(d.host || '').trim(),
      server_port: Number(d.port),
    };

    if (p === 'vless') {
      ob.uuid = String(d.uuid || '').trim();
      if (d.flow) ob.flow = String(d.flow).trim();
    } else if (p === 'vmess') {
      ob.uuid = String(d.uuid || '').trim();
      ob.security = d.method || 'auto';
      ob.alter_id = Number(d.alterId || 0) || 0;
    } else if (p === 'trojan' || p === 'anytls') {
      ob.password = String(d.password || '');
    } else if (p === 'shadowsocks') {
      ob.method = d.method || 'aes-256-gcm';
      ob.password = String(d.password || '');
    } else if (p === 'hysteria2') {
      ob.password = String(d.password || '');
      if (d.obfsType) ob.obfs = { type: d.obfsType, password: d.obfsPass || '' };
    } else if (p === 'tuic') {
      ob.uuid = String(d.uuid || '').trim();
      ob.password = String(d.password || '');
      if (d.cc) ob.congestion_control = d.cc;
    } else if (p === 'wireguard') {
      ob.private_key = String(d.wgPriv || '').trim();
      ob.peer_public_key = String(d.wgPub || '').trim();
      ob.local_address = String(d.wgAddr || '172.16.0.2/32').split(',').map((x) => x.trim()).filter(Boolean);
      ob.mtu = Number(d.wgMtu) || 1280;
      const resArr = String(d.wgReserved || '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 0 && n <= 255);
      if (resArr.length) ob.reserved = resArr;
    } else if (p === 'socks' || p === 'http') {
      if (p === 'socks') ob.version = '5';
      if (d.username) ob.username = d.username;
      if (d.password) ob.password = d.password;
    }

    if (['vless', 'vmess', 'trojan'].includes(p) && d.network && d.network !== 'tcp') {
      if (d.network === 'ws') {
        ob.transport = { type: 'ws', path: d.wsPath || '/' };
        if (d.wsHost) ob.transport.headers = { Host: d.wsHost };
      } else if (d.network === 'grpc') {
        ob.transport = { type: 'grpc', service_name: d.wsPath || '' };
      } else if (d.network === 'httpupgrade') {
        ob.transport = { type: 'httpupgrade', path: d.wsPath || '/', ...(d.wsHost ? { host: d.wsHost } : {}) };
      } else if (d.network === 'h2') {
        ob.transport = {
          type: 'http',
          path: d.wsPath || '/',
          ...(d.wsHost ? { host: d.wsHost.split(',').map((x) => x.trim()).filter(Boolean) } : {}),
        };
      }
    }

    const supportsTls = !['wireguard', 'socks', 'shadowsocks'].includes(p);
    if (supportsTls && (d.security === 'tls' || d.security === 'reality' || ['trojan', 'hysteria2', 'tuic', 'anytls'].includes(p))) {
      const tlsObj = {
        enabled: true,
        server_name: String(d.sni || d.host || '').trim(),
        insecure: Boolean(d.insecure),
      };
      if (d.alpn) {
        tlsObj.alpn = String(d.alpn).split(',').map((x) => x.trim()).filter(Boolean);
      }
      if (d.fp === 'unsafe') {
        tlsObj.utls = { enabled: false, fingerprint: 'unsafe' };
      } else if (d.fp || d.security === 'reality') {
        tlsObj.utls = { enabled: true, fingerprint: d.fp || 'chrome' };
      }
      if (d.security === 'reality') {
        tlsObj.reality = {
          enabled: true,
          public_key: String(d.pbk || '').trim(),
          short_id: String(d.sid || '').trim(),
        };
      }
      ob.tls = tlsObj;
    }

    const cipherArr = String(d.cipherSuites || '').split(/[:,;\s]+/).map((x) => x.trim()).filter(Boolean);
    let parsedFm = null;
    if (String(d.finalMask || '').trim()) {
      try { parsedFm = JSON.parse(String(d.finalMask).trim()); } catch { parsedFm = { raw: String(d.finalMask).trim() }; }
    }
    const hasPattng = d.fp === 'unsafe' || cipherArr.length || parsedFm || String(d.echConfig || '').trim();
    const pattng = hasPattng ? {
      ...(d.fp === 'unsafe' ? { unsafeFingerprint: true } : {}),
      ...(cipherArr.length ? { cipherSuites: cipherArr } : {}),
      ...(parsedFm ? { finalMask: parsedFm } : {}),
      ...(String(d.echConfig || '').trim() ? { echConfig: String(d.echConfig).trim() } : {}),
    } : null;

    return {
      name: String(d.name || '').trim() || `${p.toUpperCase()} ${ob.server}:${ob.server_port}`,
      protocol: p,
      host: ob.server,
      port: ob.server_port,
      outbound: ob,
      detourNodeId: d.detourNodeId || '',
      fragment: d.fragEnabled ? { enabled: true, fallbackDelay: String(d.fragDelay || '200ms'), recordFragment: Boolean(d.recordFrag) } : null,
      mux: d.muxEnabled ? { enabled: true, protocol: d.muxProtocol || 'h2mux', max_connections: 4 } : null,
      ...(pattng ? { pattng } : {}),
    };
  }

  function open({ node = null, nodes = [], hasWarp = false, hasTor = false, hasPsiphon = false, onSave, onClose }) {
    const t = (k) => (window.SayebanI18n ? window.SayebanI18n.t(k) : k);
    let draft = extractDraft(node);
    let activeTab = 'basic';

    const root = document.getElementById('modal-root');
    if (!root) return;

    function readFieldsFromDom() {
      const val = (id) => {
        const el = root.querySelector(`#ed-${id}`);
        return el ? el.value : undefined;
      };
      const chk = (id) => {
        const el = root.querySelector(`#ed-${id}`);
        return el ? el.checked : undefined;
      };
      if (val('name') !== undefined) draft.name = val('name');
      if (val('protocol') !== undefined) draft.protocol = val('protocol');
      if (val('host') !== undefined) draft.host = val('host');
      if (val('port') !== undefined) draft.port = Number(val('port') || 443);
      if (val('uuid') !== undefined) draft.uuid = val('uuid');
      if (val('password') !== undefined) draft.password = val('password');
      if (val('username') !== undefined) draft.username = val('username');
      if (val('method') !== undefined) draft.method = val('method');
      if (val('alterId') !== undefined) draft.alterId = Number(val('alterId') || 0);
      if (val('flow') !== undefined) draft.flow = val('flow');
      if (val('wgPriv') !== undefined) draft.wgPriv = val('wgPriv');
      if (val('wgPub') !== undefined) draft.wgPub = val('wgPub');
      if (val('wgAddr') !== undefined) draft.wgAddr = val('wgAddr');
      if (val('wgMtu') !== undefined) draft.wgMtu = Number(val('wgMtu') || 1280);
      if (val('wgReserved') !== undefined) draft.wgReserved = val('wgReserved');
      if (val('obfsType') !== undefined) draft.obfsType = val('obfsType');
      if (val('obfsPass') !== undefined) draft.obfsPass = val('obfsPass');
      if (val('cc') !== undefined) draft.cc = val('cc');
      if (val('network') !== undefined) draft.network = val('network');
      if (val('wsPath') !== undefined) draft.wsPath = val('wsPath');
      if (val('wsHost') !== undefined) draft.wsHost = val('wsHost');
      if (val('security') !== undefined) draft.security = val('security');
      if (val('sni') !== undefined) draft.sni = val('sni');
      if (val('fp') !== undefined) draft.fp = val('fp');
      if (val('alpn') !== undefined) draft.alpn = val('alpn');
      if (chk('insecure') !== undefined) draft.insecure = chk('insecure');
      if (val('pbk') !== undefined) draft.pbk = val('pbk');
      if (val('sid') !== undefined) draft.sid = val('sid');
      if (val('detour') !== undefined) draft.detourNodeId = val('detour');
      if (chk('fragEnabled') !== undefined) draft.fragEnabled = chk('fragEnabled');
      if (val('fragDelay') !== undefined) draft.fragDelay = val('fragDelay');
      if (chk('recordFrag') !== undefined) draft.recordFrag = chk('recordFrag');
      if (chk('muxEnabled') !== undefined) draft.muxEnabled = chk('muxEnabled');
      if (val('muxProtocol') !== undefined) draft.muxProtocol = val('muxProtocol');
      if (val('cipherSuites') !== undefined) draft.cipherSuites = val('cipherSuites');
      if (val('finalMask') !== undefined) draft.finalMask = val('finalMask');
      if (val('echConfig') !== undefined) draft.echConfig = val('echConfig');
    }

    function render() {
      const p = draft.protocol;
      const otherNodes = (nodes || []).filter((x) => x.id !== draft.id);
      const previewJson = JSON.stringify(buildPayloadFromDraft(draft).outbound, null, 2);

      let tabBody = '';
      if (activeTab === 'basic') {
        tabBody = `
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('editor.remark'))}</span>
              <input class="input" id="ed-name" value="${esc(draft.name)}" placeholder="Germany · VLESS Reality">
            </label>
            <label class="field">
              <span>${esc(t('editor.protocol'))}</span>
              <select class="input" id="ed-protocol">
                ${PROTOCOLS.map((pr) => `<option value="${pr.value}" ${pr.value === p ? 'selected' : ''}>${esc(pr.label)}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>${esc(t('editor.host'))}</span>
              <input class="input ltr" id="ed-host" value="${esc(draft.host)}" placeholder="server.example.com">
            </label>
            <label class="field">
              <span>${esc(t('editor.port'))}</span>
              <input class="input ltr" id="ed-port" type="number" min="1" max="65535" value="${esc(draft.port)}">
            </label>
            ${['vless', 'vmess', 'tuic'].includes(p) ? `
              <label class="field ed-span2">
                <span>${esc(t('editor.uuid'))}</span>
                <input class="input ltr" id="ed-uuid" value="${esc(draft.uuid)}" placeholder="11111111-2222-3333-4444-555555555555">
              </label>` : ''}
            ${p === 'vless' ? `
              <label class="field">
                <span>${esc(t('editor.flow'))}</span>
                <select class="input ltr" id="ed-flow">
                  <option value="" ${!draft.flow ? 'selected' : ''}>(none)</option>
                  <option value="xtls-rprx-vision" ${draft.flow === 'xtls-rprx-vision' ? 'selected' : ''}>xtls-rprx-vision</option>
                </select>
              </label>` : ''}
            ${p === 'vmess' ? `
              <label class="field">
                <span>${esc(t('editor.method'))}</span>
                <select class="input ltr" id="ed-method">
                  ${['auto', 'aes-128-gcm', 'chacha20-poly1305', 'none', 'zero'].map((m) => `<option value="${m}" ${m === draft.method ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                <span>${esc(t('editor.alterId'))}</span>
                <input class="input ltr" id="ed-alterId" type="number" min="0" value="${esc(draft.alterId)}">
              </label>` : ''}
            ${['trojan', 'shadowsocks', 'hysteria2', 'tuic', 'anytls', 'socks', 'http'].includes(p) ? `
              <label class="field ${p === 'trojan' || p === 'anytls' ? 'ed-span2' : ''}">
                <span>${esc(t('editor.password'))}</span>
                <input class="input ltr" id="ed-password" value="${esc(draft.password)}">
              </label>` : ''}
            ${['socks', 'http'].includes(p) ? `
              <label class="field">
                <span>${esc(t('editor.username'))}</span>
                <input class="input ltr" id="ed-username" value="${esc(draft.username)}">
              </label>` : ''}
            ${p === 'shadowsocks' ? `
              <label class="field">
                <span>${esc(t('editor.method'))}</span>
                <select class="input ltr" id="ed-method">
                  ${SS_METHODS.map((m) => `<option value="${m}" ${m === draft.method ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
              </label>` : ''}
            ${p === 'hysteria2' ? `
              <label class="field">
                <span>${esc(t('editor.obfsType'))}</span>
                <select class="input ltr" id="ed-obfsType">
                  <option value="" ${!draft.obfsType ? 'selected' : ''}>none</option>
                  <option value="salamander" ${draft.obfsType === 'salamander' ? 'selected' : ''}>salamander</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(t('editor.obfsPass'))}</span>
                <input class="input ltr" id="ed-obfsPass" value="${esc(draft.obfsPass)}">
              </label>` : ''}
            ${p === 'tuic' ? `
              <label class="field">
                <span>${esc(t('editor.cc'))}</span>
                <select class="input ltr" id="ed-cc">
                  ${['bbr', 'cubic', 'new_reno'].map((c) => `<option value="${c}" ${c === draft.cc ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
              </label>` : ''}
            ${p === 'wireguard' ? `
              <label class="field ed-span2">
                <span>${esc(t('editor.wgPriv'))}</span>
                <input class="input ltr" id="ed-wgPriv" value="${esc(draft.wgPriv)}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('editor.wgPub'))}</span>
                <input class="input ltr" id="ed-wgPub" value="${esc(draft.wgPub)}">
              </label>
              <label class="field">
                <span>${esc(t('editor.wgAddr'))}</span>
                <input class="input ltr" id="ed-wgAddr" value="${esc(draft.wgAddr)}">
              </label>
              <label class="field">
                <span>${esc(t('editor.wgMtu'))}</span>
                <input class="input ltr" id="ed-wgMtu" type="number" value="${esc(draft.wgMtu)}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('editor.wgReserved'))}</span>
                <input class="input ltr" id="ed-wgReserved" value="${esc(draft.wgReserved)}" placeholder="12,34,56">
              </label>` : ''}
          </div>
        `;
      } else if (activeTab === 'transport') {
        tabBody = `
          <div class="ed-grid">
            <label class="field ed-span2">
              <span>${esc(t('editor.network'))}</span>
              <select class="input ltr" id="ed-network" ${!['vless', 'vmess', 'trojan'].includes(p) ? 'disabled' : ''}>
                ${['tcp', 'ws', 'grpc', 'httpupgrade', 'h2'].map((net) => `<option value="${net}" ${net === draft.network ? 'selected' : ''}>${net.toUpperCase()}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>${esc(t('editor.wsPath'))}</span>
              <input class="input ltr" id="ed-wsPath" value="${esc(draft.wsPath)}" placeholder="/ws or grpcService">
            </label>
            <label class="field">
              <span>${esc(t('editor.wsHost'))}</span>
              <input class="input ltr" id="ed-wsHost" value="${esc(draft.wsHost)}" placeholder="cdn.example.com">
            </label>
          </div>
        `;
      } else if (activeTab === 'security') {
        tabBody = `
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('editor.security'))}</span>
              <select class="input ltr" id="ed-security">
                <option value="none" ${draft.security === 'none' ? 'selected' : ''}>None</option>
                <option value="tls" ${draft.security === 'tls' ? 'selected' : ''}>TLS</option>
                <option value="reality" ${draft.security === 'reality' ? 'selected' : ''}>REALITY</option>
              </select>
            </label>
            <label class="field">
              <span>${esc(t('editor.sni'))}</span>
              <input class="input ltr" id="ed-sni" value="${esc(draft.sni)}" placeholder="example.com">
            </label>
            <label class="field">
              <span>${esc(t('editor.fp'))}</span>
              <select class="input ltr" id="ed-fp">
                ${FINGERPRINTS.map((fp) => `<option value="${fp}" ${fp === draft.fp ? 'selected' : ''}>${fp}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>${esc(t('editor.alpn'))}</span>
              <input class="input ltr" id="ed-alpn" value="${esc(draft.alpn)}" placeholder="h2,http/1.1">
            </label>
            ${draft.security === 'reality' ? `
              <label class="field ed-span2">
                <span>${esc(t('editor.pbk'))}</span>
                <input class="input ltr" id="ed-pbk" value="${esc(draft.pbk)}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('editor.sid'))}</span>
                <input class="input ltr" id="ed-sid" value="${esc(draft.sid)}">
              </label>` : ''}
            <label class="check-row ed-span2">
              <input type="checkbox" id="ed-insecure" ${draft.insecure ? 'checked' : ''}>
              <span>${esc(t('editor.insecure'))}</span>
            </label>
            <label class="field ed-span2">
              <span>${esc(t('editor.cipherSuites'))}</span>
              <input class="input ltr" id="ed-cipherSuites" value="${esc(draft.cipherSuites || '')}" placeholder="TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256:TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('editor.finalMask'))}</span>
              <input class="input ltr" id="ed-finalMask" value="${esc(draft.finalMask || '')}" placeholder='{"type":"fragment","packets":"tlshello"}'>
            </label>
            <label class="field ed-span2">
              <span>${esc(t('editor.echConfig'))}</span>
              <input class="input ltr" id="ed-echConfig" value="${esc(draft.echConfig || '')}" placeholder="cloudflare-ech.com / base64">
            </label>
          </div>
        `;
      } else if (activeTab === 'chain') {
        tabBody = `
          <div class="ed-grid">
            <label class="field ed-span2">
              <span>${esc(t('editor.detour'))}</span>
              <select class="input" id="ed-detour">
                <option value="" ${!draft.detourNodeId ? 'selected' : ''}>${esc(t('editor.detourNone'))}</option>
                ${hasWarp ? `<option value="warp" ${draft.detourNodeId === 'warp' ? 'selected' : ''}>${esc(t('editor.detourWarp'))}</option>` : ''}
                ${hasTor ? `<option value="tor" ${draft.detourNodeId === 'tor' ? 'selected' : ''}>${esc(t('editor.detourTor'))}</option>` : ''}
                <option value="psiphon" ${draft.detourNodeId === 'psiphon' ? 'selected' : ''}>${esc(t('editor.detourPsiphon'))}</option>
                ${otherNodes.map((o) => `<option value="${esc(o.id)}" ${draft.detourNodeId === o.id ? 'selected' : ''}>${esc(o.name)} (${esc(o.protocol)})</option>`).join('')}
              </select>
            </label>
            <label class="check-row ed-span2">
              <input type="checkbox" id="ed-fragEnabled" ${draft.fragEnabled ? 'checked' : ''}>
              <span>${esc(t('editor.fragOverride'))}</span>
            </label>
            <label class="field">
              <span>${esc(t('editor.fragDelay'))}</span>
              <input class="input ltr" id="ed-fragDelay" value="${esc(draft.fragDelay || '200ms')}" placeholder="200ms">
            </label>
            <label class="check-row" style="margin-top:18px">
              <input type="checkbox" id="ed-recordFrag" ${draft.recordFrag ? 'checked' : ''}>
              <span>${esc(t('editor.recordFrag'))}</span>
            </label>
            <label class="check-row ed-span2">
              <input type="checkbox" id="ed-muxEnabled" ${draft.muxEnabled ? 'checked' : ''}>
              <span>${esc(t('editor.muxOverride'))}</span>
            </label>
            <label class="field">
              <span>Mux Protocol</span>
              <select class="input ltr" id="ed-muxProtocol">
                ${['h2mux', 'smux', 'yamux'].map((m) => `<option value="${m}" ${m === draft.muxProtocol ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </label>
          </div>
        `;
      } else {
        tabBody = `
          <div class="ed-json-wrap">
            <label class="field">
              <span>${esc(t('editor.rawJsonLabel'))}</span>
              <textarea class="input ltr ed-json-area" id="ed-raw-json" rows="13">${esc(previewJson)}</textarea>
            </label>
            <div class="ed-json-actions">
              <button type="button" class="btn ghost small" id="ed-apply-json">${esc(t('editor.applyJson'))}</button>
            </div>
          </div>
        `;
      }

      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="ed-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(draft.isNew ? t('editor.createTitle') : t('editor.editTitle'))}</h3>
              <button type="button" class="icon-btn" id="ed-close" aria-label="Close">✕</button>
            </div>
            <div class="ed-tabs">
              ${[
                ['basic', t('editor.tabBasic')],
                ['transport', t('editor.tabTransport')],
                ['security', t('editor.tabSecurity')],
                ['chain', t('editor.tabChain')],
                ['json', t('editor.tabJson')],
              ].map(([id, label]) => `<button type="button" class="ed-tab ${activeTab === id ? 'is-active' : ''}" data-ed-tab="${id}">${esc(label)}</button>`).join('')}
            </div>
            <div class="modal-body">${tabBody}</div>
            <div class="modal-foot">
              <div class="ed-error" id="ed-err"></div>
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="ed-cancel">${esc(t('editor.cancelBtn'))}</button>
                <button type="button" class="btn primary" id="ed-save">${esc(t('editor.saveBtn'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#ed-close')?.addEventListener('click', close);
      root.querySelector('#ed-cancel')?.addEventListener('click', close);
      root.querySelector('#ed-backdrop')?.addEventListener('click', (e) => {
        if (e.target.id === 'ed-backdrop') close();
      });
      root.querySelector('#ed-protocol')?.addEventListener('change', () => {
        readFieldsFromDom();
        render();
      });
      root.querySelector('#ed-security')?.addEventListener('change', () => {
        readFieldsFromDom();
        render();
      });
      root.querySelectorAll('[data-ed-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          readFieldsFromDom();
          activeTab = btn.dataset.edTab;
          render();
        });
      });
      root.querySelector('#ed-apply-json')?.addEventListener('click', () => {
        try {
          const parsed = JSON.parse(root.querySelector('#ed-raw-json').value);
          draft = extractDraft({
            id: draft.id,
            name: draft.name,
            protocol: parsed.type || draft.protocol,
            host: parsed.server || draft.host,
            port: parsed.server_port || draft.port,
            detourNodeId: draft.detourNodeId,
            fragment: draft.fragEnabled ? { enabled: true } : null,
            mux: draft.muxEnabled ? { enabled: true, protocol: draft.muxProtocol } : null,
            outbound: parsed,
          });
          activeTab = 'basic';
          render();
        } catch (err) {
          const errEl = root.querySelector('#ed-err');
          if (errEl) errEl.textContent = err.message;
        }
      });
      root.querySelector('#ed-save')?.addEventListener('click', async () => {
        const errEl = root.querySelector('#ed-err');
        const saveBtn = root.querySelector('#ed-save');
        try {
          let payload;
          if (activeTab === 'json') {
            const parsed = JSON.parse(root.querySelector('#ed-raw-json').value);
            payload = {
              name: draft.name || `${(parsed.type || 'NODE').toUpperCase()} ${parsed.server}:${parsed.server_port}`,
              protocol: parsed.type || draft.protocol,
              host: parsed.server,
              port: Number(parsed.server_port),
              outbound: parsed,
              detourNodeId: draft.detourNodeId,
              fragment: draft.fragEnabled ? { enabled: true, fallbackDelay: String(draft.fragDelay || '200ms'), recordFragment: Boolean(draft.recordFrag) } : null,
              mux: draft.muxEnabled ? { enabled: true, protocol: draft.muxProtocol || 'h2mux', max_connections: 4 } : null,
            };
          } else {
            readFieldsFromDom();
            payload = buildPayloadFromDraft(draft);
          }
          if (saveBtn) saveBtn.disabled = true;
          await onSave(payload, draft.id);
          close();
        } catch (err) {
          if (errEl) errEl.textContent = err && err.message ? err.message : String(err);
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }

    function close() {
      root.hidden = true;
      root.innerHTML = '';
      if (onClose) onClose();
    }

    render();
  }

  window.SayebanEditor = { open };
})();
