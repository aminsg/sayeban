package ir.sayeban.vpn.tools

import android.content.Context
import android.net.Uri
import android.util.Base64
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URL
import java.security.SecureRandom
import java.security.cert.X509Certificate
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

data class DnsResolverScanItem(
    val resolver: String,
    val label: String,
    val ok: Boolean,
    val latencyMs: Int? = null,
    val resolvedIp: String = "",
    val poisoned: Boolean = false,
    val error: String = ""
)

data class RealitySniScanItem(
    val sni: String,
    val ok: Boolean,
    val alpn: String = "",
    val tlsVersion: String = "",
    val latencyMs: Int? = null,
    val error: String = ""
)

data class TlsSanReport(
    val host: String,
    val port: Int,
    val ok: Boolean,
    val subject: String = "",
    val issuer: String = "",
    val alpn: String = "",
    val sans: List<String> = emptyList(),
    val error: String = ""
)

data class CdnFrontScanItem(
    val provider: String,
    val edgeHost: String,
    val ok: Boolean,
    val latencyMs: Int? = null,
    val httpCode: Int = 0,
    val error: String = ""
)

data class CanaryRadarReport(
    val timestampMs: Long,
    val tcp443Ok: Boolean,
    val quicUdpOk: Boolean,
    val dohOk: Boolean,
    val tlsSniOk: Boolean,
    val summaryFa: String,
    val summaryEn: String,
    val shiftedItems: List<String> = emptyList()
)

data class RescueTestReport(
    val dnsPoisoned: Boolean,
    val sniBlocked: Boolean,
    val directIpOk: Boolean,
    val udpDnsOk: Boolean,
    val recommendedActionFa: String,
    val recommendedActionEn: String,
    val steps: List<String>
)

data class SlipNetProfile(
    val name: String,
    val domain: String,
    val resolver: String,
    val port: Int = 1089
)

object DesktopScanners {

    private val rng = SecureRandom()

    val DEFAULT_DNS_RESOLVERS = listOf(
        "1.1.1.1" to "Cloudflare",
        "1.0.0.1" to "Cloudflare Alt",
        "8.8.8.8" to "Google",
        "8.8.4.4" to "Google Alt",
        "9.9.9.9" to "Quad9",
        "208.67.222.222" to "OpenDNS",
        "77.88.8.8" to "Yandex",
        "178.22.122.100" to "Shecan",
        "10.202.10.202" to "403.online"
    )

    val DEFAULT_REALITY_SNIS = listOf(
        "www.microsoft.com",
        "www.apple.com",
        "dl.google.com",
        "www.cloudflare.com",
        "cdn.jsdelivr.net",
        "www.samsung.com",
        "www.nvidia.com",
        "www.adobe.com",
        "aws.amazon.com",
        "www.cisco.com"
    )

    val DEFAULT_FRONT_EDGES = listOf(
        "Cloudflare" to "104.16.132.229",
        "Cloudflare Alt" to "172.67.150.1",
        "Fastly" to "151.101.1.69",
        "CloudFront" to "13.224.161.1",
        "Akamai" to "23.36.22.120",
        "Google Edge" to "142.250.185.14"
    )

    // --- 1. UDP DNS Resolver Scanner with Poisoning Detection ---

    suspend fun scanDnsResolvers(
        testDomain: String = "youtube.com",
        resolvers: List<Pair<String, String>> = DEFAULT_DNS_RESOLVERS
    ): List<DnsResolverScanItem> = withContext(Dispatchers.IO) {
        coroutineScope {
            resolvers.map { (ip, label) ->
                async {
                    queryDnsUdp(ip, label, testDomain.trim().ifBlank { "youtube.com" })
                }
            }.awaitAll().sortedWith(
                compareBy<DnsResolverScanItem> { !it.ok || it.poisoned }
                    .thenBy { it.latencyMs ?: Int.MAX_VALUE }
            )
        }
    }

