package ir.sayeban.vpn.tools

import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID

data class SayebanCloudThemePalette(
    val id: String,
    val bg: String,
    val card: String,
    val accent: String,
    val text: String,
    val muted: String
)

data class SayebanFragmentConfig(
    val packets: String = "tlshello",
    val length: String = "100-200",
    val interval: String = "10-20"
)

data class SayebanCloudPanelBundle(
    val workerName: String,
    val workerHost: String,
    val uuid: String,
    val trojanPassword: String,
    val adminToken: String,
    val panelPath: String,
    val wsPath: String,
    val trojanPath: String,
    val subPath: String,
    val panelUrl: String,
    val subscriptionUrl: String,
    val subBase64Url: String = "",
    val subSingboxUrl: String,
    val subClashUrl: String,
    val subFragmentUrl: String = "",
    val subWireguardUrl: String = "",
    val healthUrl: String = "",
    val proxyIp: String,
    val proxyIps: List<String> = emptyList(),
    val cleanIps: List<String>,
    val ports: List<Int>,
    val utlsFp: String = "chrome",
    val alpn: String = "http/1.1",
    val fragment: SayebanFragmentConfig = SayebanFragmentConfig(),
    val egressLabel: String = "",
    val enableVless: Boolean,
    val enableTrojan: Boolean,
    val script: String,
    val vlessLink: String,
    val trojanLink: String,
    val vlessNode: NodeItem?,
    val trojanNode: NodeItem?,
    val stepsFa: List<String>,
    val stepsEn: List<String>,
    val deployed: Boolean = false,
    val kvBound: Boolean = false,
    val error: String = ""
)

data class CloudPanelDeployRequest(
    val accountId: String,
    val apiToken: String,
    val workerName: String = "sayeban-cloud-edge",
    val workerHost: String = "",
    val cleanIps: List<String> = emptyList(),
    val proxyIp: String = "",
    val proxyIps: List<String> = emptyList(),
    val themeId: String = "midnight-teal",
    val utlsFp: String = "chrome",
    val alpn: String = "http/1.1",
    val fragment: SayebanFragmentConfig = SayebanFragmentConfig(),
    val egressLabel: String = "",
    val enableVless: Boolean = true,
    val enableTrojan: Boolean = true,
    val enableCoverPage: Boolean = true,
    val enableKv: Boolean = true,
    val fragmentHint: Boolean = true,
    val ports: List<Int> = listOf(443, 2053, 8443),
    val defaultLang: String = "fa",
    val importNodes: Boolean = true
)

data class CloudPanelVerifyResult(
    val ok: Boolean,
    val subdomain: String = "",
    val error: String = ""
)

data class CloudPanelHealthResult(
    val ok: Boolean,
    val status: Int = 0,
    val rttMs: Long = 0L,
    val colo: String = "",
    val kvBound: Boolean = false,
    val usersCount: Int = 0,
    val error: String = ""
)

data class CloudPanelPushResult(
    val ok: Boolean,
    val error: String = ""
)

/**
 * Dedicated Sayeban Cloud Panel Pro v4.2 generator & 1-click Cloudflare Worker deployer.
 * Supports all 28 Sayeban themes, VLESS-WS (0-RTT), Trojan-WS (SHA-224), rotating ProxyIP pool,
 * multi-port TLS, uTLS/ALPN/Fragment tuning, 6 subscription formats (URI, Base64, sing-box,
 * Clash, Fragment JSON, WARP), embedded 6-tab FA/EN web dashboard, Telegram webhook, backup/restore,
 * SAYEBAN_KV multi-user quotas, /health probe, and live KV push without redeploy.
 */
object SayebanCloudPanel {

    val CLOUDFLARE_TLS_PORTS: List<Int> = listOf(443, 2053, 2083, 2087, 2096, 8443)
    val UTLS_FINGERPRINTS: List<String> = listOf("chrome", "firefox", "safari", "ios", "edge", "random")
    val ALPN_OPTIONS: List<String> = listOf("http/1.1", "h2,http/1.1", "h3")

    val FRAGMENT_PRESETS: Map<String, SayebanFragmentConfig> = mapOf(
        "balanced" to SayebanFragmentConfig("tlshello", "100-200", "10-20"),
        "aggressive" to SayebanFragmentConfig("1-3", "10-30", "5-15"),
        "stealth" to SayebanFragmentConfig("tlshello", "20-50", "10-25")
    )

