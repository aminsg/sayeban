package ir.sayeban.vpn.tools

import android.util.Base64
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.parser.UriParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class FreeFeedSpec(
    val id: String,
    val nameFa: String,
    val nameEn: String,
    val urls: List<String>
)

data class HarvestResult(
    val nodes: List<NodeItem>,
    val okFeeds: Int,
    val totalFeeds: Int,
    val parsedTotal: Int,
    val reachableCount: Int,
    val usedUnprobedFallback: Boolean,
    val hintFa: String,
    val hintEn: String
)

data class VpnGateRelay(
    val hostName: String,
    val ip: String,
    val port: Int,
    val proto: String,
    val score: Long,
    val pingMs: Int?,
    val speedMbps: Double,
    val countryLong: String,
    val countryShort: String,
    val ovpnConfig: String,
    val tcpOk: Boolean? = null,
    val tcpMs: Int? = null
)

data class RiseupGateway(
    val host: String,
    val ip: String,
    val location: String,
    val countryCode: String = "",
    val ports: String,
    val protocols: String,
    val proto: String = "tcp",
    val portNum: Int = 1194,
    val ovpnConfig: String = ""
)

data class RiseupResult(
    val gateways: List<RiseupGateway>,
    val error: String = ""
)

object FreeConfigHarvester {

    val PUBLIC_FREE_FEEDS = listOf(
        FreeFeedSpec(
            id = "barry-far-all",
            nameFa = "Barry-Far V2Ray کامل",
            nameEn = "Barry-Far Full Pool",
            urls = listOf(
                "https://raw.githubusercontent.com/barry-far/V2ray-config/main/All_Configs_Sub.txt",
                "https://cdn.jsdelivr.net/gh/barry-far/V2ray-config@main/All_Configs_Sub.txt",
                "https://fastly.jsdelivr.net/gh/barry-far/V2ray-config@main/All_Configs_Sub.txt"
            )
        ),
        FreeFeedSpec(
            id = "barry-far-vless",
            nameFa = "Barry-Far VLESS",
            nameEn = "Barry-Far VLESS",
            urls = listOf(
                "https://raw.githubusercontent.com/barry-far/V2ray-config/main/Splitted-By-Protocol/vless.txt",
                "https://cdn.jsdelivr.net/gh/barry-far/V2ray-config@main/Splitted-By-Protocol/vless.txt"
            )
        ),
        FreeFeedSpec(
            id = "ebrasha",
            nameFa = "Ebrasha رایگان",
            nameEn = "Ebrasha Free List",
            urls = listOf(
                "https://raw.githubusercontent.com/ebrasha/free-v2ray-public-list/main/all_extracted_configs.txt",
                "https://cdn.jsdelivr.net/gh/ebrasha/free-v2ray-public-list@main/all_extracted_configs.txt"
            )
        ),
        FreeFeedSpec(
            id = "epodonios",
            nameFa = "Epodonios ضدسانسور",
            nameEn = "Epodonios Anti-Censorship",
            urls = listOf(
                "https://raw.githubusercontent.com/Epodonios/v2ray-configs/main/All_Configs_Sub.txt",
                "https://cdn.jsdelivr.net/gh/Epodonios/v2ray-configs@main/All_Configs_Sub.txt"
            )
        ),
        FreeFeedSpec(
            id = "mahdibland",
            nameFa = "Mahdibland تجمیعی",
            nameEn = "Mahdibland Aggregator",
            urls = listOf(
                "https://raw.githubusercontent.com/mahdibland/V2RayAggregator/master/Eternity",
                "https://cdn.jsdelivr.net/gh/mahdibland/V2RayAggregator@master/Eternity"
            )
        ),
        FreeFeedSpec(
            id = "yebekhe",
            nameFa = "Yebekhe TVC",
            nameEn = "Yebekhe TVC",
            urls = listOf(
                "https://raw.githubusercontent.com/yebekhe/TVC/main/subscriptions/xray/normal/mix",
                "https://cdn.jsdelivr.net/gh/yebekhe/TVC@main/subscriptions/xray/normal/mix"
            )
        ),
        FreeFeedSpec(
            id = "mahsa-app",
            nameFa = "MahsaNG عمومی",
            nameEn = "MahsaNG App",
            urls = listOf(
                "https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/app/sub.txt",
                "https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/app/sub.txt"
            )
        ),
        FreeFeedSpec(
            id = "mahsa-mci",
            nameFa = "MahsaNG همراه اول",
            nameEn = "MahsaNG MCI",
            urls = listOf(
                "https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mci/sub_1.txt",
                "https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mci/sub_1.txt"
            )
        ),
        FreeFeedSpec(
            id = "mahsa-mtn",
            nameFa = "MahsaNG ایرانسل",
            nameEn = "MahsaNG MTN",
            urls = listOf(
                "https://raw.githubusercontent.com/mahsanet/MahsaFreeConfig/main/mtn/sub_1.txt",
                "https://cdn.jsdelivr.net/gh/mahsanet/MahsaFreeConfig@main/mtn/sub_1.txt"
            )
        )
    )

