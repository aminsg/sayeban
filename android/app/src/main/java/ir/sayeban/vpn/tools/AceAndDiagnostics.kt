package ir.sayeban.vpn.tools

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.SayebanSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.Socket
import java.net.URL
import java.security.SecureRandom
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlin.math.ln
import kotlin.math.sqrt

data class AiServiceCheckResult(
    val id: String,
    val name: String,
    val status: String, // ok, blocked_403, geo_or_captcha, timeout, error
    val httpCode: Int,
    val latencyMs: Int,
    val detail: String
)

data class LeakAndQuicReport(
    val exitIpv4: String,
    val exitIpv6: String,
    val osDnsIp: String,
    val dohDnsIp: String,
    val dnsPoisonSuspected: Boolean,
    val quicUdp443Open: Boolean,
    val tcp443Ms: Int?,
    val udp443Ms: Int?,
    val summaryFa: String,
    val summaryEn: String
)

data class CidrSweepItem(
    val ip: String,
    val tcpMs: Int?,
    val tlsMs: Int?,
    val ok: Boolean
)

data class RuleConflictItem(
    val type: String, // overlap, duplicate, shadow, ir_conflict
    val domain: String,
    val detailFa: String,
    val detailEn: String
)

data class AceHistoryEntry(
    val nodeId: String,
    val ewmaMs: Double,
    val alpha: Double, // success pseudo-count
    val beta: Double   // failure pseudo-count
)

data class AceAutoPilotReport(
    val networkKind: String,
    val dnsPoisoned: Boolean,
    val sniInterference: Boolean,
    val quicBlocked: Boolean,
    val winnerNode: NodeItem?,
    val winnerScoreMs: Int?,
    val checkedCount: Int,
    val summaryFa: String,
    val summaryEn: String
)

object AceAndDiagnostics {

    private val rng = SecureRandom()

    private fun aiTargets() = listOf(
        Triple("google", "Google", "https://www.google.com/generate_204"),
        Triple("gemini", "Gemini", "https://gemini.google.com/"),
        Triple("openai", "ChatGPT / OpenAI", "https://chatgpt.com/"),
        Triple("claude", "Claude", "https://claude.ai/"),
        Triple("youtube", "YouTube", "https://www.youtube.com/generate_204")
    )

    suspend fun checkAi403(useLocalProxyPort: Int? = null): List<AiServiceCheckResult> =
        coroutineScope {
            val proxy = if (useLocalProxyPort != null && useLocalProxyPort in 1024..65535) {
                Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", useLocalProxyPort))
            } else {
                Proxy.NO_PROXY
            }
            aiTargets().map { (id, name, url) ->
                async(Dispatchers.IO) {
                    val t0 = System.currentTimeMillis()
                    var conn: HttpURLConnection? = null
                    try {
                        conn = (URL(url).openConnection(proxy) as HttpURLConnection).apply {
                            connectTimeout = 6_000
                            readTimeout = 7_000
                            instanceFollowRedirects = true
                            requestMethod = "GET"
                            setRequestProperty(
                                "User-Agent",
                                "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
                            )
                        }
                        val code = conn.responseCode
                        val ms = (System.currentTimeMillis() - t0).toInt()
                        val body = runCatching {
                            val stream = if (code in 200..399) conn.inputStream else conn.errorStream
                            stream?.bufferedReader(Charsets.UTF_8)?.use { r ->
                                val buf = CharArray(2048)
                                val n = r.read(buf)
                                if (n > 0) String(buf, 0, n) else ""
                            }.orEmpty()
                        }.getOrDefault("")
                        val lower = body.lowercase()
                        val (st, detail) = when {
                            code == 403 -> "blocked_403" to "HTTP 403 Forbidden"
                            code == 451 || lower.contains("not available in your country") ||
                                lower.contains("unsupported_country") -> "geo_or_captcha" to "Geo-restricted"
                            lower.contains("cf-chl") || lower.contains("recaptcha") ||
                                lower.contains("unusual traffic") -> "geo_or_captcha" to "Captcha / Challenge"
                            code in 200..399 -> "ok" to "HTTP $code"
                            else -> "error" to "HTTP $code"
                        }
                        AiServiceCheckResult(id, name, st, code, ms, detail)
                    } catch (e: Throwable) {
                        val ms = (System.currentTimeMillis() - t0).toInt()
                        AiServiceCheckResult(
                            id,
                            name,
                            "timeout",
                            0,
                            ms,
                            (e.message ?: "Connection failed").take(80)
                        )
                    } finally {
                        conn?.disconnect()
                    }
                }
            }.awaitAll()
        }