    val THEME_PALETTES: Map<String, SayebanCloudThemePalette> = linkedMapOf(
        "midnight-teal" to SayebanCloudThemePalette("midnight-teal", "#050810", "#0d1526", "#2dd4bf", "#eef4ff", "#94a3b8"),
        "obsidian-violet" to SayebanCloudThemePalette("obsidian-violet", "#070511", "#141028", "#a78bfa", "#f3f0ff", "#a5b4fc"),
        "emerald-cyber" to SayebanCloudThemePalette("emerald-cyber", "#030b08", "#0b241a", "#10b981", "#ecfdf5", "#6ee7b7"),
        "amber-carbon" to SayebanCloudThemePalette("amber-carbon", "#0d0a07", "#221a12", "#f59e0b", "#fef3c7", "#d6d3d1"),
        "daylight-crisp" to SayebanCloudThemePalette("daylight-crisp", "#f1f5f9", "#ffffff", "#0d9488", "#0f172a", "#475569"),
        "aero-glass" to SayebanCloudThemePalette("aero-glass", "#071324", "#0f223d", "#38bdf8", "#f0f9ff", "#93c5fd"),
        "paper-editorial" to SayebanCloudThemePalette("paper-editorial", "#f7f3eb", "#fffdf9", "#b45309", "#1c1917", "#78716c"),
        "bento-brutal" to SayebanCloudThemePalette("bento-brutal", "#fef08a", "#ffffff", "#18181b", "#09090b", "#52525b"),
        "hud-command" to SayebanCloudThemePalette("hud-command", "#02070d", "#071826", "#22d3ee", "#ecfeff", "#67e8f9"),
        "nordic-soft" to SayebanCloudThemePalette("nordic-soft", "#e5e9f0", "#eceff4", "#5e81ac", "#2e3440", "#4c566a"),
        "synthwave-grid" to SayebanCloudThemePalette("synthwave-grid", "#130722", "#240f3f", "#f472b6", "#fdf2f8", "#d8b4fe"),
        "matrix-mono" to SayebanCloudThemePalette("matrix-mono", "#010802", "#061809", "#22c55e", "#dcfce7", "#86efac"),
        "swiss-bauhaus" to SayebanCloudThemePalette("swiss-bauhaus", "#f4f4f0", "#ffffff", "#dc2626", "#111111", "#525252"),
        "royal-obsidian" to SayebanCloudThemePalette("royal-obsidian", "#080706", "#1c1813", "#d4af37", "#fafaf9", "#d6d3d1"),
        "oceanic-depth" to SayebanCloudThemePalette("oceanic-depth", "#03121c", "#072436", "#06b6d4", "#ecfeff", "#7dd3fc"),
        "solarized-warm" to SayebanCloudThemePalette("solarized-warm", "#fdf6e3", "#eee8d5", "#268bd2", "#073642", "#586e75"),
        "sakura-mist" to SayebanCloudThemePalette("sakura-mist", "#fff5f7", "#ffffff", "#ec4899", "#4a1d34", "#9d4edd"),
        "blueprint-cad" to SayebanCloudThemePalette("blueprint-cad", "#0a2540", "#103457", "#7dd3fc", "#f0f9ff", "#bae6fd"),
        "clay-neumorph" to SayebanCloudThemePalette("clay-neumorph", "#e8ecf3", "#f1f4f9", "#6366f1", "#1e293b", "#64748b"),
        "stealth-oled" to SayebanCloudThemePalette("stealth-oled", "#000000", "#0c0c0e", "#e4e4e7", "#fafafa", "#a1a1aa"),
        "crimson-ops" to SayebanCloudThemePalette("crimson-ops", "#100406", "#220b10", "#f43f5e", "#fff1f2", "#fda4af"),
        "aurora-jade" to SayebanCloudThemePalette("aurora-jade", "#04120e", "#0b2921", "#34d399", "#ecfdf5", "#99f6e4"),
        "desert-mirage" to SayebanCloudThemePalette("desert-mirage", "#1a1109", "#2d1d10", "#fb923c", "#fff7ed", "#fdba74"),
        "arctic-frost" to SayebanCloudThemePalette("arctic-frost", "#edf5fb", "#ffffff", "#0284c7", "#0c4a6e", "#475569"),
        "vapor-sunset" to SayebanCloudThemePalette("vapor-sunset", "#16091f", "#281238", "#fb7185", "#fff1f2", "#f0abfc"),
        "graphite-pro" to SayebanCloudThemePalette("graphite-pro", "#111317", "#1b1f26", "#60a5fa", "#f8fafc", "#94a3b8"),
        "forest-sage" to SayebanCloudThemePalette("forest-sage", "#09120d", "#13241a", "#84cc16", "#f7fee7", "#bef264"),
        "cobalt-neon" to SayebanCloudThemePalette("cobalt-neon", "#04091e", "#0a163b", "#3b82f6", "#eff6ff", "#93c5fd")
    )

