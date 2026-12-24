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
    val subSingboxUrl: String,
    val subClashUrl: String,
    val proxyIp: String,
    val cleanIps: List<String>,
    val ports: List<Int>,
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
    val themeId: String = "midnight-teal",
    val enableVless: Boolean = true,
    val enableTrojan: Boolean = true,
    val enableCoverPage: Boolean = true,
    val enableKv: Boolean = true,
    val ports: List<Int> = listOf(443, 2053, 8443),
    val defaultLang: String = "fa",
    val importNodes: Boolean = true
)

data class CloudPanelVerifyResult(
    val ok: Boolean,
    val subdomain: String = "",
    val error: String = ""
)

/**
 * Dedicated Sayeban Cloud Panel v4.0 generator & 1-click Cloudflare Worker deployer.
 * Supports VLESS-WS (0-RTT), Trojan-WS (SHA-224), ProxyIP fallback, multi-port TLS,
 * dynamic URI/sing-box/Clash subscriptions, embedded Sayeban-themed FA/EN web admin UI,
 * and optional SAYEBAN_KV persistence.
 */
object SayebanCloudPanel {

    val CLOUDFLARE_TLS_PORTS: List<Int> = listOf(443, 2053, 2083, 2087, 2096, 8443)

    val THEME_PALETTES: Map<String, SayebanCloudThemePalette> = mapOf(
        "midnight-teal" to SayebanCloudThemePalette("midnight-teal", "#050810", "#0d1526", "#2dd4bf", "#eef4ff", "#94a3b8"),
        "obsidian-violet" to SayebanCloudThemePalette("obsidian-violet", "#070511", "#141028", "#a78bfa", "#f3f0ff", "#a5b4fc"),
        "emerald-cyber" to SayebanCloudThemePalette("emerald-cyber", "#030b08", "#0b241a", "#10b981", "#ecfdf5", "#6ee7b7"),
        "amber-carbon" to SayebanCloudThemePalette("amber-carbon", "#0d0a07", "#221a12", "#f59e0b", "#fef3c7", "#d6d3d1"),
        "royal-obsidian" to SayebanCloudThemePalette("royal-obsidian", "#080706", "#1c1813", "#d4af37", "#fafaf9", "#d6d3d1"),
        "daylight-crisp" to SayebanCloudThemePalette("daylight-crisp", "#f1f5f9", "#ffffff", "#0d9488", "#0f172a", "#475569"),
        "crimson-ops" to SayebanCloudThemePalette("crimson-ops", "#100406", "#220b10", "#f43f5e", "#fff1f2", "#fda4af"),
        "aurora-jade" to SayebanCloudThemePalette("aurora-jade", "#04120e", "#0b2921", "#34d399", "#ecfdf5", "#99f6e4")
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
        themeId: String = "midnight-teal",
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
        val finalProxyIp = sanitizeHost(proxyIp, "")
        val resolvedCleanIps = cleanIps
            .map { sanitizeHost(it, "") }
            .filter { it.isNotEmpty() }
            .distinct()
            .take(12)
            .ifEmpty { listOf(displayHost) }
        val finalPorts = ports.filter { CLOUDFLARE_TLS_PORTS.contains(it) }.distinct().ifEmpty { listOf(443) }
        val pal = THEME_PALETTES[themeId] ?: THEME_PALETTES.getValue("midnight-teal")
        val isFa = defaultLang != "en"

        val cfgJson = JSONObject().apply {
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
            put("cleanIps", JSONArray(resolvedCleanIps))
            put("ports", JSONArray(finalPorts))
            put("protocols", JSONObject().apply {
                put("vless", enableVless)
                put("trojan", enableTrojan)
            })
            put("fragmentHint", fragmentHint)
            put("coverPage", enableCoverPage)
        }

        val panelHtml = buildString {
            append("<!doctype html><html lang=\"").append(if (isFa) "fa" else "en")
            append("\" dir=\"").append(if (isFa) "rtl" else "ltr").append("\"><head><meta charset=utf-8>")
            append("<meta name=viewport content=\"width=device-width,initial-scale=1\">")
            append("<title>Sayeban Cloud Panel</title><style>")
            append(":root{--bg:").append(pal.bg).append(";--card:").append(pal.card)
            append(";--acc:").append(pal.accent).append(";--txt:").append(pal.text)
            append(";--mut:").append(pal.muted).append(";--brd:rgba(148,163,184,.22)}")
            append("*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,sans-serif;background:var(--bg);color:var(--txt);padding:20px}")
            append(".wrap{max-width:900px;margin:0 auto;display:grid;gap:12px}.card{background:var(--card);border:1px solid var(--brd);border-radius:14px;padding:16px}")
            append(".btn{cursor:pointer;border:0;border-radius:10px;padding:8px 12px;background:var(--acc);color:#041016;font-weight:700}")
            append(".inp{width:100%;padding:8px;border-radius:10px;border:1px solid var(--brd);background:rgba(0,0,0,.22);color:var(--txt);direction:ltr;font-family:monospace}")
            append("</style></head><body><div class=wrap><div class=card><h2>Sayeban Cloud Panel</h2>")
            append("<p>").append(if (isFa) "پنل ابری اختصاصی سایه‌بان روی Cloudflare Edge" else "Dedicated Sayeban Cloud Panel on Cloudflare Edge").append("</p>")
            append("<input class=inp readonly value=\"").append(escapeHtml(finalSubPath)).append("\"></div></div></body></html>")
        }

        val script = buildString {
            append("// Sayeban Cloud Panel v4.0 — Dedicated Cloudflare Worker Serverless Suite\n")
            append("import { connect } from 'cloudflare:sockets';\n")
            append("const DEFAULT_CFG = ").append(cfgJson.toString(2)).append(";\n")
            append("const PANEL_HTML = ").append(JSONObject.quote(panelHtml)).append(";\n")
            append("const COVER_HTML = '<!doctype html><html><head><meta charset=utf-8><title>Edge Gateway</title></head><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#070c16;color:#dbeafe;font-family:system-ui\"><h2>Gateway Operational</h2></body></html>';\n")
            append("const safeClose = (ws) => { try { ws.close(); } catch {} };\n")
            append("const HEX = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');\n")
            append("async function loadCfg(env){\n")
            append("  const c={...DEFAULT_CFG,protocols:{...DEFAULT_CFG.protocols},cleanIps:[...DEFAULT_CFG.cleanIps],ports:[...DEFAULT_CFG.ports]};\n")
            append("  if(env&&env.UUID)c.uuid=String(env.UUID).trim().toLowerCase();\n")
            append("  if(env&&env.PROXY_IP)c.proxyIp=String(env.PROXY_IP).trim();\n")
            append("  if(env&&env.ADMIN_TOKEN)c.adminToken=String(env.ADMIN_TOKEN).trim();\n")
            append("  if(env&&env.SAYEBAN_KV){try{const s=await env.SAYEBAN_KV.get('sayeban_cfg','json');if(s&&typeof s==='object'){if(typeof s.proxyIp==='string')c.proxyIp=s.proxyIp;if(Array.isArray(s.cleanIps)&&s.cleanIps.length)c.cleanIps=s.cleanIps.slice(0,12);if(s.protocols)c.protocols={vless:s.protocols.vless!==false,trojan:s.protocols.trojan!==false};}}catch{}}\n")
            append("  return c;\n}\n")
            append("function buildLinks(cfg,host){\n")
            append("  const links=[],outbounds=[],clash=[];const wp=cfg.wsPath+'?ed=2048',tp=cfg.trojanPath+'?ed=2048';\n")
            append("  for(const ip of cfg.cleanIps){for(const port of cfg.ports){\n")
            append("    const lbl='Sayeban-'+ip+'-'+port;\n")
            append("    if(cfg.protocols.vless){links.push('vless://'+cfg.uuid+'@'+ip+':'+port+'?encryption=none&security=tls&sni='+encodeURIComponent(host)+'&fp=chrome&alpn=http%2F1.1&type=ws&host='+encodeURIComponent(host)+'&path='+encodeURIComponent(wp)+'#'+encodeURIComponent(lbl+'-VLESS'));outbounds.push({type:'vless',tag:lbl+'-VLESS',server:ip,server_port:port,uuid:cfg.uuid,tls:{enabled:true,server_name:host,alpn:['http/1.1'],utls:{enabled:true,fingerprint:'chrome'}},transport:{type:'ws',path:wp,headers:{Host:host}}});clash.push({name:lbl+'-VLESS',type:'vless',server:ip,port,uuid:cfg.uuid,tls:true,servername:host,'client-fingerprint':'chrome',network:'ws','ws-opts':{path:wp,headers:{Host:host}}});}\n")
            append("    if(cfg.protocols.trojan){links.push('trojan://'+encodeURIComponent(cfg.trojanPass)+'@'+ip+':'+port+'?security=tls&sni='+encodeURIComponent(host)+'&fp=chrome&alpn=http%2F1.1&type=ws&host='+encodeURIComponent(host)+'&path='+encodeURIComponent(tp)+'#'+encodeURIComponent(lbl+'-Trojan'));outbounds.push({type:'trojan',tag:lbl+'-Trojan',server:ip,server_port:port,password:cfg.trojanPass,tls:{enabled:true,server_name:host,alpn:['http/1.1'],utls:{enabled:true,fingerprint:'chrome'}},transport:{type:'ws',path:tp,headers:{Host:host}}});clash.push({name:lbl+'-Trojan',type:'trojan',server:ip,port,password:cfg.trojanPass,sni:host,'client-fingerprint':'chrome',network:'ws','ws-opts':{path:tp,headers:{Host:host}}});}\n")
            append("  }}return{links,outbounds,clash};\n}\n")
            append("export default { async fetch(req, env) {\n")
            append("  const url = new URL(req.url); const cfg = await loadCfg(env);\n")
            append("  if (url.pathname === '/health') return new Response(JSON.stringify({ ok:true, service:'sayeban-cloud-panel', colo:(req.cf&&req.cf.colo)||'CF', kvBound:Boolean(env&&env.SAYEBAN_KV) }), { headers:{'content-type':'application/json'} });\n")
            append("  if (url.pathname === cfg.subPath) { const b=buildLinks(cfg,url.hostname); const f=(url.searchParams.get('format')||'uri').toLowerCase(); if(f==='singbox')return new Response(JSON.stringify({log:{level:'warn'},outbounds:[...b.outbounds,{type:'direct',tag:'direct'}]},null,2),{headers:{'content-type':'application/json'}}); if(f==='clash')return new Response('proxies:\\n'+b.clash.map(x=>'  - '+JSON.stringify(x)).join('\\n'),{headers:{'content-type':'text/yaml'}}); return new Response(url.searchParams.get('b64')==='1'?btoa(b.links.join('\\n')):b.links.join('\\n'),{headers:{'content-type':'text/plain'}}); }\n")
            append("  if (url.pathname === cfg.panelPath || url.pathname === cfg.panelPath + '/') return new Response(PANEL_HTML, { headers:{'content-type':'text/html; charset=utf-8'} });\n")
            append("  if ((req.headers.get('upgrade')||'').toLowerCase()==='websocket' && (url.pathname===cfg.wsPath || url.pathname===cfg.trojanPath)) {\n")
            append("    const pair = new WebSocketPair(); const c=pair[0], s=pair[1]; s.accept();\n")
            append("    const isTr = url.pathname===cfg.trojanPath; let sock=null, ready=false;\n")
            append("    s.addEventListener('message', async (ev) => { try { const b=new Uint8Array(ev.data); if(ready&&sock){const w=sock.writable.getWriter();await w.write(b);w.releaseLock();return;} let host='',port=443,off=0,ver=0;\n")
            append("      if(!isTr){if(b.byteLength<24)return safeClose(s);const h=HEX(b.subarray(1,17));const id=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);if(id!==cfg.uuid)return safeClose(s);let i=18+b[17];if(b[i]!==1)return safeClose(s);ver=b[0];i++;port=(b[i]<<8)|b[i+1];i+=2;const at=b[i++];if(at===1){host=b.subarray(i,i+4).join('.');off=i+4;}else if(at===2){const l=b[i++];host=new TextDecoder().decode(b.subarray(i,i+l));off=i+l;}else return safeClose(s);}\n")
            append("      else{if(b.byteLength<62)return safeClose(s);const h=new TextDecoder().decode(b.subarray(0,56));if(h!==cfg.trojanHash||b[58]!==1)return safeClose(s);let i=59;const at=b[i++];if(at===1){host=b.subarray(i,i+4).join('.');i+=4;}else if(at===3){const l=b[i++];host=new TextDecoder().decode(b.subarray(i,i+l));i+=l;}else return safeClose(s);port=(b[i]<<8)|b[i+1];off=i+4;}\n")
            append("      ready=true; const dial=async(t)=>{const k=connect({hostname:t,port});const w=k.writable.getWriter();if(off<b.byteLength)await w.write(b.subarray(off));w.releaseLock();let hd=isTr;await k.readable.pipeTo(new WritableStream({write(v){if(s.readyState!==1)return;if(!hd){hd=true;const r=new Uint8Array(2+v.byteLength);r[0]=ver;r[1]=0;r.set(new Uint8Array(v),2);s.send(r);}else s.send(v);},close(){safeClose(s);},abort(){safeClose(s);}}));return k;};\n")
            append("      try{sock=await dial(host);}catch{if(cfg.proxyIp)try{sock=await dial(cfg.proxyIp);}catch{safeClose(s);}else safeClose(s);}\n")
            append("    } catch { safeClose(s); } });\n")
            append("    return new Response(null,{status:101,webSocket:c});\n  }\n")
            append("  return new Response(cfg.coverPage ? COVER_HTML : PANEL_HTML, { headers:{'content-type':'text/html; charset=utf-8'} });\n")
            append("}};\n")
        }

        val primaryIp = resolvedCleanIps.first()
        val primaryPort = finalPorts.first()
        val wsClientPath = "$finalWsPath?ed=2048"
        val trClientPath = "$finalTrojanPath?ed=2048"
        val baseUrl = "https://$displayHost"

        val vlessLink = if (enableVless) {
            "vless://$finalUuid@$primaryIp:$primaryPort?encryption=none&security=tls&sni=${urlEncode(displayHost)}&fp=chrome&alpn=http%2F1.1&type=ws&host=${urlEncode(displayHost)}&path=${urlEncode(wsClientPath)}#${urlEncode("Sayeban-$primaryIp-$primaryPort-VLESS")}"
        } else ""
        val trojanLink = if (enableTrojan) {
            "trojan://${urlEncode(finalTrojanPass)}@$primaryIp:$primaryPort?security=tls&sni=${urlEncode(displayHost)}&fp=chrome&alpn=http%2F1.1&type=ws&host=${urlEncode(displayHost)}&path=${urlEncode(trClientPath)}#${urlEncode("Sayeban-$primaryIp-$primaryPort-Trojan")}"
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
            fingerprint = "chrome",
            alpn = listOf("http/1.1"),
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
            fingerprint = "chrome",
            alpn = listOf("http/1.1"),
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
            subSingboxUrl = "$baseUrl$finalSubPath?format=singbox",
            subClashUrl = "$baseUrl$finalSubPath?format=clash",
            proxyIp = finalProxyIp,
            cleanIps = resolvedCleanIps,
            ports = finalPorts,
            enableVless = enableVless,
            enableTrojan = enableTrojan,
            script = script,
            vlessLink = vlessLink,
            trojanLink = trojanLink,
            vlessNode = vlessNode,
            trojanNode = trojanNode,
            stepsFa = listOf(
                "۱) Account ID و API Token کلودفلیر را وارد کرده و با یک کلیک روی اکانت خود مستقر کنید.",
                "۲) یا اسکریپت کامل را کپی کرده و در dash.cloudflare.com به‌عنوان Worker جدید Deploy کنید.",
                "۳) پنل اختصاصی سایه‌بان و لینک‌های اشتراک (URI / sing-box / Clash) بلافاصله فعال می‌شوند."
            ),
            stepsEn = listOf(
                "1) Enter your Cloudflare Account ID & API Token to deploy in one click.",
                "2) Or copy the generated ES Module script and deploy it on dash.cloudflare.com.",
                "3) Your dedicated Sayeban Cloud Panel and URI/sing-box/Clash subscriptions go live immediately."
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
            setRequestProperty("User-Agent", "Sayeban-Android/4.0.0")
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
                themeId = req.themeId,
                enableVless = req.enableVless,
                enableTrojan = req.enableTrojan,
                enableCoverPage = req.enableCoverPage,
                defaultLang = req.defaultLang,
                ports = req.ports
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
