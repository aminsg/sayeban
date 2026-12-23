package ir.sayeban.vpn.tools

import android.net.Uri
import android.util.Base64
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

data class WarpAccount(
    val accountId: String,
    val privateKey: String,
    val publicKey: String,
    val peerPublicKey: String,
    val endpoint: String,
    val port: Int,
    val addressV4: String,
    val addressV6: String,
    val reserved: List<Int>,
    val mtu: Int = 1280,
    val licenseKey: String = "",
    val warpPlus: Boolean = false
) {
    fun toNode(name: String = if (warpPlus) "Cloudflare WARP+" else "Cloudflare WARP"): NodeItem {
        val addrs = buildList {
            add(addressV4.ifBlank { "172.16.0.2/32" })
            if (addressV6.isNotBlank()) add(addressV6)
        }
        return NodeItem(
            name = name,
            protocol = ProtocolType.WIREGUARD,
            server = endpoint,
            port = port,
            rawUri = toShareLink(name),
            privateKey = privateKey,
            peerPublicKey = peerPublicKey,
            localAddresses = addrs,
            reserved = reserved,
            mtu = mtu
        )
    }

    fun toShareLink(name: String = "Cloudflare WARP"): String {
        val addrs = buildList {
            add(addressV4.ifBlank { "172.16.0.2/32" })
            if (addressV6.isNotBlank()) add(addressV6)
        }.joinToString(",")
        val params = mutableListOf(
            "publickey=${Uri.encode(peerPublicKey)}",
            "address=${Uri.encode(addrs)}",
            "mtu=$mtu"
        )
        if (reserved.size == 3) {
            params.add("reserved=${Uri.encode(reserved.joinToString(","))}")
        }
        return "wireguard://${Uri.encode(privateKey)}@$endpoint:$port?${params.joinToString("&")}#${Uri.encode(name)}"
    }

    fun toAmneziaWgConfig(
        jc: Int = 4,
        jmin: Int = 40,
        jmax: Int = 70,
        s1: Int = 0,
        s2: Int = 0,
        h1: Int = 1,
        h2: Int = 2,
        h3: Int = 3,
        h4: Int = 4
    ): String {
        val addrs = buildList {
            add(addressV4.ifBlank { "172.16.0.2/32" })
            if (addressV6.isNotBlank()) add(addressV6)
        }.joinToString(", ")
        return listOf(
            "[Interface]",
            "PrivateKey = $privateKey",
            "Address = $addrs",
            "DNS = 1.1.1.1, 1.0.0.1",
            "MTU = $mtu",
            "Jc = $jc",
            "Jmin = $jmin",
            "Jmax = $jmax",
            "S1 = $s1",
            "S2 = $s2",
            "H1 = $h1",
            "H2 = $h2",
            "H3 = $h3",
            "H4 = $h4",
            "",
            "[Peer]",
            "PublicKey = $peerPublicKey",
            "AllowedIPs = 0.0.0.0/0, ::/0",
            "Endpoint = $endpoint:$port",
            "PersistentKeepalive = 25"
        ).joinToString("\n")
    }
}

data class EndpointScanResult(
    val host: String,
    val port: Int,
    val ok: Boolean,
    val ms: Int?
)

data class ServerlessBundle(
    val provider: String,
    val uuid: String,
    val workerHost: String,
    val cleanIp: String,
    val wsPath: String,
    val script: String,
    val stepsFa: List<String>,
    val stepsEn: List<String>,
    val node: NodeItem?
)

object WarpTools {

    const val CF_DEFAULT_PUBKEY = "bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo="
    const val CF_DEFAULT_ENDPOINT = "engage.cloudflareclient.com"
    const val CF_DEFAULT_PORT = 2408

    val WARP_ENDPOINTS = listOf(
        "engage.cloudflareclient.com" to 2408,
        "162.159.192.1" to 2408,
        "162.159.193.1" to 2408,
        "162.159.195.1" to 2408,
        "188.114.96.1" to 2408,
        "188.114.97.1" to 2408,
        "188.114.98.1" to 2408,
        "188.114.99.1" to 2408,
        "162.159.192.1" to 500,
        "162.159.193.1" to 1701,
        "188.114.96.1" to 4500,
        "188.114.97.1" to 894
    )

    val CLOUDFLARE_CDN_IPS = listOf(
        "104.16.132.229",
        "104.16.133.229",
        "104.17.147.22",
        "104.17.148.22",
        "104.18.2.161",
        "104.18.3.161",
        "104.19.240.1",
        "104.21.16.1",
        "172.64.155.10",
        "172.67.180.50",
        "162.159.135.42",
        "162.159.136.42"
    )