    suspend fun runLeakAndQuicAudit(
        testDomain: String = "youtube.com",
        useLocalProxyPort: Int? = null
    ): LeakAndQuicReport = withContext(Dispatchers.IO) {
        val proxy = if (useLocalProxyPort != null && useLocalProxyPort in 1024..65535) {
            Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", useLocalProxyPort))
        } else {
            Proxy.NO_PROXY
        }

        val exitV4 = fetchSimpleText("https://api.ipify.org", proxy) ?: ""
        val exitV6 = fetchSimpleText("https://api64.ipify.org", proxy)
            ?.takeIf { it.contains(':') } ?: ""

        val osIp = runCatching { InetAddress.getByName(testDomain).hostAddress.orEmpty() }.getOrDefault("")
        val dohIp = queryDohA(testDomain, proxy).orEmpty()
        val poisoned = osIp.isNotBlank() && dohIp.isNotBlank() && (
            osIp.startsWith("10.10.34.") ||
                osIp == "0.0.0.0" ||
                osIp == "127.0.0.1" ||
                (osIp.startsWith("10.") && !dohIp.startsWith("10."))
            )

        val tcpMs = LatencyTester.tcpPing("1.1.1.1", 443, timeoutMs = 2_500)
        val udpMs = probeUdpQuic443("1.1.1.1", 443, timeoutMs = 2_000)

        val faParts = mutableListOf<String>()
        val enParts = mutableListOf<String>()
        if (poisoned) {
            faParts.add("احتمال مسمومیت DNS بالا ($osIp در برابر DoH $dohIp)")
            enParts.add("DNS poisoning suspected ($osIp vs DoH $dohIp)")
        } else {
            faParts.add("مسمومیت آشکار DNS دیده نشد")
            enParts.add("No obvious DNS poisoning detected")
        }
        if (udpMs == null && tcpMs != null) {
            faParts.add("UDP/443 (QUIC/Hysteria2) مسدود یا بی‌جواب است")
            enParts.add("UDP/443 (QUIC/Hysteria2) appears blocked/dropped")
        } else if (udpMs != null) {
            faParts.add("QUIC روی UDP/443 فعال (${udpMs}ms)")
            enParts.add("QUIC UDP/443 responded (${udpMs}ms)")
        }
        if (exitV6.isNotBlank()) {
            faParts.add("IPv6 فعال: $exitV6")
            enParts.add("IPv6 active: $exitV6")
        }

        LeakAndQuicReport(
            exitIpv4 = exitV4,
            exitIpv6 = exitV6,
            osDnsIp = osIp,
            dohDnsIp = dohIp,
            dnsPoisonSuspected = poisoned,
            quicUdp443Open = udpMs != null,
            tcp443Ms = tcpMs,
            udp443Ms = udpMs,
            summaryFa = faParts.joinToString(" · "),
            summaryEn = enParts.joinToString(" · ")
        )
    }