    val PUBLIC_PROXY_FEEDS = listOf(
        Triple(
            "socks5",
            "Proxifly SOCKS5",
            listOf(
                "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.txt",
                "https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/protocols/socks5/data.txt"
            )
        ),
        Triple(
            "socks5",
            "TheSpeedX SOCKS5",
            listOf(
                "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt",
                "https://cdn.jsdelivr.net/gh/TheSpeedX/PROXY-List@master/socks5.txt"
            )
        ),
        Triple(
            "socks5",
            "Monosans SOCKS5",
            listOf(
                "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt",
                "https://cdn.jsdelivr.net/gh/monosans/proxy-list@main/proxies/socks5.txt"
            )
        ),
        Triple(
            "http",
            "Proxifly HTTP",
            listOf(
                "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/http/data.txt",
                "https://cdn.jsdelivr.net/gh/proxifly/free-proxy-list@main/proxies/protocols/http/data.txt"
            )
        ),
        Triple(
            "http",
            "TheSpeedX HTTP",
            listOf(
                "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
                "https://cdn.jsdelivr.net/gh/TheSpeedX/PROXY-List@master/http.txt"
            )
        )
    )

    suspend fun harvestFreeConfigs(
        existingKeys: Set<String>,
        limit: Int = 10,
        allowUnprobedFallback: Boolean = false,
        selectedFeedIds: Set<String> = emptySet()
    ): HarvestResult = coroutineScope {
        val feeds = if (selectedFeedIds.isEmpty()) PUBLIC_FREE_FEEDS
        else PUBLIC_FREE_FEEDS.filter { it.id in selectedFeedIds }
        val maxAdd = limit.coerceIn(1, 25)
        var okFeeds = 0
        var parsedTotal = 0

        val buckets: List<List<NodeItem>> = feeds.map { feed ->
            async(Dispatchers.IO) {
                val text = fetchWithMirrors(feed.urls) ?: return@async emptyList<NodeItem>()
                val parsed = UriParser.parseBatch(text, subscriptionId = "free-community")
                    .filter { isPublicCandidate(it.server, it.port) }
                parsed.shuffled().take(36)
            }
        }.awaitAll()

        val validBuckets = mutableListOf<List<NodeItem>>()
        val seen = existingKeys.toMutableSet()
        for (list in buckets) {
            if (list.isNotEmpty()) {
                okFeeds++
                parsedTotal += list.size
                val dedup = mutableListOf<NodeItem>()
                for (n in list) {
                    val k = "${n.protocol.name}:${n.server}:${n.port}:${n.uuid}:${n.password}"
                    if (seen.add(k)) dedup.add(n)
                    if (dedup.size >= 24) break
                }
                if (dedup.isNotEmpty()) validBuckets.add(dedup)
            }
        }

        // Round-robin interleave so no single feed dominates
        val candidates = mutableListOf<NodeItem>()
        var idx = 0
        while (candidates.size < 64) {
            var addedRound = false
            for (b in validBuckets) {
                if (idx < b.size) {
                    candidates.add(b[idx])
                    addedRound = true
                    if (candidates.size >= 64) break
                }
            }
            if (!addedRound) break
            idx++
        }

        val toProbe = candidates.take(48)
        val verified = mutableListOf<NodeItem>()
        for (chunk in toProbe.chunked(12)) {
            val probed = chunk.map { n ->
                async {
                    val ms = LatencyTester.tcpPing(n.server, n.port, timeoutMs = 2_400)
                    if (ms != null) n.copy(pingMs = ms) else null
                }
            }.awaitAll().filterNotNull()
            verified.addAll(probed)
            if (verified.size >= maxAdd * 2) break
        }
        verified.sortBy { it.pingMs ?: Int.MAX_VALUE }

        var fallbackUsed = false
        val picked = if (verified.isNotEmpty()) {
            verified.take(maxAdd)
        } else if (allowUnprobedFallback && candidates.isNotEmpty()) {
            fallbackUsed = true
            candidates.take(maxAdd).map { it.copy(name = "${it.name.take(42)} [Untested]") }
        } else {
            emptyList()
        }

        val (hintFa, hintEn) = when {
            picked.isNotEmpty() -> "" to ""
            okFeeds == 0 ->
                "دسترسی به منابع گیت‌هاب برقرار نشد. از WARP یا Tor یا روشن کردن فیلترشکن اولیه استفاده کنید." to
                    "Could not reach public GitHub feeds. Try Cloudflare WARP or Tor first."
            parsedTotal == 0 ->
                "منابع باز شدند اما کانفیگ معتبری استخراج نشد." to
                    "Feeds responded but contained no valid configs."
            else ->
                "کانفیگ‌ها یافت شدند اما هیچ‌کدام در تست TCP پاسخ ندادند. می‌توانید «افزودن بدون تست» را بزنید." to
                    "Configs were fetched but none passed TCP probe. Enable 'Skip TCP check' or try WARP."
        }

        HarvestResult(
            nodes = picked,
            okFeeds = okFeeds,
            totalFeeds = feeds.size,
            parsedTotal = parsedTotal,
            reachableCount = verified.size,
            usedUnprobedFallback = fallbackUsed,
            hintFa = hintFa,
            hintEn = hintEn
        )
    }