    private fun queryDnsUdp(resolverIp: String, label: String, domain: String): DnsResolverScanItem {
        val txId = rng.nextInt(0xFFFF)
        val packetBytes = buildDnsQueryPacket(txId, domain)
        val t0 = System.nanoTime()
        return try {
            DatagramSocket().use { sock ->
                sock.soTimeout = 2_800
                val addr = InetAddress.getByName(resolverIp)
                val req = DatagramPacket(packetBytes, packetBytes.size, addr, 53)
                sock.send(req)
                val buf = ByteArray(512)
                val resp = DatagramPacket(buf, buf.size)
                sock.receive(resp)
                val ms = ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1)
                val firstIp = parseFirstARecord(buf, resp.length)
                val poisoned = isLikelyPoisonedIp(firstIp)
                DnsResolverScanItem(
                    resolver = resolverIp,
                    label = label,
                    ok = firstIp.isNotBlank(),
                    latencyMs = ms,
                    resolvedIp = firstIp,
                    poisoned = poisoned,
                    error = if (firstIp.isBlank()) "پاسخ A-record ندارد" else if (poisoned) "IP جعلی/فیلترینگ" else ""
                )
            }
        } catch (e: Exception) {
            DnsResolverScanItem(
                resolver = resolverIp,
                label = label,
                ok = false,
                error = e.message ?: "Timeout"
            )
        }
    }

    private fun buildDnsQueryPacket(txId: Int, domain: String): ByteArray {
        val bos = ByteArrayOutputStream()
        val dos = DataOutputStream(bos)
        dos.writeShort(txId)
        dos.writeShort(0x0100) // Standard recursive query
        dos.writeShort(1)      // QDCOUNT
        dos.writeShort(0)      // ANCOUNT
        dos.writeShort(0)      // NSCOUNT
        dos.writeShort(0)      // ARCOUNT
        for (lbl in domain.trim('.').split('.')) {
            if (lbl.isEmpty()) continue
            val bytes = lbl.toByteArray(Charsets.US_ASCII)
            dos.writeByte(bytes.size.coerceAtMost(63))
            dos.write(bytes, 0, bytes.size.coerceAtMost(63))
        }
        dos.writeByte(0)
        dos.writeShort(1) // QTYPE = A
        dos.writeShort(1) // QCLASS = IN
        return bos.toByteArray()
    }

    private fun parseFirstARecord(buf: ByteArray, len: Int): String {
        if (len < 12) return ""
        val anCount = ((buf[6].toInt() and 0xFF) shl 8) or (buf[7].toInt() and 0xFF)
        if (anCount <= 0) return ""
        var pos = 12
        // Skip question section
        while (pos < len) {
            val l = buf[pos].toInt() and 0xFF
            pos++
            if (l == 0) break
            if ((l and 0xC0) == 0xC0) {
                pos++
                break
            }
            pos += l
        }
        pos += 4 // QTYPE + QCLASS
        for (i in 0 until anCount) {
            if (pos + 10 > len) break
            // Skip NAME
            val first = buf[pos].toInt() and 0xFF
            if ((first and 0xC0) == 0xC0) {
                pos += 2
            } else {
                while (pos < len) {
                    val l = buf[pos].toInt() and 0xFF
                    pos++
                    if (l == 0) break
                    if ((l and 0xC0) == 0xC0) {
                        pos++
                        break
                    }
                    pos += l
                }
            }
            if (pos + 10 > len) break
            val type = ((buf[pos].toInt() and 0xFF) shl 8) or (buf[pos + 1].toInt() and 0xFF)
            val rdLen = ((buf[pos + 8].toInt() and 0xFF) shl 8) or (buf[pos + 9].toInt() and 0xFF)
            pos += 10
            if (pos + rdLen > len) break
            if (type == 1 && rdLen == 4) {
                return "${buf[pos].toInt() and 0xFF}.${buf[pos + 1].toInt() and 0xFF}.${buf[pos + 2].toInt() and 0xFF}.${buf[pos + 3].toInt() and 0xFF}"
            }
            pos += rdLen
        }
        return ""
    }

    private fun isLikelyPoisonedIp(ip: String): Boolean =
        ip.startsWith("10.10.34.") || ip == "0.0.0.0" || ip == "127.0.0.1"

    // --- 2. Reality SNI Candidate Scanner ---

    suspend fun scanRealitySnis(
        targetHost: String = "",
        port: Int = 443,
        candidates: List<String> = DEFAULT_REALITY_SNIS
    ): List<RealitySniScanItem> = withContext(Dispatchers.IO) {
        coroutineScope {
            candidates.map { sni ->
                async {
                    val connectHost = targetHost.trim().ifBlank { sni }
                    probeTlsSni(connectHost, port.coerceIn(1, 65535), sni)
                }
            }.awaitAll().sortedWith(
                compareBy<RealitySniScanItem> { !it.ok }
                    .thenBy { if (it.alpn == "h2") 0 else 1 }
                    .thenBy { it.latencyMs ?: Int.MAX_VALUE }
            )
        }
    }

    private fun probeTlsSni(host: String, port: Int, sni: String): RealitySniScanItem {
        val t0 = System.nanoTime()
        return try {
            val ctx = SSLContext.getInstance("TLS")
            ctx.init(null, arrayOf(trustAllManager()), rng)
            Socket().use { raw ->
                raw.connect(InetSocketAddress(host, port), 3_500)
                val ssl = ctx.socketFactory.createSocket(raw, host, port, true) as SSLSocket
                ssl.soTimeout = 3_500
                val params = ssl.sslParameters
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                    params.serverNames = listOf(SNIHostName(sni))
                }
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    params.applicationProtocols = arrayOf("h2", "http/1.1")
                }
                ssl.sslParameters = params
                ssl.startHandshake()
                val ms = ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1)
                val alpn = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    ssl.applicationProtocol.orEmpty()
                } else ""
                val proto = ssl.session?.protocol.orEmpty()
                runCatching { ssl.close() }
                RealitySniScanItem(
                    sni = sni,
                    ok = true,
                    alpn = alpn.ifBlank { "tls" },
                    tlsVersion = proto,
                    latencyMs = ms
                )
            }
        } catch (e: Exception) {
            RealitySniScanItem(
                sni = sni,
                ok = false,
                error = e.message ?: "TLS failed"
            )
        }
    }

    // --- 3. TLS Cert SAN / Neighbor SNI Inspector ---

    suspend fun inspectTlsCertSans(host: String, port: Int = 443): TlsSanReport = withContext(Dispatchers.IO) {
        val cleanHost = host.trim()
        if (cleanHost.isEmpty()) return@withContext TlsSanReport(cleanHost, port, false, error = "دامنه وارد نشده است")
        try {
            val ctx = SSLContext.getInstance("TLS")
            ctx.init(null, arrayOf(trustAllManager()), rng)
            Socket().use { raw ->
                raw.connect(InetSocketAddress(cleanHost, port.coerceIn(1, 65535)), 4_000)
                val ssl = ctx.socketFactory.createSocket(raw, cleanHost, port.coerceIn(1, 65535), true) as SSLSocket
                ssl.soTimeout = 4_000
                val params = ssl.sslParameters
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                    params.serverNames = listOf(SNIHostName(cleanHost))
                }
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    params.applicationProtocols = arrayOf("h2", "http/1.1")
                }
                ssl.sslParameters = params
                ssl.startHandshake()
                val cert = ssl.session?.peerCertificates?.firstOrNull() as? X509Certificate
                val sans = buildList {
                    cert?.subjectAlternativeNames?.forEach { entry ->
                        if (entry.size >= 2 && (entry[0] as? Int) == 2) {
                            (entry[1] as? String)?.let(::add)
                        }
                    }
                }.distinct().take(60)
                val alpn = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                    ssl.applicationProtocol.orEmpty()
                } else ""
                runCatching { ssl.close() }
                TlsSanReport(
                    host = cleanHost,
                    port = port,
                    ok = true,
                    subject = cert?.subjectX500Principal?.name.orEmpty(),
                    issuer = cert?.issuerX500Principal?.name.orEmpty(),
                    alpn = alpn,
                    sans = sans
                )
            }
        } catch (e: Exception) {
            TlsSanReport(cleanHost, port, false, error = e.message ?: "TLS inspect failed")
        }
    }

    // --- 4. CDN Domain Fronting Edge Scanner ---

    suspend fun scanCdnFrontEdges(frontHostHeader: String = "www.cloudflare.com"): List<CdnFrontScanItem> =
        withContext(Dispatchers.IO) {
            coroutineScope {
                DEFAULT_FRONT_EDGES.map { (provider, ip) ->
                    async {
                        val t0 = System.nanoTime()
                        try {
                            val conn = (URL("https://$ip/").openConnection() as HttpURLConnection).apply {
                                connectTimeout = 3_500
                                readTimeout = 3_500
                                instanceFollowRedirects = false
                                if (frontHostHeader.isNotBlank()) {
                                    setRequestProperty("Host", frontHostHeader.trim())
                                }
                            }
                            val code = conn.responseCode
                            conn.disconnect()
                            val ms = ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1)
                            CdnFrontScanItem(provider, ip, ok = code in 100..499, latencyMs = ms, httpCode = code)
                        } catch (e: Exception) {
                            // Fall back to raw TCP 443 check if cert hostname mismatches raw IP
                            val tcpOk = try {
                                Socket().use { s -> s.connect(InetSocketAddress(ip, 443), 2_800) }
                                true
                            } catch (_: Exception) {
                                false
                            }
                            val ms = ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1)
                            if (tcpOk) {
                                CdnFrontScanItem(provider, ip, ok = true, latencyMs = ms, httpCode = 0, error = "TCP:443 باز است")
                            } else {
                                CdnFrontScanItem(provider, ip, ok = false, error = e.message ?: "Unreachable")
                            }
                        }
                    }
                }.awaitAll().sortedWith(
                    compareBy<CdnFrontScanItem> { !it.ok }.thenBy { it.latencyMs ?: Int.MAX_VALUE }
                )
            }
        }

    // --- 5. Canary Radar (with shift diff vs previous run) ---

    suspend fun runCanaryRadar(context: Context): CanaryRadarReport = withContext(Dispatchers.IO) {
        val tcp443 = runCatching {
            Socket().use { s -> s.connect(InetSocketAddress("1.1.1.1", 443), 3_000) }
            true
        }.getOrDefault(false)

        val udpDns = queryDnsUdp("1.1.1.1", "CF", "cloudflare.com").let { it.ok && !it.poisoned }

        val dohOk = runCatching {
            val conn = (URL("https://1.1.1.1/dns-query?name=cloudflare.com&type=A").openConnection() as HttpURLConnection).apply {
                connectTimeout = 3_500
                readTimeout = 3_500
                setRequestProperty("Accept", "application/dns-json")
            }
            val ok = conn.responseCode in 200..299
            conn.disconnect()
            ok
        }.getOrDefault(false)

        val tlsSni = probeTlsSni("www.microsoft.com", 443, "www.microsoft.com").ok

        val prevFile = File(context.filesDir, "canary_prev.json")
        val shifts = mutableListOf<String>()
        if (prevFile.exists()) {
            runCatching {
                val p = JSONObject(prevFile.readText())
                if (p.optBoolean("tcp443") != tcp443) shifts.add("TCP:443 -> ${if (tcp443) "OK" else "FAIL"}")
                if (p.optBoolean("udpDns") != udpDns) shifts.add("UDP/53 -> ${if (udpDns) "OK" else "FAIL"}")
                if (p.optBoolean("doh") != dohOk) shifts.add("DoH -> ${if (dohOk) "OK" else "FAIL"}")
                if (p.optBoolean("tlsSni") != tlsSni) shifts.add("TLS SNI -> ${if (tlsSni) "OK" else "FAIL"}")
            }
        }
        runCatching {
            prevFile.writeText(
                JSONObject()
                    .put("tcp443", tcp443)
                    .put("udpDns", udpDns)
                    .put("doh", dohOk)
                    .put("tlsSni", tlsSni)
                    .put("ts", System.currentTimeMillis())
                    .toString()
            )
        }
        val okCount = listOf(tcp443, udpDns, dohOk, tlsSni).count { it }
        CanaryRadarReport(
            timestampMs = System.currentTimeMillis(),
            tcp443Ok = tcp443,
            quicUdpOk = udpDns,
            dohOk = dohOk,
            tlsSniOk = tlsSni,
            summaryFa = "رادار قناری: $okCount از ۴ شاخص سالم" + if (shifts.isNotEmpty()) " (${shifts.size} تغییر نسبت به قبل)" else "",
            summaryEn = "Canary Radar: $okCount/4 healthy" + if (shifts.isNotEmpty()) " (${shifts.size} shifted)" else "",
            shiftedItems = shifts
        )
    }

    // --- 6. SPA Knock Sender (HMAC-SHA256 single-packet authorization) ---

    suspend fun sendSpaKnock(
        host: String,
        port: Int,
        secret: String,
        payloadTag: String = "OPEN"
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanHost = host.trim()
            val cleanSecret = secret.trim()
            require(cleanHost.isNotEmpty()) { "آدرس سرور الزامی است" }
            require(cleanSecret.length >= 4) { "کلید مخفی حداقل ۴ کاراکتر باشد" }
            val ts = System.currentTimeMillis() / 1000L
            val nonce = ByteArray(8).also(rng::nextBytes).joinToString("") { String.format(java.util.Locale.US, "%02x", it) }
            val msg = "SAYEBAN_SPA:$ts:$nonce:${payloadTag.trim().ifBlank { "OPEN" }}"
            val mac = Mac.getInstance("HmacSHA256")
            mac.init(SecretKeySpec(cleanSecret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
            val sig = Base64.encodeToString(mac.doFinal(msg.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
            val wire = "$msg:$sig".toByteArray(Charsets.UTF_8)
            DatagramSocket().use { sock ->
                val target = InetAddress.getByName(cleanHost)
                sock.send(DatagramPacket(wire, wire.size, target, port.coerceIn(1, 65535)))
            }
            "SPA UDP packet sent to $cleanHost:$port (${wire.size} bytes)"
        }
    }

    // --- 7. Comprehensive Rescue Test ---

    suspend fun runRescueTest(): RescueTestReport = withContext(Dispatchers.IO) {
        val dnsRes = queryDnsUdp("8.8.8.8", "Google", "youtube.com")
        val dnsPoisoned = dnsRes.poisoned
        val udpDnsOk = dnsRes.ok && !dnsRes.poisoned
        val sniOk = probeTlsSni("www.microsoft.com", 443, "www.microsoft.com").ok
        val directIpOk = runCatching {
            Socket().use { s -> s.connect(InetSocketAddress("1.1.1.1", 443), 3_000) }
            true
        }.getOrDefault(false)

        val steps = listOf(
            "UDP/53 DNS: ${if (udpDnsOk) "سالم (${dnsRes.resolvedIp})" else if (dnsPoisoned) "مسموم (${dnsRes.resolvedIp})" else "قطع/تایم‌اوت"}",
            "IP مستقیم (1.1.1.1:443): ${if (directIpOk) "باز" else "مسدود"}",
            "TLS Handshake SNI: ${if (sniOk) "سالم" else "مختل/DPI"}"
        )
        val (recFa, recEn) = when {
            dnsPoisoned -> "DNS مسموم است؛ از DoH (1.1.1.1) یا تغییر DNS در تنظیمات استفاده کنید." to "DNS is poisoned; switch to DoH."
            !directIpOk -> "دسترسی مستقیم به IP خارجی مسدود است؛ از تانل Cloudflare/Relay/Psiphon یا DNSTT استفاده کنید." to "Direct IP blocked; try CDN/Relay/Psiphon/DNSTT."
            !sniOk -> "احتمال فیلترینگ SNI/DPI وجود دارد؛ TLS Fragment یا Reality را فعال کنید." to "SNI DPI suspected; enable TLS Fragment or Reality."
            else -> "شبکه پایه سالم است؛ اگر اتصالی قطع می‌شود، سرور دیگری یا Auto-Failover را امتحان کنید." to "Baseline looks healthy; try another node or Auto-Failover."
        }
        RescueTestReport(
            dnsPoisoned = dnsPoisoned,
            sniBlocked = !sniOk,
            directIpOk = directIpOk,
            udpDnsOk = udpDnsOk,
            recommendedActionFa = recFa,
            recommendedActionEn = recEn,
            steps = steps
        )
    }

    // --- 8. SlipNet URI Parser & Exporter (slipnet://) ---

    fun parseSlipNetUri(uri: String): SlipNetProfile? {
        val raw = uri.trim()
        if (!raw.startsWith("slipnet://", ignoreCase = true)) return null
        return runCatching {
            val parsed = Uri.parse(raw)
            val body = raw.removePrefix("slipnet://").substringBefore("?").substringBefore("#")
            val decoded = if (body.contains(".")) body else runCatching {
                String(Base64.decode(body, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING), Charsets.UTF_8)
            }.getOrDefault(body)
            val domain = parsed.getQueryParameter("domain").orEmpty().ifBlank { decoded.substringBefore(":") }
            if (domain.isBlank()) return null
            val resolver = parsed.getQueryParameter("resolver").orEmpty().ifBlank { "1.1.1.1:53" }
            val port = parsed.getQueryParameter("port")?.toIntOrNull()?.coerceIn(1024, 65535) ?: 1089
            val name = parsed.fragment?.takeIf { it.isNotBlank() } ?: "SlipNet ($domain)"
            SlipNetProfile(name, domain, resolver, port)
        }.getOrNull()
    }

    fun exportSlipNetUri(domain: String, resolver: String, name: String = "Sayeban-SlipNet", port: Int = 1089): String {
        val d = Uri.encode(domain.trim())
        val r = Uri.encode(resolver.trim().ifBlank { "1.1.1.1:53" })
        val n = Uri.encode(name.trim().ifBlank { "Sayeban-SlipNet" })
        return "slipnet://?domain=$d&resolver=$r&port=${port.coerceIn(1024, 65535)}#$n"
    }

    // --- 9. Telegram Bot Drop Fetcher ---

    suspend fun fetchTelegramBotDrops(botToken: String, limit: Int = 15): Result<List<String>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val tok = botToken.trim()
                require(tok.contains(":") && tok.length > 20) { "توکن ربات تلگرام نامعتبر است" }
                val conn = (URL("https://api.telegram.org/bot$tok/getUpdates?limit=${limit.coerceIn(1, 50)}").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 9_000
                    readTimeout = 9_000
                }
                try {
                    val code = conn.responseCode
                    val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                        ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                    if (code !in 200..299) error("Telegram API HTTP $code")
                    val root = JSONObject(body)
                    if (!root.optBoolean("ok", false)) error("Telegram API ok=false")
                    val arr = root.optJSONArray("result") ?: JSONArray()
                    val regex = Regex("(?:vless|vmess|trojan|ss|hy2|hysteria2|tuic|wg|wireguard|socks5?)://[^\\s]+", RegexOption.IGNORE_CASE)
                    val found = LinkedHashSet<String>()
                    for (i in 0 until arr.length()) {
                        val upd = arr.optJSONObject(i) ?: continue
                        val msg = upd.optJSONObject("message") ?: upd.optJSONObject("channel_post") ?: continue
                        val text = msg.optString("text") + "\n" + msg.optString("caption")
                        regex.findAll(text).forEach { m -> found.add(m.value.trim()) }
                    }
                    found.toList()
                } finally {
                    conn.disconnect()
                }
            }
        }

    fun toSlipNetNode(profile: SlipNetProfile): NodeItem = NodeItem(
        name = profile.name,
        protocol = ProtocolType.SOCKS,
        server = "127.0.0.1",
        port = profile.port,
        rawUri = "socks5://127.0.0.1:${profile.port}#${Uri.encode(profile.name)}"
    )

    private fun trustAllManager(): TrustManager = object : X509TrustManager {
        override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
        override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
        override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    }
}