    suspend fun sweepCidr(
        cidrOrIps: String,
        port: Int = 443,
        sni: String = "www.cloudflare.com",
        maxCount: Int = 32
    ): List<CidrSweepItem> = coroutineScope {
        val ips = expandCidrOrList(cidrOrIps, maxCount.coerceIn(1, 64))
        ips.map { ip ->
            async(Dispatchers.IO) {
                val tcpMs = LatencyTester.tcpPing(ip, port, timeoutMs = 1_500)
                if (tcpMs == null) {
                    CidrSweepItem(ip, null, null, false)
                } else {
                    val tlsMs = probeTlsHandshake(ip, port, sni, timeoutMs = 2_200)
                    CidrSweepItem(ip, tcpMs, tlsMs, tlsMs != null || tcpMs > 0)
                }
            }
        }.awaitAll().sortedWith(
            compareBy<CidrSweepItem> { !it.ok }
                .thenBy { it.tlsMs ?: Int.MAX_VALUE }
                .thenBy { it.tcpMs ?: Int.MAX_VALUE }
        )
    }

    fun lintRules(settings: SayebanSettings): List<RuleConflictItem> {
        fun parse(raw: String) = raw.split(',', '\n', ';', ' ')
            .map { it.trim().lowercase().removePrefix("*.") }
            .filter { it.isNotEmpty() && it.contains('.') }

        val directRaw = parse(settings.customDirectDomains)
        val proxyRaw = parse(settings.customProxyDomains)
        val blockRaw = parse(settings.customBlockDomains)
        val out = mutableListOf<RuleConflictItem>()

        fun checkDup(list: List<String>, label: String) {
            val seen = mutableSetOf<String>()
            for (d in list) {
                if (!seen.add(d)) {
                    out.add(RuleConflictItem("duplicate", d, "دامنه تکراری در $label", "Duplicate domain in $label"))
                }
            }
        }
        checkDup(directRaw, "direct")
        checkDup(proxyRaw, "proxy")
        checkDup(blockRaw, "block")

        val direct = directRaw.toSet()
        val proxy = proxyRaw.toSet()
        val block = blockRaw.toSet()

        for (d in direct.intersect(proxy)) {
            out.add(RuleConflictItem("overlap", d, "تداخل هم‌زمان در direct و proxy", "Conflict: in both direct & proxy"))
        }
        for (d in direct.intersect(block)) {
            out.add(RuleConflictItem("overlap", d, "تداخل هم‌زمان در direct و block", "Conflict: in both direct & block"))
        }
        for (d in proxy.intersect(block)) {
            out.add(RuleConflictItem("overlap", d, "تداخل هم‌زمان در proxy و block", "Conflict: in both proxy & block"))
        }
        for (p in proxy) {
            if (p.endsWith(".ir") && settings.routingMode == ir.sayeban.vpn.model.RoutingMode.BYPASS_LAN_AND_IR) {
                out.add(RuleConflictItem("ir_conflict", p, "دامنه .ir در proxy است (در حالت بایپس ایران)", ".ir domain in proxy while IR bypass is active"))
            }
            val parent = direct.firstOrNull { p.endsWith(".$it") }
            if (parent != null) {
                out.add(RuleConflictItem("shadow", p, "زیرمجموعه $parent در direct است", "Subdomain shadowed by direct rule $parent"))
            }
        }
        return out
    }

    fun autoFixRules(settings: SayebanSettings): SayebanSettings {
        fun clean(raw: String) = raw.split(',', '\n', ';', ' ')
            .map { it.trim().lowercase().removePrefix("*.") }
            .filter { it.isNotEmpty() && it.contains('.') }
            .distinct()

        val block = clean(settings.customBlockDomains)
        val blockSet = block.toSet()
        val proxy = clean(settings.customProxyDomains).filterNot { it in blockSet }
        val proxySet = proxy.toSet()
        val direct = clean(settings.customDirectDomains).filterNot { it in blockSet || it in proxySet }
        return settings.copy(
            customDirectDomains = direct.joinToString(", "),
            customProxyDomains = proxy.joinToString(", "),
            customBlockDomains = block.joinToString(", ")
        )
    }

    // --- ACE AutoPilot (Network Fingerprint + EWMA + Thompson Sampling) ---