    suspend fun harvestFreeProxies(
        typeFilter: String = "all",
        limit: Int = 10,
        allowUnprobedFallback: Boolean = false
    ): HarvestResult = coroutineScope {
        val feeds = PUBLIC_PROXY_FEEDS.filter { typeFilter == "all" || it.first == typeFilter }
        val maxAdd = limit.coerceIn(1, 25)
        var okFeeds = 0
        val candidates = mutableListOf<NodeItem>()
        val seen = mutableSetOf<String>()

        val rawBuckets = feeds.map { (proto, _, urls) ->
            async(Dispatchers.IO) {
                val txt = fetchWithMirrors(urls) ?: return@async emptyList<NodeItem>()
                val list = parseProxyList(txt, proto)
                list.shuffled().take(30)
            }
        }.awaitAll()

        for (b in rawBuckets) {
            if (b.isNotEmpty()) okFeeds++
            for (n in b) {
                val key = "${n.protocol.name}:${n.server}:${n.port}"
                if (seen.add(key)) candidates.add(n)
            }
        }

        val toProbe = candidates.shuffled().take(48)
        val verified = mutableListOf<NodeItem>()
        if (!allowUnprobedFallback) {
            for (chunk in toProbe.chunked(12)) {
                val okBatch = chunk.map { n ->
                    async {
                        val ms = LatencyTester.tcpPing(n.server, n.port, timeoutMs = 1_800)
                        if (ms != null) n.copy(pingMs = ms) else null
                    }
                }.awaitAll().filterNotNull()
                verified.addAll(okBatch)
                if (verified.size >= maxAdd) break
            }
        }
        verified.sortBy { it.pingMs ?: Int.MAX_VALUE }

        val picked = if (allowUnprobedFallback) toProbe.take(maxAdd) else verified.take(maxAdd)
        HarvestResult(
            nodes = picked,
            okFeeds = okFeeds,
            totalFeeds = feeds.size,
            parsedTotal = candidates.size,
            reachableCount = verified.size,
            usedUnprobedFallback = allowUnprobedFallback && verified.isEmpty() && picked.isNotEmpty(),
            hintFa = if (picked.isEmpty()) "پروکسی سالمی در این لحظه پاسخ نداد؛ گزینه بدون تست یا منبع دیگر را امتحان کنید." else "",
            hintEn = if (picked.isEmpty()) "No proxies answered TCP probe right now." else ""
        )
    }