    private val WORKER_NAME_RE = Regex("^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
    private val ACCOUNT_ID_RE = Regex("^[a-fA-F0-9]{16,64}$")
    private val HOST_RE = Regex("^[a-zA-Z0-9._:-]{1,253}$")
    private val PATH_RE = Regex("^/[a-zA-Z0-9._\\-/]{1,64}$")
    private val rng = SecureRandom()

    private fun randomHex(bytes: Int): String {
        val buf = ByteArray(bytes)
        rng.nextBytes(buf)
        return buf.joinToString("") { "%02x".format(it) }
    }

    private fun sha224Hex(input: String): String {
        val md = MessageDigest.getInstance("SHA-224")
        return md.digest(input.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    private fun urlEncode(value: String): String =
        java.net.URLEncoder.encode(value, "UTF-8").replace("+", "%20")

    private fun escapeHtml(value: String): String =
        value.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")

    private fun sanitizeHost(raw: String, fallback: String = ""): String {
        val s = raw.trim().replace(Regex("^https?://", RegexOption.IGNORE_CASE), "").substringBefore('/')
        return if (s.isNotEmpty() && HOST_RE.matches(s)) s else fallback
    }

    private fun sanitizeHostList(items: List<String>, fallback: List<String> = emptyList(), max: Int = 24): List<String> {
        val cleaned = items.map { sanitizeHost(it, "") }.filter { it.isNotEmpty() }.distinct().take(max)
        return cleaned.ifEmpty { fallback.take(max) }
    }

    private fun sanitizePath(raw: String, fallback: String): String {
        val s = raw.trim()
        if (s.isEmpty()) return fallback
        val prefixed = if (s.startsWith('/')) s else "/$s"
        return if (PATH_RE.matches(prefixed)) prefixed else fallback
    }

    fun generateBundle(
        workerName: String = "sayeban-cloud-edge",
        workerHost: String = "",
        uuid: String = "",
        trojanPassword: String = "",
        adminToken: String = "",
        panelPath: String = "",
        wsPath: String = "",
        trojanPath: String = "",
        subPath: String = "",
        cleanIps: List<String> = emptyList(),
        proxyIp: String = "",
        proxyIps: List<String> = emptyList(),
        themeId: String = "midnight-teal",
        utlsFp: String = "chrome",
        alpn: String = "http/1.1",
        fragment: SayebanFragmentConfig = SayebanFragmentConfig(),
        egressLabel: String = "",
        enableVless: Boolean = true,
        enableTrojan: Boolean = true,
        enableCoverPage: Boolean = true,
        defaultLang: String = "fa",
        ports: List<Int> = listOf(443, 2053, 8443),
        fragmentHint: Boolean = true
    ): SayebanCloudPanelBundle {
        val lowerName = workerName.trim().lowercase()
        val safeName = if (WORKER_NAME_RE.matches(lowerName)) lowerName else "sayeban-cloud-edge"
        val cleanHost = sanitizeHost(workerHost, "")
        val displayHost = cleanHost.ifEmpty { "$safeName.workers.dev" }
        val finalUuid = uuid.trim().lowercase().takeIf { it.length >= 32 } ?: UUID.randomUUID().toString()
        val finalTrojanPass = trojanPassword.trim().ifEmpty { randomHex(12) }
        val finalTrojanHash = sha224Hex(finalTrojanPass)
        val finalAdminToken = adminToken.trim().ifEmpty { randomHex(16) }
        val finalPanelPath = sanitizePath(panelPath, "/panel-${randomHex(3)}")
        val finalWsPath = sanitizePath(wsPath, "/v-${randomHex(4)}")
        val finalTrojanPath = sanitizePath(trojanPath, "/t-${randomHex(4)}")
        val finalSubPath = sanitizePath(subPath, "/sub-${randomHex(4)}")

        val resolvedProxyIps = sanitizeHostList(
            if (proxyIps.isNotEmpty()) proxyIps else if (proxyIp.isNotBlank()) proxyIp.split(',', ';', ' ').map { it.trim() } else emptyList(),
            emptyList(),
            16
        )
        val finalProxyIp = resolvedProxyIps.firstOrNull() ?: ""
        val resolvedCleanIps = sanitizeHostList(cleanIps, listOf(displayHost), 24)
        val finalPorts = ports.filter { CLOUDFLARE_TLS_PORTS.contains(it) }.distinct().ifEmpty { listOf(443) }
        val safeFp = if (UTLS_FINGERPRINTS.contains(utlsFp)) utlsFp else "chrome"
        val safeAlpn = if (ALPN_OPTIONS.contains(alpn)) alpn else "http/1.1"
        val safeFrag = SayebanFragmentConfig(
            packets = fragment.packets.trim().ifBlank { "tlshello" },
            length = fragment.length.trim().ifBlank { "100-200" },
            interval = fragment.interval.trim().ifBlank { "10-20" }
        )
        val pal = THEME_PALETTES[themeId] ?: THEME_PALETTES.getValue("midnight-teal")
        val isFa = defaultLang != "en"

        val cfgJson = JSONObject().apply {
            put("version", "4.2.0")
            put("panelTitle", "Sayeban Cloud Panel")
            put("uuid", finalUuid)
            put("trojanPass", finalTrojanPass)
            put("trojanHash", finalTrojanHash)
            put("adminToken", finalAdminToken)
            put("panelPath", finalPanelPath)
            put("wsPath", finalWsPath)
            put("trojanPath", finalTrojanPath)
            put("subPath", finalSubPath)
            put("proxyIp", finalProxyIp)
            put("proxyIps", JSONArray(resolvedProxyIps))
            put("cleanIps", JSONArray(resolvedCleanIps))
            put("ports", JSONArray(finalPorts))
            put("utlsFp", safeFp)
            put("alpn", safeAlpn)
            put("egressLabel", egressLabel.trim().take(32))
            put("protocols", JSONObject().apply {
                put("vless", enableVless)
                put("trojan", enableTrojan)
            })
            put("fragmentHint", fragmentHint)
            put("fragment", JSONObject().apply {
                put("packets", safeFrag.packets)
                put("length", safeFrag.length)
                put("interval", safeFrag.interval)
            })
            put("coverPage", enableCoverPage)
        }

        val themesJson = JSONObject().apply {
            THEME_PALETTES.forEach { (id, p) ->
                put(id, JSONObject().apply {
                    put("bg", p.bg)
                    put("card", p.card)
                    put("accent", p.accent)
                    put("text", p.text)
                    put("muted", p.muted)
                })
            }
        }.toString()

        val panelHtml = buildString {
            append("<!doctype html><html lang=\"").append(if (isFa) "fa" else "en")
            append("\" dir=\"").append(if (isFa) "rtl" else "ltr").append("\"><head><meta charset=utf-8>")
            append("<meta name=viewport content=\"width=device-width,initial-scale=1\">")
            append("<title>Sayeban Cloud Panel Pro v4.2</title><style>")
            append(":root{--bg:").append(pal.bg).append(";--card:").append(pal.card)
            append(";--acc:").append(pal.accent).append(";--txt:").append(pal.text)
            append(";--mut:").append(pal.muted).append(";--brd:rgba(148,163,184,.24)}")
            append("*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,sans-serif;background:var(--bg);color:var(--txt);padding:16px}")
            append(".wrap{max-width:1040px;margin:0 auto;display:grid;gap:12px}.card{background:var(--card);border:1px solid var(--brd);border-radius:16px;padding:16px}")
            append(".tabs{display:flex;gap:6px;flex-wrap:wrap}.tab{cursor:pointer;border:1px solid var(--brd);border-radius:10px;padding:7px 12px;background:transparent;color:var(--txt)}")
            append(".tab.on,.btn{cursor:pointer;border:0;border-radius:10px;padding:8px 13px;background:var(--acc);color:#041016;font-weight:700}")
            append(".inp{width:100%;padding:8px;border-radius:10px;border:1px solid var(--brd);background:rgba(0,0,0,.22);color:var(--txt);direction:ltr;font-family:monospace}")
            append(".row{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.hide{display:none}</style></head><body><div class=wrap>")
            append("<div class=card style=\"display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px\"><div><h2 style=margin:0>Sayeban Cloud Panel Pro</h2>")
            append("<small style=color:var(--mut)>v4.2 · 28 Themes · Cloudflare Edge</small></div>")
            append("<select id=th class=inp style=width:180px></select></div>")
            append("<div class=tabs id=tabs></div>")
            append("<div class=card id=view></div></div><script>")
            append("const THEMES=").append(themesJson).append(";")
            append("const th=document.getElementById('th');Object.keys(THEMES).forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=k;th.appendChild(o);});")
            append("th.onchange=()=>{const p=THEMES[th.value];if(!p)return;const r=document.documentElement.style;r.setProperty('--bg',p.bg);r.setProperty('--card',p.card);r.setProperty('--acc',p.accent);r.setProperty('--txt',p.text);r.setProperty('--mut',p.muted);};")
            append("const names=['Overview','Users & Quotas','Subscriptions','Fragment & TLS','Telegram Bot','Backup'];const view=document.getElementById('view');")
            append("let tok=localStorage.getItem('scp_tok')||'';const hdr=()=>({'content-type':'application/json','authorization':'Bearer '+tok});")
            append("const base='").append(escapeHtml(finalPanelPath)).append("';const sub='").append(escapeHtml(finalSubPath)).append("';")
            append("function render(i){document.querySelectorAll('.tab').forEach((b,idx)=>b.classList.toggle('on',idx===i));")
            append("if(i===0){view.innerHTML='<div class=row><div><label>Admin Token</label><input id=tk class=inp type=password value=\"'+tok+'\"></div><div style=align-self:end><button class=btn id=sv>Connect</button></div></div><pre id=st style=font-size:12px;overflow:auto></pre>';document.getElementById('sv').onclick=async()=>{tok=document.getElementById('tk').value.trim();localStorage.setItem('scp_tok',tok);const r=await fetch(base+'/api/status',{headers:hdr()}).then(x=>x.json()).catch(e=>({error:String(e)}));document.getElementById('st').textContent=JSON.stringify(r,null,2);};}")
            append("else if(i===1){view.innerHTML='<div class=row><input id=un class=inp placeholder=Name><input id=um class=inp placeholder=\"Max Hits\"><input id=ud class=inp placeholder=Days><button class=btn id=au>Add User</button></div><pre id=ul style=font-size:12px;overflow:auto></pre>';document.getElementById('au').onclick=async()=>{const r=await fetch(base+'/api/users',{method:'POST',headers:hdr(),body:JSON.stringify({name:un.value,maxHits:+um.value||0,days:+ud.value||0})}).then(x=>x.json());ul.textContent=JSON.stringify(r,null,2);};}")
            append("else if(i===2){const u=location.origin+sub;view.innerHTML='<div class=row>'+[['URI',u],['Base64',u+'?b64=1'],['sing-box',u+'?format=singbox'],['Clash',u+'?format=clash'],['Fragment',u+'?format=fragment'],['WARP',u+'?format=wireguard']].map(x=>'<div><label>'+x[0]+'</label><input class=inp readonly value=\"'+x[1]+'\"></div>').join('')+'</div>';}")
            append("else if(i===3){view.innerHTML='<div class=row><input id=ci class=inp placeholder=\"Clean IPs (comma)\"><input id=pi class=inp placeholder=\"ProxyIP Pool (comma)\"><input id=fp class=inp placeholder=\"uTLS fp (chrome)\"><input id=al class=inp placeholder=\"ALPN (http/1.1)\"><button class=btn id=ps>Save Live KV</button></div><pre id=pr></pre>';document.getElementById('ps').onclick=async()=>{const b={cleanIps:ci.value.split(/[,\\s]+/).filter(Boolean),proxyIps:pi.value.split(/[,\\s]+/).filter(Boolean),utlsFp:fp.value||'chrome',alpn:al.value||'http/1.1'};const r=await fetch(base+'/api/settings',{method:'POST',headers:hdr(),body:JSON.stringify(b)}).then(x=>x.json());pr.textContent=JSON.stringify(r,null,2);};}")
            append("else if(i===4){view.innerHTML='<div class=row><input id=bt class=inp type=password placeholder=\"Bot Token\"><input id=cid class=inp placeholder=\"Chat ID\"><button class=btn id=tb>Set Webhook</button></div><pre id=tr></pre>';document.getElementById('tb').onclick=async()=>{const r=await fetch(base+'/api/telegram',{method:'POST',headers:hdr(),body:JSON.stringify({botToken:bt.value,chatId:cid.value})}).then(x=>x.json());tr.textContent=JSON.stringify(r,null,2);};}")
            append("else{view.innerHTML='<button class=btn id=bk>Export JSON</button><pre id=bo style=font-size:12px;overflow:auto></pre>';document.getElementById('bk').onclick=async()=>{const r=await fetch(base+'/api/backup',{headers:hdr()}).then(x=>x.json());bo.textContent=JSON.stringify(r,null,2);};}}")
            append("const tb=document.getElementById('tabs');names.forEach((n,i)=>{const b=document.createElement('button');b.className='tab';b.textContent=n;b.onclick=()=>render(i);tb.appendChild(b);});render(0);</script></body></html>")
        }

        val script = buildString {
            append("// Sayeban Cloud Panel Pro v4.2 — Dedicated Cloudflare Worker Serverless Suite\n")
            append("import { connect } from 'cloudflare:sockets';\n")
            append("const DEFAULT_CFG = ").append(cfgJson.toString(2)).append(";\n")
            append("const PANEL_HTML = ").append(JSONObject.quote(panelHtml)).append(";\n")
            append("const COVER_HTML = '<!doctype html><html><head><meta charset=utf-8><title>Edge Gateway</title></head><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#070c16;color:#dbeafe;font-family:system-ui\"><h2>Gateway Operational</h2></body></html>';\n")
            append("const safeClose=(ws)=>{try{ws.close();}catch{}};\n")
            append("const HEX=(a)=>[...a].map((b)=>b.toString(16).padStart(2,'0')).join('');\n")
            append("const jr=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json','access-control-allow-origin':'*'}});\n")
            append("function auth(req,cfg){const a=req.headers.get('authorization')||'';const t=a.startsWith('Bearer ')?a.slice(7).trim():'';if(!t||!cfg.adminToken||t.length!==cfg.adminToken.length)return false;let d=0;for(let i=0;i<t.length;i++)d|=t.charCodeAt(i)^cfg.adminToken.charCodeAt(i);return d===0;}\n")
            append("async function loadState(env){\n")
            append("  const c={...DEFAULT_CFG,protocols:{...DEFAULT_CFG.protocols},fragment:{...DEFAULT_CFG.fragment},cleanIps:[...DEFAULT_CFG.cleanIps],proxyIps:[...(DEFAULT_CFG.proxyIps||[])],ports:[...DEFAULT_CFG.ports]};\n")
            append("  if(env&&env.UUID)c.uuid=String(env.UUID).trim().toLowerCase();\n")
            append("  if(env&&env.PROXY_IP)c.proxyIps=String(env.PROXY_IP).split(/[,\\s]+/).filter(Boolean);\n")
            append("  if(env&&env.ADMIN_TOKEN)c.adminToken=String(env.ADMIN_TOKEN).trim();\n")
            append("  let users=[];let hits=0;\n")
            append("  if(env&&env.SAYEBAN_KV){try{const s=await env.SAYEBAN_KV.get('sayeban_cfg','json');if(s&&typeof s==='object'){if(Array.isArray(s.cleanIps)&&s.cleanIps.length)c.cleanIps=s.cleanIps.slice(0,24);if(Array.isArray(s.proxyIps))c.proxyIps=s.proxyIps.slice(0,16);if(typeof s.utlsFp==='string')c.utlsFp=s.utlsFp;if(typeof s.alpn==='string')c.alpn=s.alpn;if(typeof s.egressLabel==='string')c.egressLabel=s.egressLabel;if(typeof s.coverPage==='boolean')c.coverPage=s.coverPage;if(typeof s.fragmentHint==='boolean')c.fragmentHint=s.fragmentHint;if(s.fragment&&typeof s.fragment==='object')c.fragment={...c.fragment,...s.fragment};if(s.protocols)c.protocols={vless:s.protocols.vless!==false,trojan:s.protocols.trojan!==false};if(Array.isArray(s.ports)&&s.ports.length)c.ports=s.ports;}const u=await env.SAYEBAN_KV.get('sayeban_users','json');if(Array.isArray(u))users=u;hits=Number(await env.SAYEBAN_KV.get('sayeban_hits'))||0;}catch{}}\n")
            append("  return{cfg:c,users,hits};\n}\n")
            append("function buildLinks(cfg,host){\n")
            append("  const links=[],outbounds=[],clash=[];const wp=cfg.wsPath+'?ed=2048',tp=cfg.trojanPath+'?ed=2048',fp=cfg.utlsFp||'chrome',al=cfg.alpn||'http/1.1';\n")
            append("  for(const ip of cfg.cleanIps){for(const port of cfg.ports){\n")
            append("    const lbl=(cfg.egressLabel?cfg.egressLabel+'-':'')+'Sayeban-'+ip+'-'+port;\n")
            append("    if(cfg.protocols.vless){links.push('vless://'+cfg.uuid+'@'+ip+':'+port+'?encryption=none&security=tls&sni='+encodeURIComponent(host)+'&fp='+encodeURIComponent(fp)+'&alpn='+encodeURIComponent(al)+'&type=ws&host='+encodeURIComponent(host)+'&path='+encodeURIComponent(wp)+'#'+encodeURIComponent(lbl+'-VLESS'));outbounds.push({type:'vless',tag:lbl+'-VLESS',server:ip,server_port:port,uuid:cfg.uuid,tls:{enabled:true,server_name:host,alpn:al.split(','),utls:{enabled:true,fingerprint:fp}},transport:{type:'ws',path:wp,headers:{Host:host}}});clash.push({name:lbl+'-VLESS',type:'vless',server:ip,port,uuid:cfg.uuid,tls:true,servername:host,'client-fingerprint':fp,network:'ws','ws-opts':{path:wp,headers:{Host:host}}});}\n")
            append("    if(cfg.protocols.trojan){links.push('trojan://'+encodeURIComponent(cfg.trojanPass)+'@'+ip+':'+port+'?security=tls&sni='+encodeURIComponent(host)+'&fp='+encodeURIComponent(fp)+'&alpn='+encodeURIComponent(al)+'&type=ws&host='+encodeURIComponent(host)+'&path='+encodeURIComponent(tp)+'#'+encodeURIComponent(lbl+'-Trojan'));outbounds.push({type:'trojan',tag:lbl+'-Trojan',server:ip,server_port:port,password:cfg.trojanPass,tls:{enabled:true,server_name:host,alpn:al.split(','),utls:{enabled:true,fingerprint:fp}},transport:{type:'ws',path:tp,headers:{Host:host}}});clash.push({name:lbl+'-Trojan',type:'trojan',server:ip,port,password:cfg.trojanPass,sni:host,'client-fingerprint':fp,network:'ws','ws-opts':{path:tp,headers:{Host:host}}});}\n")
            append("  }}return{links,outbounds,clash};\n}\n")
            append("export default { async fetch(req,env) {\n")
            append("  const url=new URL(req.url); const {cfg,users,hits}=await loadState(env); const hasKv=Boolean(env&&env.SAYEBAN_KV);\n")
            append("  if(url.pathname==='/health')return jr({ok:true,service:'sayeban-cloud-panel',version:'4.2.0',colo:(req.cf&&req.cf.colo)||'CF',kvBound:hasKv,users:users.length,hits});\n")
            append("  if(url.pathname===cfg.subPath){const b=buildLinks(cfg,url.hostname);const f=(url.searchParams.get('format')||'uri').toLowerCase();if(f==='singbox')return jr({log:{level:'warn'},outbounds:[...b.outbounds,{type:'direct',tag:'direct'}]});if(f==='clash')return new Response('proxies:\\n'+b.clash.map(x=>'  - '+JSON.stringify(x)).join('\\n'),{headers:{'content-type':'text/yaml'}});if(f==='fragment')return jr({remarks:'Sayeban-Fragment',fragment:cfg.fragment,outbounds:b.outbounds.slice(0,4)});if(f==='wireguard')return new Response('[Interface]\\nPrivateKey = REPLACE_WITH_KEY\\nAddress = 172.16.0.2/32\\nDNS = 1.1.1.1\\nMTU = 1280\\n\\n[Peer]\\nPublicKey = bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=\\nEndpoint = engage.cloudflareclient.com:2408\\nAllowedIPs = 0.0.0.0/0\\n',{headers:{'content-type':'text/plain'}});return new Response(url.searchParams.get('b64')==='1'?btoa(b.links.join('\\n')):b.links.join('\\n'),{headers:{'content-type':'text/plain'}});}\n")
            append("  if(url.pathname===cfg.panelPath||url.pathname===cfg.panelPath+'/')return new Response(PANEL_HTML,{headers:{'content-type':'text/html; charset=utf-8'}});\n")
            append("  if(url.pathname.startsWith(cfg.panelPath+'/api/')){if(!auth(req,cfg))return jr({ok:false,error:'Unauthorized'},401);const ep=url.pathname.slice((cfg.panelPath+'/api/').length);\n")
            append("    if(ep==='status')return jr({ok:true,version:cfg.version,colo:(req.cf&&req.cf.colo)||'CF',kvBound:hasKv,users:users.length,hits,config:{cleanIps:cfg.cleanIps,proxyIps:cfg.proxyIps,utlsFp:cfg.utlsFp,alpn:cfg.alpn,fragment:cfg.fragment,ports:cfg.ports}});\n")
            append("    if(ep==='settings'&&req.method==='POST'){if(!hasKv)return jr({ok:false,error:'KV required'},400);const body=await req.json().catch(()=>({}));const next={...cfg,...body};await env.SAYEBAN_KV.put('sayeban_cfg',JSON.stringify(next));return jr({ok:true,config:next});}\n")
            append("    if(ep==='users'&&req.method==='POST'){if(!hasKv)return jr({ok:false,error:'KV required'},400);const body=await req.json().catch(()=>({}));const u={id:crypto.randomUUID().slice(0,12),name:String(body.name||'User').slice(0,40),uuid:crypto.randomUUID(),enabled:true,maxHits:Math.max(0,+body.maxHits||0),hits:0,expiresAt:(+body.days||0)>0?Date.now()+(+body.days)*86400000:0};await env.SAYEBAN_KV.put('sayeban_users',JSON.stringify([...users,u]));return jr({ok:true,user:u});}\n")
            append("    if(ep==='telegram'&&req.method==='POST'){if(!hasKv)return jr({ok:false,error:'KV required'},400);const body=await req.json().catch(()=>({}));const bt=String(body.botToken||'').trim();await env.SAYEBAN_KV.put('sayeban_tg',JSON.stringify({botToken:bt,chatId:String(body.chatId||'')}));let wr=null;if(bt)wr=await fetch('https://api.telegram.org/bot'+bt+'/setWebhook?url='+encodeURIComponent('https://'+url.hostname+cfg.panelPath+'/tg-webhook')).then(r=>r.json()).catch(e=>({ok:false,description:String(e)}));return jr({ok:true,webhookResult:wr});}\n")
            append("    if(ep==='backup'&&req.method==='GET')return jr({ok:true,version:cfg.version,config:cfg,users,hits});\n")
            append("    return jr({ok:false,error:'Not found'},404);}\n")
            append("  if((req.headers.get('upgrade')||'').toLowerCase()==='websocket'&&(url.pathname===cfg.wsPath||url.pathname===cfg.trojanPath)){\n")
            append("    const pair=new WebSocketPair();const c=pair[0],s=pair[1];s.accept();const isTr=url.pathname===cfg.trojanPath;let sock=null,ready=false;\n")
            append("    const allowedIds=[cfg.uuid,...users.filter(u=>u.enabled!==false&&(!u.expiresAt||Date.now()<u.expiresAt)).map(u=>u.uuid)];\n")
            append("    s.addEventListener('message',async(ev)=>{try{const b=new Uint8Array(ev.data);if(ready&&sock){const w=sock.writable.getWriter();await w.write(b);w.releaseLock();return;}let host='',port=443,off=0,ver=0;\n")
            append("      if(!isTr){if(b.byteLength<24)return safeClose(s);const h=HEX(b.subarray(1,17));const id=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);if(!allowedIds.includes(id))return safeClose(s);let i=18+b[17];if(b[i]!==1)return safeClose(s);ver=b[0];i++;port=(b[i]<<8)|b[i+1];i+=2;const at=b[i++];if(at===1){host=b.subarray(i,i+4).join('.');off=i+4;}else if(at===2){const l=b[i++];host=new TextDecoder().decode(b.subarray(i,i+l));off=i+l;}else return safeClose(s);}\n")
            append("      else{if(b.byteLength<62)return safeClose(s);const h=new TextDecoder().decode(b.subarray(0,56));if(h!==cfg.trojanHash||b[58]!==1)return safeClose(s);let i=59;const at=b[i++];if(at===1){host=b.subarray(i,i+4).join('.');i+=4;}else if(at===3){const l=b[i++];host=new TextDecoder().decode(b.subarray(i,i+l));i+=l;}else return safeClose(s);port=(b[i]<<8)|b[i+1];off=i+4;}\n")
            append("      ready=true;const targets=[host,...(cfg.proxyIps||[]).filter(x=>x&&x!==host)];\n")
            append("      const dial=async(t)=>{const k=connect({hostname:t,port});const w=k.writable.getWriter();if(off<b.byteLength)await w.write(b.subarray(off));w.releaseLock();let hd=isTr;await k.readable.pipeTo(new WritableStream({write(v){if(s.readyState!==1)return;if(!hd){hd=true;const r=new Uint8Array(2+v.byteLength);r[0]=ver;r[1]=0;r.set(new Uint8Array(v),2);s.send(r);}else s.send(v);},close(){safeClose(s);},abort(){safeClose(s);}}));return k;};\n")
            append("      let ok=false;for(const t of targets){try{sock=await dial(t);ok=true;break;}catch{}}if(!ok)safeClose(s);\n")
            append("    }catch{safeClose(s);}});\n")
            append("    return new Response(null,{status:101,webSocket:c});}\n")
            append("  return new Response(cfg.coverPage?COVER_HTML:PANEL_HTML,{headers:{'content-type':'text/html; charset=utf-8'}});\n")
            append("}};\n")
        }

        val primaryIp = resolvedCleanIps.first()
        val primaryPort = finalPorts.first()
        val wsClientPath = "$finalWsPath?ed=2048"
        val trClientPath = "$finalTrojanPath?ed=2048"
        val baseUrl = "https://$displayHost"
        val labelPrefix = if (egressLabel.isNotBlank()) "${egressLabel.trim()}-" else ""

        val vlessLink = if (enableVless) {
            "vless://$finalUuid@$primaryIp:$primaryPort?encryption=none&security=tls&sni=${urlEncode(displayHost)}&fp=${urlEncode(safeFp)}&alpn=${urlEncode(safeAlpn)}&type=ws&host=${urlEncode(displayHost)}&path=${urlEncode(wsClientPath)}#${urlEncode("${labelPrefix}Sayeban-$primaryIp-$primaryPort-VLESS")}"
        } else ""
        val trojanLink = if (enableTrojan) {
            "trojan://${urlEncode(finalTrojanPass)}@$primaryIp:$primaryPort?security=tls&sni=${urlEncode(displayHost)}&fp=${urlEncode(safeFp)}&alpn=${urlEncode(safeAlpn)}&type=ws&host=${urlEncode(displayHost)}&path=${urlEncode(trClientPath)}#${urlEncode("${labelPrefix}Sayeban-$primaryIp-$primaryPort-Trojan")}"
        } else ""

        val vlessNode = if (enableVless) NodeItem(
            id = "scp-vless-${randomHex(4)}",
            name = "Sayeban Cloud ($displayHost) · VLESS",
            protocol = ProtocolType.VLESS,
            server = primaryIp,
            port = primaryPort,
            uuid = finalUuid,
            tls = true,
            sni = displayHost,
            fingerprint = safeFp,
            alpn = safeAlpn.split(","),
            network = "ws",
            path = wsClientPath,
            host = displayHost,
            rawUri = vlessLink
        ) else null

        val trojanNode = if (enableTrojan) NodeItem(
            id = "scp-trojan-${randomHex(4)}",
            name = "Sayeban Cloud ($displayHost) · Trojan",
            protocol = ProtocolType.TROJAN,
            server = primaryIp,
            port = primaryPort,
            password = finalTrojanPass,
            tls = true,
            sni = displayHost,
            fingerprint = safeFp,
            alpn = safeAlpn.split(","),
            network = "ws",
            path = trClientPath,
            host = displayHost,
            rawUri = trojanLink
        ) else null

        return SayebanCloudPanelBundle(
            workerName = safeName,
            workerHost = displayHost,
            uuid = finalUuid,
            trojanPassword = finalTrojanPass,
            adminToken = finalAdminToken,
            panelPath = finalPanelPath,
            wsPath = finalWsPath,
            trojanPath = finalTrojanPath,
            subPath = finalSubPath,
            panelUrl = "$baseUrl$finalPanelPath",
            subscriptionUrl = "$baseUrl$finalSubPath",
            subBase64Url = "$baseUrl$finalSubPath?b64=1",
            subSingboxUrl = "$baseUrl$finalSubPath?format=singbox",
            subClashUrl = "$baseUrl$finalSubPath?format=clash",
            subFragmentUrl = "$baseUrl$finalSubPath?format=fragment",
            subWireguardUrl = "$baseUrl$finalSubPath?format=wireguard",
            healthUrl = "$baseUrl/health",
            proxyIp = finalProxyIp,
            proxyIps = resolvedProxyIps,
            cleanIps = resolvedCleanIps,
            ports = finalPorts,
            utlsFp = safeFp,
            alpn = safeAlpn,
            fragment = safeFrag,
            egressLabel = egressLabel.trim().take(32),
            enableVless = enableVless,
            enableTrojan = enableTrojan,
            script = script,
            vlessLink = vlessLink,
            trojanLink = trojanLink,
            vlessNode = vlessNode,
            trojanNode = trojanNode,
            stepsFa = listOf(
                "۱) Account ID و API Token کلودفلیر را وارد کرده و با یک کلیک روی اکانت خود مستقر کنید.",
                "۲) پنل ۶ تبی سایه‌بان v4.2 دارای ۲۸ تم، مدیریت کاربران KV، چرخش ProxyIP، تنظیم Fragment/uTLS، ربات تلگرام و پشتیبان‌گیری است.",
                "۳) لینک‌های اشتراک در ۶ فرمت (URI / Base64 / sing-box / Clash / Fragment / WARP) بلافاصله فعال می‌شوند."
            ),
            stepsEn = listOf(
                "1) Enter your Cloudflare Account ID & API Token to deploy in one click.",
                "2) Sayeban Cloud Panel Pro v4.2 includes 6 tabs, 28 themes, KV multi-user quotas, rotating ProxyIPs, Fragment/uTLS tuning, Telegram bot, and backup.",
                "3) Subscriptions go live immediately in 6 formats (URI, Base64, sing-box, Clash, Fragment, WARP)."
            )
        )
    }

    fun buildMultipartWorkerBody(script: String, kvNamespaceId: String? = null): Pair<String, ByteArray> {
        val boundary = "----SayebanCloud${randomHex(8)}"
        val bindings = JSONArray()
        if (!kvNamespaceId.isNullOrBlank()) {
            bindings.put(
                JSONObject().apply {
                    put("type", "kv_namespace")
                    put("name", "SAYEBAN_KV")
                    put("namespace_id", kvNamespaceId)
                }
            )
        }
        val metadata = JSONObject().apply {
            put("main_module", "worker.js")
            put("compatibility_date", "2024-11-01")
            put("bindings", bindings)
        }.toString()
        val payload = buildString {
            append("--$boundary\r\n")
            append("Content-Disposition: form-data; name=\"metadata\"; filename=\"metadata.json\"\r\n")
            append("Content-Type: application/json\r\n\r\n")
            append(metadata).append("\r\n")
            append("--$boundary\r\n")
            append("Content-Disposition: form-data; name=\"worker.js\"; filename=\"worker.js\"\r\n")
            append("Content-Type: application/javascript+module\r\n\r\n")
            append(script).append("\r\n")
            append("--$boundary--\r\n")
        }
        return "multipart/form-data; boundary=$boundary" to payload.toByteArray(Charsets.UTF_8)
    }

    private fun cfRequest(
        method: String,
        apiPath: String,
        apiToken: String,
        body: ByteArray? = null,
        contentType: String = "application/json"
    ): Pair<Int, String> {
        val conn = (URL("https://api.cloudflare.com$apiPath").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 20000
            setRequestProperty("Authorization", "Bearer $apiToken")
            setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", contentType)
                setRequestProperty("Content-Length", body.size.toString())
            }
        }
        if (body != null) {
            conn.outputStream.use { it.write(body) }
        }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
        conn.disconnect()
        return code to text
    }

    suspend fun verifyCredentials(accountId: String, apiToken: String): CloudPanelVerifyResult =
        withContext(Dispatchers.IO) {
            val acc = accountId.trim()
            val tok = apiToken.trim()
            if (!ACCOUNT_ID_RE.matches(acc)) {
                return@withContext CloudPanelVerifyResult(false, error = "Invalid Cloudflare Account ID")
            }
            if (tok.length < 20) {
                return@withContext CloudPanelVerifyResult(false, error = "Invalid Cloudflare API Token")
            }
            runCatching {
                val (code, text) = cfRequest("GET", "/client/v4/accounts/$acc/workers/subdomain", tok)
                val json = JSONObject(text)
                if (code !in 200..299 || !json.optBoolean("success", false)) {
                    val msg = json.optJSONArray("errors")?.optJSONObject(0)?.optString("message") ?: "HTTP $code"
                    return@runCatching CloudPanelVerifyResult(false, error = msg)
                }
                val sub = json.optJSONObject("result")?.optString("subdomain") ?: ""
                CloudPanelVerifyResult(true, subdomain = sub)
            }.getOrElse {
                CloudPanelVerifyResult(false, error = it.message ?: "Network error")
            }
        }

    suspend fun probeHealth(healthUrl: String): CloudPanelHealthResult =
        withContext(Dispatchers.IO) {
            val url = healthUrl.trim()
            if (!url.startsWith("https://", ignoreCase = true)) {
                return@withContext CloudPanelHealthResult(false, error = "Health URL must use https://")
            }
            runCatching {
                val t0 = System.currentTimeMillis()
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                }
                val code = conn.responseCode
                val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader()?.use { it.readText() }.orEmpty()
                conn.disconnect()
                val rtt = (System.currentTimeMillis() - t0).coerceAtLeast(1L)
                val j = runCatching { JSONObject(body) }.getOrNull()
                CloudPanelHealthResult(
                    ok = code in 200..299 && (j?.optBoolean("ok", false) == true),
                    status = code,
                    rttMs = rtt,
                    colo = j?.optString("colo").orEmpty(),
                    kvBound = j?.optBoolean("kvBound", false) ?: false,
                    usersCount = j?.optInt("users", 0) ?: 0
                )
            }.getOrElse {
                CloudPanelHealthResult(false, error = it.message ?: "Health check failed")
            }
        }

    suspend fun pushLiveSettings(
        panelUrl: String,
        adminToken: String,
        settings: JSONObject
    ): CloudPanelPushResult = withContext(Dispatchers.IO) {
        val base = panelUrl.trim().trimEnd('/')
        val tok = adminToken.trim()
        if (!base.startsWith("https://", ignoreCase = true)) {
            return@withContext CloudPanelPushResult(false, error = "Panel URL must use https://")
        }
        if (tok.isEmpty()) {
            return@withContext CloudPanelPushResult(false, error = "Admin Token required")
        }
        runCatching {
            val payload = settings.toString().toByteArray(Charsets.UTF_8)
            val conn = (URL("$base/api/settings").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10000
                readTimeout = 10000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $tok")
                setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                setRequestProperty("Content-Length", payload.size.toString())
            }
            conn.outputStream.use { it.write(payload) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            conn.disconnect()
            val j = runCatching { JSONObject(text) }.getOrNull()
            if (code in 200..299 && j?.optBoolean("ok", true) != false) {
                CloudPanelPushResult(true)
            } else {
                CloudPanelPushResult(false, error = j?.optString("error").takeIf { !it.isNullOrBlank() } ?: "HTTP $code")
            }
        }.getOrElse {
            CloudPanelPushResult(false, error = it.message ?: "Push failed")
        }
    }

    suspend fun deployWorker(req: CloudPanelDeployRequest): SayebanCloudPanelBundle =
        withContext(Dispatchers.IO) {
            val acc = req.accountId.trim()
            val tok = req.apiToken.trim()
            val name = req.workerName.trim().lowercase().ifEmpty { "sayeban-cloud-edge" }
            if (!ACCOUNT_ID_RE.matches(acc)) {
                return@withContext generateBundle(workerName = name).copy(error = "Invalid Cloudflare Account ID")
            }
            if (tok.length < 20) {
                return@withContext generateBundle(workerName = name).copy(error = "Invalid Cloudflare API Token")
            }
            if (!WORKER_NAME_RE.matches(name)) {
                return@withContext generateBundle(workerName = name).copy(error = "Worker name must be lowercase alphanumeric + hyphens")
            }

            var subdomain = ""
            runCatching {
                val (c, t) = cfRequest("GET", "/client/v4/accounts/$acc/workers/subdomain", tok)
                if (c in 200..299) {
                    subdomain = JSONObject(t).optJSONObject("result")?.optString("subdomain") ?: ""
                }
            }
            val inferredHost = req.workerHost.trim().ifEmpty {
                if (subdomain.isNotEmpty()) "$name.$subdomain.workers.dev" else "$name.workers.dev"
            }
            val bundle = generateBundle(
                workerName = name,
                workerHost = inferredHost,
                cleanIps = req.cleanIps,
                proxyIp = req.proxyIp,
                proxyIps = req.proxyIps,
                themeId = req.themeId,
                utlsFp = req.utlsFp,
                alpn = req.alpn,
                fragment = req.fragment,
                egressLabel = req.egressLabel,
                enableVless = req.enableVless,
                enableTrojan = req.enableTrojan,
                enableCoverPage = req.enableCoverPage,
                defaultLang = req.defaultLang,
                ports = req.ports,
                fragmentHint = req.fragmentHint
            )

            var kvId: String? = null
            if (req.enableKv) {
                runCatching {
                    val kvTitle = "$name-sayeban-kv"
                    val (lc, lt) = cfRequest("GET", "/client/v4/accounts/$acc/storage/kv/namespaces?per_page=100", tok)
                    if (lc in 200..299) {
                        val arr = JSONObject(lt).optJSONArray("result")
                        if (arr != null) {
                            for (i in 0 until arr.length()) {
                                val obj = arr.optJSONObject(i)
                                if (obj != null && obj.optString("title") == kvTitle) {
                                    kvId = obj.optString("id")
                                    break
                                }
                            }
                        }
                    }
                    if (kvId.isNullOrBlank()) {
                        val body = JSONObject().put("title", kvTitle).toString().toByteArray(Charsets.UTF_8)
                        val (cc, ct) = cfRequest("POST", "/client/v4/accounts/$acc/storage/kv/namespaces", tok, body)
                        if (cc in 200..299) {
                            kvId = JSONObject(ct).optJSONObject("result")?.optString("id")
                        }
                    }
                }
            }

            return@withContext runCatching {
                val (contentType, mpBody) = buildMultipartWorkerBody(bundle.script, kvId)
                val (code, text) = cfRequest("PUT", "/client/v4/accounts/$acc/workers/scripts/$name", tok, mpBody, contentType)
                val json = JSONObject(text)
                if (code !in 200..299 || !json.optBoolean("success", true)) {
                    val msg = json.optJSONArray("errors")?.optJSONObject(0)?.optString("message") ?: "HTTP $code"
                    return@runCatching bundle.copy(deployed = false, error = msg)
                }
                runCatching {
                    val pubBody = JSONObject().put("enabled", true).toString().toByteArray(Charsets.UTF_8)
                    cfRequest("POST", "/client/v4/accounts/$acc/workers/scripts/$name/subdomain", tok, pubBody)
                }
                bundle.copy(deployed = true, kvBound = !kvId.isNullOrBlank(), error = "")
            }.getOrElse {
                bundle.copy(deployed = false, error = it.message ?: "Deploy failed")
            }
        }
}