    suspend fun runAceAutoPilot(
        context: Context,
        nodes: List<NodeItem>,
        maxCandidates: Int = 12
    ): AceAutoPilotReport = withContext(Dispatchers.IO) {
        val netKind = detectNetworkKind(context)
        val audit = runLeakAndQuicAudit("youtube.com", null)
        val sniIssue = probeTlsHandshake("104.16.132.229", 443, "www.youtube.com", 2_000) == null &&
            LatencyTester.tcpPing("104.16.132.229", 443, 1_500) != null

        if (nodes.isEmpty()) {
            return@withContext AceAutoPilotReport(
                networkKind = netKind,
                dnsPoisoned = audit.dnsPoisonSuspected,
                sniInterference = sniIssue,
                quicBlocked = !audit.quicUdp443Open,
                winnerNode = null,
                winnerScoreMs = null,
                checkedCount = 0,
                summaryFa = "سروری برای آزمایش وجود ندارد",
                summaryEn = "No servers available to evaluate"
            )
        }

        val history = loadAceHistory(context).toMutableMap()
        val candidates = nodes.take(maxCandidates.coerceAtLeast(1))
        val results = coroutineScope {
            candidates.map { node ->
                async(Dispatchers.IO) {
                    val ms = LatencyTester.tcpPing(node.server, node.port, timeoutMs = 1_800)
                    node to ms
                }
            }.awaitAll()
        }

        var bestNode: NodeItem? = null
        var bestScore = Double.MAX_VALUE
        var bestPing: Int? = null

        for ((node, ms) in results) {
            val prev = history[node.id] ?: AceHistoryEntry(node.id, 400.0, 2.0, 2.0)
            val updated = if (ms != null && ms > 0) {
                AceHistoryEntry(
                    nodeId = node.id,
                    ewmaMs = prev.ewmaMs * 0.65 + ms * 0.35,
                    alpha = (prev.alpha + 1.0).coerceAtMost(60.0),
                    beta = prev.beta
                )
            } else {
                AceHistoryEntry(
                    nodeId = node.id,
                    ewmaMs = prev.ewmaMs,
                    alpha = prev.alpha,
                    beta = (prev.beta + 1.0).coerceAtMost(60.0)
                )
            }
            history[node.id] = updated

            if (ms != null && ms > 0) {
                // Thompson-style reliability factor using Beta mean + small exploration jitter
                val successProb = sampleBetaApprox(updated.alpha, updated.beta).coerceIn(0.15, 0.99)
                val effectiveScore = (updated.ewmaMs * 0.5 + ms * 0.5) / successProb
                if (effectiveScore < bestScore) {
                    bestScore = effectiveScore
                    bestNode = node
                    bestPing = ms
                }
            }
        }
        saveAceHistory(context, history)

        val fa = if (bestNode != null) {
            "شبکه: $netKind · بهترین سرور: ${bestNode.name} (${bestPing}ms)" +
                (if (audit.dnsPoisonSuspected) " · هشدار مسمومیت DNS" else "") +
                (if (sniIssue) " · تداخل SNI (Fragment توصیه می‌شود)" else "") +
                (if (!audit.quicUdp443Open) " · UDP/QUIC محدود" else "")
        } else {
            "هیچ سروری از ${candidates.size} گزینه بررسی‌شده پاسخ نداد"
        }
        val en = if (bestNode != null) {
            "Network: $netKind · Best: ${bestNode.name} (${bestPing}ms)" +
                (if (audit.dnsPoisonSuspected) " · DNS poisoned" else "") +
                (if (sniIssue) " · SNI interference (enable Fragment)" else "") +
                (if (!audit.quicUdp443Open) " · UDP/QUIC restricted" else "")
        } else {
            "None of ${candidates.size} candidate servers responded"
        }

        AceAutoPilotReport(
            networkKind = netKind,
            dnsPoisoned = audit.dnsPoisonSuspected,
            sniInterference = sniIssue,
            quicBlocked = !audit.quicUdp443Open,
            winnerNode = bestNode,
            winnerScoreMs = bestPing,
            checkedCount = candidates.size,
            summaryFa = fa,
            summaryEn = en
        )
    }