    suspend fun fetchVpnGateRelays(limit: Int = 12): Result<List<VpnGateRelay>> = withContext(Dispatchers.IO) {
        runCatching {
            val urls = listOf(
                "https://www.vpngate.net/api/iphone/",
                "https://vpngate.net/api/iphone/",
                "http://www.vpngate.net/api/iphone/"
            )
            val csv = fetchWithMirrors(urls)
                ?: error("VPNGate API reachable نیست (ممکن است فیلتر یا موقتاً 502 باشد)")
            val relays = parseVpnGateCsv(csv)
                .sortedByDescending { it.score }
                .take(limit.coerceIn(1, 24))
            coroutineScope {
                relays.map { r ->
                    async {
                        if (r.proto == "tcp") {
                            val ms = LatencyTester.tcpPing(r.ip, r.port, timeoutMs = 1_800)
                            r.copy(tcpOk = ms != null, tcpMs = ms)
                        } else {
                            r
                        }
                    }
                }.awaitAll().sortedWith(
                    compareByDescending<VpnGateRelay> { it.tcpOk == true }
                        .thenBy { it.tcpMs ?: Int.MAX_VALUE }
                        .thenByDescending { it.score }
                )
            }
        }
    }

    fun vpnGateRelayToNode(relay: VpnGateRelay): NodeItem = NodeItem(
        id = "vpngate-${relay.ip.replace('.', '-')}-${relay.port}-${relay.proto}",
        name = "VPNGate [${relay.countryShort}] ${relay.countryLong.ifBlank { relay.ip }} (${relay.proto.uppercase()}:${relay.port})",
        protocol = ProtocolType.OPENVPN,
        server = relay.ip,
        port = relay.port.coerceIn(1, 65535),
        subscriptionId = "vpngate",
        pingMs = relay.tcpMs ?: relay.pingMs,
        network = relay.proto,
        ovpnConfig = relay.ovpnConfig
    )

    fun riseupGatewayToNode(gw: RiseupGateway): NodeItem {
        val ccTag = if (gw.countryCode.isNotBlank()) " (${gw.countryCode})" else ""
        val slug = gw.host.substringBefore('.').lowercase().replace(Regex("[^a-z0-9_-]"), "").ifBlank { gw.ip.replace('.', '-') }
        return NodeItem(
            id = "riseup-$slug-${gw.portNum}-${gw.proto}",
            name = "RiseupVPN · ${gw.location}$ccTag (${gw.proto.uppercase()}:${gw.portNum})",
            protocol = ProtocolType.OPENVPN,
            server = gw.ip.ifBlank { gw.host },
            port = gw.portNum.coerceIn(1, 65535),
            subscriptionId = "riseupvpn",
            network = gw.proto,
            ovpnConfig = gw.ovpnConfig
        )
    }