    suspend fun registerWarp(
        licenseKey: String = "",
        endpoint: String = CF_DEFAULT_ENDPOINT,
        port: Int = CF_DEFAULT_PORT
    ): Result<WarpAccount> = withContext(Dispatchers.IO) {
        runCatching {
            val kp = X25519.generateKeyPair()
            val installId = randomHex(11)
            val fcmHex = randomHex(32)
            val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())

            val payload = JSONObject().apply {
                put("key", kp.publicKeyBase64)
                put("install_id", installId)
                put("fcm_token", "$installId:APA91b$fcmHex")
                put("tos", iso)
                put("model", "Android")
                put("serial_number", installId)
                put("locale", "en_US")
            }

            var data = cfRequest("POST", "/v0a2158/reg", payload)
            val accountId = data.optString("id")
            val token = data.optString("token")
            var warpPlus = false

            val cleanLicense = licenseKey.trim()
            if (cleanLicense.isNotEmpty() && accountId.isNotEmpty() && token.isNotEmpty()) {
                cfRequest(
                    "PUT",
                    "/v0a2158/reg/${Uri.encode(accountId)}/account",
                    JSONObject().put("license", cleanLicense),
                    token
                )
                data = cfRequest("GET", "/v0a2158/reg/${Uri.encode(accountId)}", null, token)
                warpPlus = data.optJSONObject("account")?.optBoolean("warp_plus", false) ?: false
            }

            val cfg = data.optJSONObject("config")
            val addrs = cfg?.optJSONObject("interface")?.optJSONObject("addresses")
            val peer = cfg?.optJSONArray("peers")?.optJSONObject(0)
            val peerEndpoint = peer?.optJSONObject("endpoint")?.optString("host").orEmpty().substringBefore(":")
            val finalEndpoint = endpoint.trim().ifBlank { peerEndpoint.ifBlank { CF_DEFAULT_ENDPOINT } }
            val reserved = decodeReserved(cfg?.optString("client_id").orEmpty())
            val v4 = addrs?.optString("v4").orEmpty().takeIf { it.isNotBlank() }?.let { "$it/32" } ?: "172.16.0.2/32"
            val v6 = addrs?.optString("v6").orEmpty().takeIf { it.isNotBlank() }?.let { "$it/128" }.orEmpty()

            WarpAccount(
                accountId = accountId,
                privateKey = kp.privateKeyBase64,
                publicKey = kp.publicKeyBase64,
                peerPublicKey = peer?.optString("public_key").orEmpty().ifBlank { CF_DEFAULT_PUBKEY },
                endpoint = finalEndpoint,
                port = port.coerceIn(1, 65535),
                addressV4 = v4,
                addressV6 = v6,
                reserved = reserved,
                mtu = 1280,
                licenseKey = cleanLicense,
                warpPlus = warpPlus
            )
        }
    }

    suspend fun scanWarpEndpoints(): List<EndpointScanResult> = coroutineScope {
        WARP_ENDPOINTS.map { (host, port) ->
            async {
                val probePort = if (port == 2408) 443 else port
                val ms = LatencyTester.tcpPing(host, probePort, timeoutMs = 2_000)
                EndpointScanResult(host = host, port = port, ok = ms != null, ms = ms)
            }
        }.awaitAll().sortedWith(
            compareByDescending<EndpointScanResult> { it.ok }.thenBy { it.ms ?: Int.MAX_VALUE }
        )
    }

    suspend fun scanCleanCloudflareIps(
        port: Int = 443,
        extraIps: List<String> = emptyList()
    ): List<EndpointScanResult> = coroutineScope {
        val list = (CLOUDFLARE_CDN_IPS + extraIps)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
        list.map { host ->
            async {
                val ms = LatencyTester.tcpPing(host, port.coerceIn(1, 65535), timeoutMs = 2_200)
                EndpointScanResult(host = host, port = port, ok = ms != null, ms = ms)
            }
        }.awaitAll().sortedWith(
            compareByDescending<EndpointScanResult> { it.ok }.thenBy { it.ms ?: Int.MAX_VALUE }
        )
    }

    fun generateServerlessBundle(
        provider: String,
        workerHost: String,
        uuidInput: String = "",
        cleanIpInput: String = "",
        wsPathInput: String = ""
    ): ServerlessBundle {
        val prov = when (provider.lowercase()) {
            "deno" -> "deno"
            "huggingface" -> "huggingface"
            else -> "cloudflare"
        }
        val cleanHost = workerHost.trim()
            .removePrefix("https://")
            .removePrefix("http://")
            .substringBefore("/")
        val finalUuid = if (UUID_RE.matches(uuidInput.trim())) uuidInput.trim().lowercase() else UUID.randomUUID().toString()
        val rawPath = wsPathInput.trim().ifBlank { "/assets-${randomHex(4)}" }
        val normalizedPath = if (rawPath.startsWith("/")) rawPath else "/$rawPath"
        val defaultDomain = when (prov) {
            "deno" -> "my-sayeban.deno.dev"
            "huggingface" -> "youruser-sayeban.hf.space"
            else -> "my-edge.example.com"
        }
        val targetDomain = cleanHost.ifBlank { defaultDomain }
        val connectIp = cleanIpInput.trim().ifBlank {
            if (prov == "cloudflare") CLOUDFLARE_CDN_IPS.first() else targetDomain
        }

        val script = when (prov) {
            "deno" -> buildDenoScript(finalUuid, normalizedPath)
            "huggingface" -> buildHuggingFaceDockerfile(finalUuid, normalizedPath)
            else -> buildCloudflareWorkerScript(finalUuid, normalizedPath)
        }

        val node = if (cleanHost.isNotBlank()) {
            val clientPath = if (prov == "cloudflare") "$normalizedPath?ed=2048" else normalizedPath
            val namePrefix = when (prov) {
                "deno" -> "Deno Deploy"
                "huggingface" -> "HF Space"
                else -> "CF Edge"
            }
            NodeItem(
                name = "$namePrefix ($cleanHost)",
                protocol = ProtocolType.VLESS,
                server = connectIp,
                port = 443,
                uuid = finalUuid,
                network = "ws",
                path = clientPath,
                host = cleanHost,
                tls = true,
                sni = cleanHost,
                alpn = listOf("http/1.1"),
                fingerprint = "chrome",
                rawUri = "vless://$finalUuid@$connectIp:443?encryption=none&security=tls&sni=${Uri.encode(cleanHost)}&fp=chrome&alpn=http%2F1.1&type=ws&host=${Uri.encode(cleanHost)}&path=${Uri.encode(clientPath)}#${Uri.encode("$namePrefix ($cleanHost)")}"
            )
        } else null

        val stepsFa = when (prov) {
            "deno" -> listOf(
                "۱) وارد dash.deno.com شوید و یک Playground رایگان بسازید.",
                "۲) کد main.ts زیر را جای‌گذاری و Save & Deploy کنید.",
                "۳) دامنه *.deno.dev را بالا وارد کرده و دکمه ساخت و افزودن را بزنید."
            )
            "huggingface" -> listOf(
                "۱) در huggingface.co/spaces یک Space جدید با نوع Docker (Blank) بسازید.",
                "۲) فایل Dockerfile را با محتوای زیر ذخیره کنید تا کانتینر اجرا شود.",
                "۳) دامنه *.hf.space را بالا وارد کرده و دکمه ساخت و افزودن را بزنید."
            )
            else -> listOf(
                "۱) وارد dash.cloudflare.com شوید و یک Worker جدید بسازید.",
                "۲) کد پیش‌فرض را پاک کرده و اسکریپت زیر را Deploy کنید.",
                "۳) دامنه Worker (یا دامنه شخصی روی کلودفلیر) را بالا وارد کنید و دکمه ساخت و افزودن را بزنید."
            )
        }

        val stepsEn = when (prov) {
            "deno" -> listOf(
                "1) Open dash.deno.com and create a free Playground.",
                "2) Paste main.ts below and click Save & Deploy.",
                "3) Enter your *.deno.dev host above and tap Generate & Add."
            )
            "huggingface" -> listOf(
                "1) Create a Blank Docker Space on huggingface.co/spaces.",
                "2) Add this Dockerfile and wait for the Space to start.",
                "3) Enter your *.hf.space domain above and tap Generate & Add."
            )
            else -> listOf(
                "1) Open dash.cloudflare.com and create a Worker.",
                "2) Replace starter code with the script below and click Deploy.",
                "3) Enter your Worker/custom domain above and tap Generate & Add."
            )
        }

        return ServerlessBundle(
            provider = prov,
            uuid = finalUuid,
            workerHost = targetDomain,
            cleanIp = connectIp,
            wsPath = normalizedPath,
            script = script,
            stepsFa = stepsFa,
            stepsEn = stepsEn,
            node = node
        )
    }

    private fun buildCloudflareWorkerScript(uuid: String, wsPath: String): String {
        val encKey = b64(uuid.replace("-", ""))
        val encRoute = b64(wsPath)
        val encRelay = b64("cdn.xn--b6gac.eu.org")
        return """
import { connect } from "cloudflare:sockets";
const _k = atob("$encKey");
const _r = atob("$encRoute");
const _h = atob("$encRelay");
const _ok = (s) => { try { if (s && s.readyState === 1) s.close(); } catch {} };
const _hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const _b64u = (raw) => {
  if (!raw) return null;
  try {
    const n = raw.replace(/-/g, "+").replace(/_/g, "/");
    const pad = n.length % 4 ? n + "=".repeat(4 - (n.length % 4)) : n;
    const bin = atob(pad);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch { return null; }
};
const _parse = (chunk) => {
  if (!chunk || chunk.byteLength < 24 || _hex(chunk.subarray(1, 17)) !== _k) return null;
  const cmdIdx = 18 + chunk[17];
  if (cmdIdx + 4 >= chunk.byteLength || chunk[cmdIdx] !== 1) return null;
  const port = (chunk[cmdIdx + 1] << 8) | chunk[cmdIdx + 2];
  let idx = cmdIdx + 3;
  const kind = chunk[idx++];
  let addr = "";
  if (kind === 1) { addr = chunk.subarray(idx, idx + 4).join("."); idx += 4; }
  else if (kind === 2) { const len = chunk[idx++]; addr = new TextDecoder().decode(chunk.subarray(idx, idx + len)); idx += len; }
  else if (kind === 3) {
    const parts = [];
    for (let i = 0; i < 8; i++) parts.push(((chunk[idx + i * 2] << 8) | chunk[idx + i * 2 + 1]).toString(16));
    addr = parts.join(":"); idx += 16;
  } else return null;
  return { ver: chunk[0], addr, port, payload: chunk.subarray(idx) };
};
async function _open(host, port, firstChunk, ws, ver) {
  let sock = null, got = false;
  const pipe = async (h) => {
    sock = connect({ hostname: h, port });
    const w = sock.writable.getWriter();
    if (firstChunk.byteLength) await w.write(firstChunk);
    w.releaseLock();
    let headSent = false;
    await sock.readable.pipeTo(new WritableStream({
      write(v) {
        got = true;
        if (ws.readyState !== 1) return;
        if (!headSent) { headSent = true; const out = new Uint8Array(2 + v.byteLength); out[0] = ver; out[1] = 0; out.set(new Uint8Array(v), 2); ws.send(out); }
        else ws.send(v);
      },
      close() { _ok(ws); }, abort() { _ok(ws); }
    }));
  };
  try { await pipe(host); if (!got && host !== _h) await pipe(_h); }
  catch { try { await pipe(_h); } catch { _ok(ws); } }
  return sock;
}
export default {
  async fetch(req) {
    const u = new URL(req.url);
    if ((req.headers.get("upgrade") || "").toLowerCase() !== "websocket" || u.pathname !== _r) {
      return new Response("Edge Service OK", { status: 200 });
    }
    const [cli, srv] = Object.values(new WebSocketPair());
    srv.accept();
    const early = _b64u(req.headers.get("sec-websocket-protocol") || "");
    let active = null, ready = false, chain = Promise.resolve();
    const handle = async (data) => {
      const buf = new Uint8Array(data);
      if (ready && active) { try { const w = active.writable.getWriter(); await w.write(buf); w.releaseLock(); } catch { _ok(srv); } return; }
      const meta = _parse(buf);
      if (!meta) { _ok(srv); return; }
      ready = true;
      active = await _open(meta.addr, meta.port, meta.payload, srv, meta.ver);
    };
    if (early && early.byteLength) chain = chain.then(() => handle(early));
    srv.addEventListener("message", (ev) => { chain = chain.then(() => handle(ev.data)).catch(() => _ok(srv)); });
    srv.addEventListener("close", () => { try { active && active.close(); } catch {} });
    srv.addEventListener("error", () => _ok(srv));
    return new Response(null, { status: 101, webSocket: cli });
  }
};
        """.trimIndent()
    }

    private fun buildDenoScript(uuid: String, wsPath: String): String = """
// Sayeban Deno Deploy VLESS-WS (main.ts)
const USER_ID = "$uuid";
const WS_PATH = "$wsPath";
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.headers.get("upgrade") !== "websocket" || url.pathname !== WS_PATH) {
    return new Response("Sayeban Deno Edge OK", { status: 200 });
  }
  const { socket, response } = Deno.upgradeWebSocket(req);
  let conn: Deno.TcpConn | null = null;
  let parsed = false;
  socket.onmessage = async (ev) => {
    const chunk = new Uint8Array(ev.data as ArrayBuffer);
    if (conn && parsed) { await conn.write(chunk); return; }
    if (chunk.byteLength < 24) { socket.close(); return; }
    const hex = [...chunk.slice(1, 17)].map(b => b.toString(16).padStart(2, "0")).join("");
    const id = `${'$'}{hex.slice(0,8)}-${'$'}{hex.slice(8,12)}-${'$'}{hex.slice(12,16)}-${'$'}{hex.slice(16,20)}-${'$'}{hex.slice(20)}`;
    if (id !== USER_ID) { socket.close(); return; }
    const optLen = chunk[17]; const cmd = chunk[18 + optLen];
    if (cmd !== 1) { socket.close(); return; }
    const pIdx = 19 + optLen; const port = (chunk[pIdx] << 8) | chunk[pIdx + 1];
    let aIdx = pIdx + 2; const aType = chunk[aIdx++]; let hostname = "";
    if (aType === 1) { hostname = chunk.slice(aIdx, aIdx + 4).join("."); aIdx += 4; }
    else if (aType === 2) { const len = chunk[aIdx++]; hostname = new TextDecoder().decode(chunk.slice(aIdx, aIdx + len)); aIdx += len; }
    else { socket.close(); return; }
    socket.send(new Uint8Array([chunk[0], 0])); parsed = true;
    conn = await Deno.connect({ hostname, port });
    if (chunk.byteLength > aIdx) await conn.write(chunk.slice(aIdx));
    (async () => { const buf = new Uint8Array(32768); try { while (true) { const n = await conn!.read(buf); if (n === null) break; socket.send(buf.slice(0, n)); } } catch {} finally { try { socket.close(); } catch {} } })();
  };
  socket.onclose = () => { try { conn?.close(); } catch {} };
  return response;
});
    """.trimIndent()

    private fun buildHuggingFaceDockerfile(uuid: String, wsPath: String): String = """
FROM ghcr.io/sagernet/sing-box:v1.11.4
RUN apk add --no-cache ca-certificates
ENV UUID=$uuid WS_PATH=$wsPath
RUN printf '{"log":{"level":"warn"},"inbounds":[{"type":"vless","listen":"::","listen_port":7860,"users":[{"uuid":"'${'$'}UUID'"}],"transport":{"type":"ws","path":"'${'$'}WS_PATH'"}}],"outbounds":[{"type":"direct"}]}' > /etc/sing-box/config.json
EXPOSE 7860
ENTRYPOINT ["sing-box", "run", "-c", "/etc/sing-box/config.json"]
    """.trimIndent()

    private fun cfRequest(method: String, path: String, body: JSONObject?, token: String = ""): JSONObject {
        val conn = (URL("https://api.cloudflareclient.com$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 12_000
            readTimeout = 15_000
            setRequestProperty("User-Agent", "okhttp/3.12.1")
            setRequestProperty("CF-Client-Version", "a-6.10-2158")
            setRequestProperty("Accept", "application/json")
            if (token.isNotBlank()) setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }
        try {
            if (body != null) {
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(raw) }.getOrDefault(JSONObject())
            if (code !in 200..299) {
                val errMsg = json.optJSONArray("errors")?.optJSONObject(0)?.optString("message").orEmpty()
                    .ifBlank { "Cloudflare API HTTP $code" }
                error(errMsg)
            }
            return json
        } finally {
            conn.disconnect()
        }
    }

    private fun decodeReserved(clientIdB64: String): List<Int> {
        if (clientIdB64.isBlank()) return emptyList()
        return runCatching {
            val bytes = Base64.decode(clientIdB64, Base64.DEFAULT)
            if (bytes.size >= 3) listOf(bytes[0].toInt() and 0xFF, bytes[1].toInt() and 0xFF, bytes[2].toInt() and 0xFF)
            else emptyList()
        }.getOrDefault(emptyList())
    }

    private fun b64(s: String): String = Base64.encodeToString(s.toByteArray(Charsets.UTF_8), Base64.NO_WRAP)

    private fun randomHex(byteCount: Int): String {
        val bytes = ByteArray(byteCount)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    private val UUID_RE = Regex("""^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$""", RegexOption.IGNORE_CASE)
}