    private fun detectNetworkKind(context: Context): String = runCatching {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return "offline"
            when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Cellular"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
                else -> "Other"
            }
        } else {
            "Active"
        }
    }.getOrDefault("Unknown")

    private fun sampleBetaApprox(alpha: Double, beta: Double): Double {
        val mean = alpha / (alpha + beta)
        val variance = (alpha * beta) / ((alpha + beta) * (alpha + beta) * (alpha + beta + 1.0))
        val std = sqrt(variance)
        // Box-Muller lightweight Gaussian perturbation around Beta mean
        val u1 = rng.nextDouble().coerceAtLeast(1e-6)
        val u2 = rng.nextDouble()
        val z = sqrt(-2.0 * ln(u1)) * kotlin.math.cos(2.0 * Math.PI * u2)
        return mean + z * std * 0.5
    }

    private fun aceFile(context: Context) = File(context.filesDir, "ace_history.json")

    private fun loadAceHistory(context: Context): Map<String, AceHistoryEntry> {
        val f = aceFile(context)
        if (!f.exists()) return emptyMap()
        return runCatching {
            val root = JSONObject(f.readText())
            val out = mutableMapOf<String, AceHistoryEntry>()
            val it = root.keys()
            while (it.hasNext()) {
                val id = it.next()
                val o = root.optJSONObject(id) ?: continue
                out[id] = AceHistoryEntry(
                    nodeId = id,
                    ewmaMs = o.optDouble("ewma", 400.0),
                    alpha = o.optDouble("a", 2.0),
                    beta = o.optDouble("b", 2.0)
                )
            }
            out
        }.getOrDefault(emptyMap())
    }

    private fun saveAceHistory(context: Context, map: Map<String, AceHistoryEntry>) {
        runCatching {
            val root = JSONObject()
            map.values.take(300).forEach { e ->
                root.put(e.nodeId, JSONObject().put("ewma", e.ewmaMs).put("a", e.alpha).put("b", e.beta))
            }
            aceFile(context).writeText(root.toString())
        }
    }

    private fun fetchSimpleText(url: String, proxy: Proxy): String? = runCatching {
        val conn = (URL(url).openConnection(proxy) as HttpURLConnection).apply {
            connectTimeout = 4_500
            readTimeout = 4_500
        }
        try {
            if (conn.responseCode in 200..299) {
                conn.inputStream.bufferedReader().use { it.readText().trim() }.take(64)
            } else null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun queryDohA(domain: String, proxy: Proxy): String? = runCatching {
        val url = "https://1.1.1.1/dns-query?name=$domain&type=A"
        val conn = (URL(url).openConnection(proxy) as HttpURLConnection).apply {
            connectTimeout = 4_500
            readTimeout = 4_500
            setRequestProperty("Accept", "application/dns-json")
        }
        try {
            if (conn.responseCode !in 200..299) return null
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val answers = JSONObject(body).optJSONArray("Answer") ?: return null
            for (i in 0 until answers.length()) {
                val a = answers.optJSONObject(i) ?: continue
                if (a.optInt("type") == 1) return a.optString("data")
            }
            null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun probeTlsHandshake(host: String, port: Int, sni: String, timeoutMs: Int): Int? = runCatching {
        val t0 = System.currentTimeMillis()
        val raw = Socket()
        raw.soTimeout = timeoutMs
        raw.connect(InetSocketAddress(host, port), timeoutMs)
        val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
        (factory.createSocket(raw, sni, port, true) as SSLSocket).use { ssl ->
            ssl.soTimeout = timeoutMs
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && sni.isNotBlank()) {
                val p = ssl.sslParameters
                p.serverNames = listOf(SNIHostName(sni))
                ssl.sslParameters = p
            }
            ssl.startHandshake()
        }
        (System.currentTimeMillis() - t0).toInt().coerceAtLeast(1)
    }.getOrNull()

    private fun probeUdpQuic443(host: String, port: Int, timeoutMs: Int): Int? = runCatching {
        val t0 = System.currentTimeMillis()
        DatagramSocket().use { sock ->
            sock.soTimeout = timeoutMs
            val packet = ByteArray(1200)
            // RFC 9000 QUIC Initial long header marker (version negotiation trigger)
            packet[0] = 0xC0.toByte()
            packet[1] = 0x00; packet[2] = 0x00; packet[3] = 0x00; packet[4] = 0x01
            packet[5] = 8 // DCID len
            ByteArray(8).also { rng.nextBytes(it) }.copyInto(packet, destinationOffset = 6)
            val addr = InetAddress.getByName(host)
            sock.send(DatagramPacket(packet, packet.size, addr, port))
            val recvBuf = ByteArray(1500)
            sock.receive(DatagramPacket(recvBuf, recvBuf.size))
            (System.currentTimeMillis() - t0).toInt().coerceAtLeast(1)
        }
    }.getOrNull()

    private fun expandCidrOrList(input: String, maxCount: Int): List<String> {
        val trimmed = input.trim()
        val m = Regex("""^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})/(\d{1,2})$""").matchEntire(trimmed)
        if (m != null) {
            val (a, b, c, d, pStr) = m.destructured
            val prefix = pStr.toIntOrNull()?.coerceIn(16, 32) ?: 24
            val base = ((a.toLong() shl 24) or (b.toLong() shl 16) or (c.toLong() shl 8) or d.toLong()) and 0xFFFFFFFFL
            val mask = if (prefix == 32) 0xFFFFFFFFL else ((0xFFFFFFFFL shl (32 - prefix)) and 0xFFFFFFFFL)
            val net = base and mask
            val totalHosts = (1L shl (32 - prefix)).coerceAtMost(4096L)
            val step = (totalHosts / maxCount.coerceAtLeast(1)).coerceAtLeast(1L)
            val out = mutableListOf<String>()
            var offset = if (totalHosts > 2) 1L else 0L
            while (offset < totalHosts && out.size < maxCount) {
                val ipLong = net + offset
                out.add(
                    "${(ipLong shr 24) and 0xFF}.${(ipLong shr 16) and 0xFF}.${(ipLong shr 8) and 0xFF}.${ipLong and 0xFF}"
                )
                offset += step
            }
            return out
        }
        return trimmed.split(',', '\n', ';', ' ')
            .map { it.trim() }
            .filter { Regex("""^\d{1,3}(\.\d{1,3}){3}$""").matches(it) }
            .distinct()
            .take(maxCount)
    }

    // --- v3.10.0 ACE v2: Quality Score (0-100), Usage Profile Scoring & Predictive Failover ---

    data class PredictiveFailoverReport(
        val riskScore: Int,
        val level: String, // low, elevated, critical
        val shouldPrepareFallback: Boolean,
        val shouldSwitch: Boolean,
        val reasonsFa: List<String>,
        val reasonsEn: List<String>
    )

    fun computeNodeQualityScore(
        node: NodeItem,
        jitterMs: Int? = null,
        lossPct: Double? = null,
        stability: Double? = null
    ): Int? {
        val ping = node.pingMs ?: return null
        if (ping <= 0) return null
        val latNorm = (1.0 - (ping.coerceAtMost(1800) / 1800.0)).coerceIn(0.0, 1.0)
        var sum = latNorm * 0.50
        var w = 0.50
        if (jitterMs != null && jitterMs >= 0) {
            sum += (1.0 - (jitterMs.coerceAtMost(300) / 300.0)).coerceIn(0.0, 1.0) * 0.20
            w += 0.20
        }
        if (lossPct != null && lossPct >= 0.0) {
            sum += (1.0 - (lossPct.coerceAtMost(50.0) / 50.0)).coerceIn(0.0, 1.0) * 0.20
            w += 0.20
        }
        if (stability != null) {
            sum += stability.coerceIn(0.0, 1.0) * 0.10
            w += 0.10
        }
        return ((sum / w) * 100.0).toInt().coerceIn(0, 100)
    }

    fun predictFailoverRisk(
        currentLatencyMs: Int?,
        baselineLatencyMs: Int?,
        jitterMs: Int? = null,
        lossPct: Double? = null,
        tlsFailStreak: Int = 0
    ): PredictiveFailoverReport {
        var risk = 0
        val fa = mutableListOf<String>()
        val en = mutableListOf<String>()
        if (currentLatencyMs != null && currentLatencyMs > 0) {
            if (baselineLatencyMs != null && baselineLatencyMs > 0 && currentLatencyMs > (baselineLatencyMs * 1.65) && (currentLatencyMs - baselineLatencyMs) > 90) {
                risk += 24
                fa.add("رشد ناگهانی تأخیر از ${baselineLatencyMs}ms به ${currentLatencyMs}ms")
                en.add("Latency spiked from ${baselineLatencyMs}ms to ${currentLatencyMs}ms")
            } else if (currentLatencyMs > 900) {
                risk += 16
                fa.add("تأخیر بالا (${currentLatencyMs}ms)")
                en.add("Elevated latency (${currentLatencyMs}ms)")
            }
        }
        if (jitterMs != null && jitterMs >= 140) {
            risk += 22
            fa.add("نوسان شدید Jitter (${jitterMs}ms)")
            en.add("Severe jitter (${jitterMs}ms)")
        } else if (jitterMs != null && jitterMs >= 60) {
            risk += 10
            fa.add("افزایش Jitter (${jitterMs}ms)")
            en.add("Rising jitter (${jitterMs}ms)")
        }
        if (lossPct != null && lossPct >= 20.0) {
            risk += 30
            fa.add("Packet Loss بالا (${lossPct.toInt()}%)")
            en.add("High packet loss (${lossPct.toInt()}%)")
        } else if (lossPct != null && lossPct >= 5.0) {
            risk += 14
            fa.add("شروع Packet Loss (${lossPct.toInt()}%)")
            en.add("Packet loss detected (${lossPct.toInt()}%)")
        }
        if (tlsFailStreak >= 2) {
            risk += 32
            fa.add("$tlsFailStreak شکست متوالی TLS")
            en.add("$tlsFailStreak consecutive TLS failures")
        } else if (tlsFailStreak == 1) {
            risk += 12
            fa.add("یک شکست TLS اخیر")
            en.add("Recent TLS failure")
        }
        val score = risk.coerceIn(0, 100)
        val level = when {
            score >= 65 -> "critical"
            score >= 35 -> "elevated"
            else -> "low"
        }
        return PredictiveFailoverReport(
            riskScore = score,
            level = level,
            shouldPrepareFallback = score >= 35,
            shouldSwitch = score >= 65,
            reasonsFa = fa,
            reasonsEn = en
        )
    }

    fun scoreForUsageProfile(
        latencyMs: Int,
        jitterMs: Int = 0,
        usageProfile: String = "balanced",
        batteryAware: Boolean = true,
        isHeavyProtocol: Boolean = false
    ): Double {
        val latNorm = (1.0 - (latencyMs.coerceIn(1, 2500) / 2500.0)).coerceIn(0.0, 1.0)
        val jitNorm = (1.0 - (jitterMs.coerceIn(0, 350) / 350.0)).coerceIn(0.0, 1.0)
        val raw = when (usageProfile) {
            "gaming" -> latNorm * 0.62 + jitNorm * 0.38
            "voip" -> latNorm * 0.48 + jitNorm * 0.52
            "browsing" -> latNorm * 0.78 + jitNorm * 0.22
            "ai_dev" -> latNorm * 0.65 + jitNorm * 0.35
            else -> latNorm * 0.72 + jitNorm * 0.28
        }
        val powerPenalty = if (batteryAware && isHeavyProtocol) 0.06 else 0.0
        return (raw - powerPenalty).coerceIn(0.0, 1.0)
    }
}