    suspend fun fetchRiseupGateways(): RiseupResult = withContext(Dispatchers.IO) {
        val urls = listOf(
            "https://api.black.riseup.net/3/config/eip-service.json",
            "https://riseup.net/vpn/config/eip-service.json"
        )
        val raw = fetchWithMirrors(urls)
            ?: return@withContext RiseupResult(
                gateways = emptyList(),
                error = "دسترسی به API رسمی RiseupVPN برقرار نشد"
            )
        // Fetch anonymous client certificate + CA so generated .ovpn profiles work out of the box
        val certBundle = fetchWithMirrors(listOf("https://api.black.riseup.net/3/cert")).orEmpty()
        val caPem = fetchWithMirrors(listOf("https://black.riseup.net/ca.crt")).orEmpty()
        val keyMatch = Regex("""-----BEGIN (?:RSA |EC )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC )?PRIVATE KEY-----""").find(certBundle)?.value.orEmpty()
        val certMatch = Regex("""-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----""").find(certBundle)?.value.orEmpty()

        runCatching {
            val root = JSONObject(raw)
            val locations = root.optJSONObject("locations") ?: JSONObject()
            val arr = root.optJSONArray("gateways") ?: return@runCatching RiseupResult(emptyList(), "No gateways in response")
            val out = mutableListOf<RiseupGateway>()
            for (i in 0 until arr.length()) {
                val g = arr.optJSONObject(i) ?: continue
                val caps = g.optJSONObject("capabilities")
                val transports = caps?.optJSONArray("transport")
                val portList = mutableSetOf<String>()
                val protoList = mutableSetOf<String>()
                var pickedProto = "tcp"
                var pickedPort = 1194
                var pickedOpenVpn = false
                if (transports != null) {
                    for (j in 0 until transports.length()) {
                        val t = transports.optJSONObject(j) ?: continue
                        val ps = t.optJSONArray("ports")
                        val prs = t.optJSONArray("protocols")
                        if (ps != null) for (k in 0 until ps.length()) portList.add(ps.optString(k))
                        if (prs != null) for (k in 0 until prs.length()) protoList.add(prs.optString(k).uppercase())
                        if (!pickedOpenVpn && t.optString("type").equals("openvpn", true)) {
                            val prArr = mutableListOf<String>()
                            if (prs != null) for (k in 0 until prs.length()) prArr.add(prs.optString(k).lowercase())
                            val pArr = mutableListOf<String>()
                            if (ps != null) for (k in 0 until ps.length()) pArr.add(ps.optString(k))
                            pickedProto = if ("tcp" in prArr) "tcp" else prArr.firstOrNull().orEmpty().ifBlank { "udp" }
                            pickedPort = (if ("1194" in pArr) "1194" else pArr.firstOrNull())?.toIntOrNull() ?: 1194
                            pickedOpenVpn = true
                        }
                    }
                }
                val ip = g.optString("ip_address").ifBlank { g.optString("host") }
                val locKey = g.optString("location").ifBlank { "Global" }
                val locMeta = locations.optJSONObject(locKey)
                val cc = locMeta?.optString("country_code")?.uppercase().orEmpty()
                val locName = locMeta?.optString("name").orEmpty().ifBlank { locKey }
                val ovpn = if (caPem.isNotBlank() && certMatch.isNotBlank() && keyMatch.isNotBlank() && ip.isNotBlank()) {
                    buildString {
                        appendLine("client")
                        appendLine("dev tun")
                        appendLine("proto $pickedProto")
                        appendLine("remote $ip $pickedPort")
                        appendLine("resolv-retry infinite")
                        appendLine("nobind")
                        appendLine("persist-key")
                        appendLine("persist-tun")
                        appendLine("remote-cert-tls server")
                        appendLine("cipher AES-256-GCM")
                        appendLine("verb 3")
                        appendLine("<ca>")
                        appendLine(caPem.trim())
                        appendLine("</ca>")
                        appendLine("<cert>")
                        appendLine(certMatch.trim())
                        appendLine("</cert>")
                        appendLine("<key>")
                        appendLine(keyMatch.trim())
                        appendLine("</key>")
                    }
                } else ""
                out.add(
                    RiseupGateway(
                        host = g.optString("host"),
                        ip = ip,
                        location = locName,
                        countryCode = cc,
                        ports = portList.joinToString(", ").ifBlank { "443, 1194" },
                        protocols = protoList.joinToString(" / ").ifBlank { "UDP / TCP" },
                        proto = pickedProto,
                        portNum = pickedPort,
                        ovpnConfig = ovpn
                    )
                )
            }
            RiseupResult(out)
        }.getOrElse {
            RiseupResult(emptyList(), it.message ?: "Parse error")
        }
    }

    private fun parseVpnGateCsv(csv: String): List<VpnGateRelay> {
        val out = mutableListOf<VpnGateRelay>()
        val remoteRe = Regex("""^\s*remote\s+([^\s]+)\s+(\d+)""", RegexOption.MULTILINE)
        val protoRe = Regex("""^\s*proto\s+(tcp|udp)""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE))
        for (rawLine in csv.lineSequence()) {
            val line = rawLine.trim()
            if (line.isEmpty() || line.startsWith("*") || line.startsWith("#HostName")) continue
            val cols = line.split(",")
            if (cols.size < 15) continue
            val ovpnB64 = cols[14]
            if (ovpnB64.length < 40) continue
            val ovpn = runCatching {
                String(Base64.decode(ovpnB64, Base64.DEFAULT), Charsets.UTF_8)
            }.getOrNull() ?: continue
            val rm = remoteRe.find(ovpn)
            val ip = cols[1].trim().ifBlank { rm?.groupValues?.get(1).orEmpty() }
            val port = rm?.groupValues?.get(2)?.toIntOrNull() ?: 443
            val proto = protoRe.find(ovpn)?.groupValues?.get(1)?.lowercase() ?: "tcp"
            if (ip.isBlank() || port !in 1..65535) continue
            val speedRaw = cols[4].toLongOrNull() ?: 0L
            out.add(
                VpnGateRelay(
                    hostName = cols[0].trim().ifBlank { ip },
                    ip = ip,
                    port = port,
                    proto = proto,
                    score = cols[2].toLongOrNull() ?: 0L,
                    pingMs = cols[3].toIntOrNull(),
                    speedMbps = ((speedRaw / 100_000L) / 10.0),
                    countryLong = cols[5].trim(),
                    countryShort = cols[6].trim().ifBlank { "XX" }.uppercase(),
                    ovpnConfig = ovpn
                )
            )
        }
        return out
    }

    private fun parseProxyList(text: String, defaultProto: String): List<NodeItem> {
        val out = mutableListOf<NodeItem>()
        val re = Regex("""^(?:(socks5|socks4|socks|https?|http)://)?([a-zA-Z0-9.-]+):(\d{1,5})(?:/.*)?$""", RegexOption.IGNORE_CASE)
        for (raw in text.lineSequence()) {
            val line = raw.trim()
            if (line.isEmpty() || line.startsWith("#")) continue
            val m = re.matchEntire(line) ?: continue
            val scheme = m.groupValues[1].lowercase()
            val proto = when {
                scheme.startsWith("http") -> ProtocolType.HTTP
                scheme.startsWith("socks") -> ProtocolType.SOCKS
                defaultProto == "http" -> ProtocolType.HTTP
                else -> ProtocolType.SOCKS
            }
            val host = m.groupValues[2]
            val port = m.groupValues[3].toIntOrNull() ?: continue
            if (!isPublicCandidate(host, port)) continue
            val label = if (proto == ProtocolType.HTTP) "HTTP" else "SOCKS5"
            out.add(
                NodeItem(
                    name = "Free $label $host:$port",
                    protocol = proto,
                    server = host,
                    port = port,
                    subscriptionId = "free-proxies",
                    rawUri = "${if (proto == ProtocolType.HTTP) "http" else "socks5"}://$host:$port"
                )
            )
        }
        return out
    }

    private fun isPublicCandidate(host: String, port: Int): Boolean {
        val h = host.trim().lowercase()
        if (port !in 1..65535 || h.isEmpty()) return false
        if (h == "127.0.0.1" || h == "0.0.0.0" || h == "localhost") return false
        if (h.startsWith("192.168.") || h.startsWith("10.")) return false
        return true
    }

    private fun fetchWithMirrors(urls: List<String>): String? {
        for (url in urls) {
            var conn: HttpURLConnection? = null
            try {
                conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 9_000
                    readTimeout = 12_000
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", "Mozilla/5.0 Sayeban-Android/4.2.0")
                    setRequestProperty("Accept", "text/plain, application/json, */*;q=0.8")
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    if (body.trim().length > 16) return body
                }
            } catch (_: Throwable) {
                // try next mirror
            } finally {
                conn?.disconnect()
            }
        }
        return null
    }
}
