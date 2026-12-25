package ir.sayeban.vpn.tools

import android.content.Context
import android.net.Uri
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.vpn.SayebanVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

data class FirefoxLocation(
    val code: String,
    val nameFa: String,
    val nameEn: String,
    val flag: String,
    val latencyMs: Int? = null
)

data class FirefoxAccountInfo(
    val id: String,
    val name: String,
    val email: String,
    val active: Boolean,
    val enabled: Boolean,
    val status: String
)

data class FirefoxCoreStatus(
    val reachable: Boolean,
    val authRequired: Boolean = false,
    val state: String = "stopped",
    val connected: Boolean = false,
    val currentLocation: String = "auto",
    val version: String = "",
    val accounts: List<FirefoxAccountInfo> = emptyList(),
    val error: String = ""
)

data class SidecarStatus(
    val id: String,
    val binaryInstalled: Boolean,
    val running: Boolean,
    val portOpen: Boolean,
    val port: Int,
    val error: String = ""
)

object SidecarTools {

    val BUILTIN_FIREFOX_LOCATIONS = listOf(
        FirefoxLocation("auto", "بهترین کشور (خودکار)", "Best Location (Auto)", "🌐"),
        FirefoxLocation("fastest", "سریع‌ترین سرور", "Fastest Location", "⚡"),
        FirefoxLocation("de", "آلمان", "Germany", "🇩🇪"),
        FirefoxLocation("nl", "هلند", "Netherlands", "🇳🇱"),
        FirefoxLocation("gb", "بریتانیا", "United Kingdom", "🇬🇧"),
        FirefoxLocation("us", "آمریکا", "United States", "🇺🇸"),
        FirefoxLocation("ca", "کانادا", "Canada", "🇨🇦"),
        FirefoxLocation("fr", "فرانسه", "France", "🇫🇷"),
        FirefoxLocation("ch", "سوئیس", "Switzerland", "🇨🇭"),
        FirefoxLocation("se", "سوئد", "Sweden", "🇸🇪"),
        FirefoxLocation("no", "نروژ", "Norway", "🇳🇴"),
        FirefoxLocation("fi", "فنلاند", "Finland", "🇫🇮"),
        FirefoxLocation("at", "اتریش", "Austria", "🇦🇹"),
        FirefoxLocation("it", "ایتالیا", "Italy", "🇮🇹"),
        FirefoxLocation("es", "اسپانیا", "Spain", "🇪🇸"),
        FirefoxLocation("pl", "لهستان", "Poland", "🇵🇱"),
        FirefoxLocation("sg", "سنگاپور", "Singapore", "🇸🇬"),
        FirefoxLocation("jp", "ژاپن", "Japan", "🇯🇵"),
        FirefoxLocation("au", "استرالیا", "Australia", "🇦🇺")
    )

    val TOR_BRIDGE_PRESETS = listOf(
        "Snowflake" to "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org/ fronts=www.cdn77.com,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478 utls-imitate=hellorandomizedalpn",
        "Meek Lite" to "meek_lite 192.0.2.2:2 97700DFE9F483596DDA6264C4D7DF7641E1E39CE url=https://meek.azureedge.net/ front=ajax.aspnetcdn.com"
    )

    private val runningProcs = ConcurrentHashMap<String, Process>()

    fun binDir(context: Context): File = File(context.filesDir, "bin").apply { mkdirs() }

    fun binaryFile(context: Context, id: String): File {
        val name = when (id) {
            "dnstt", "noizdns" -> "dnstt-client"
            "slipstream" -> "slipstream-client"
            "firefox" -> "arman-vpn-core"
            else -> id
        }
        return File(binDir(context), name)
    }

    fun isBinaryInstalled(context: Context, id: String): Boolean {
        val f = binaryFile(context, id)
        return f.exists() && f.isFile && f.length() > 0L
    }

    fun importBinary(context: Context, id: String, uri: Uri): Result<File> = runCatching {
        val dest = binaryFile(context, id)
        val input = context.contentResolver.openInputStream(uri)
            ?: error("امکان خواندن فایل انتخاب‌شده وجود ندارد")
        input.use { src ->
            FileOutputStream(dest).use { dst -> src.copyTo(dst) }
        }
        dest.setExecutable(true, true)
        SayebanVpnService.appendLog("INFO: Imported binary for $id (${dest.length()} bytes)")
        dest
    }

    fun isRunning(id: String): Boolean {
        val p = runningProcs[id] ?: return false
        return runCatching { p.exitValue(); false }.getOrDefault(true)
    }

    fun stopSidecar(id: String) {
        runningProcs.remove(id)?.let { proc ->
            runCatching { proc.destroy() }
            SayebanVpnService.appendLog("INFO: Stopped sidecar $id")
        }
    }

    suspend fun probeStatus(context: Context, id: String, port: Int): SidecarStatus = withContext(Dispatchers.IO) {
        val open = LatencyTester.tcpPing("127.0.0.1", port, timeoutMs = 450) != null
        SidecarStatus(
            id = id,
            binaryInstalled = isBinaryInstalled(context, id),
            running = isRunning(id),
            portOpen = open,
            port = port
        )
    }

    suspend fun startSidecar(
        context: Context,
        id: String,
        args: List<String>,
        envExtra: Map<String, String> = emptyMap()
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val bin = binaryFile(context, id)
            require(bin.exists() && bin.length() > 0L) {
                "باینری $id در دستگاه نصب نیست. می‌توانید باینری اندروید را ایمپورت کنید یا به پورت سرویس محلی متصل شوید."
            }
            runCatching { bin.setReadable(true, false) }
            runCatching { bin.setExecutable(true, false) }
            stopSidecar(id)
            val pb = ProcessBuilder(listOf(bin.absolutePath) + args)
                .directory(bin.parentFile)
                .redirectErrorStream(true)
            pb.environment().putAll(envExtra)
            val proc = try {
                pb.start()
            } catch (t: Throwable) {
                val msg = t.message.orEmpty()
                if ((msg.contains("error=13", true) || msg.contains("Permission denied", true) || msg.contains("EACCES", true)) &&
                    android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q
                ) {
                    throw IllegalStateException(
                        "محدودیت امنیتی اندروید ۱۰+ (W^X / SELinux) اجازه اجرای باینری $id از حافظه برنامه را نمی‌دهد. آن را در Termux اجرا کنید و فقط پورت محلی آن را به سایه‌بان بدهید."
                    )
                }
                throw t
            }
            runningProcs[id] = proc
            SayebanVpnService.appendLog("INFO: Started sidecar $id ${args.joinToString(" ")}")

            Thread {
                runCatching {
                    proc.inputStream.bufferedReader().forEachLine { line ->
                        SayebanVpnService.appendLog("[$id] $line")
                    }
                }
                runningProcs.remove(id, proc)
            }.apply { isDaemon = true; start() }
            Unit
        }
    }

    fun startTor(
        context: Context,
        socksPort: Int,
        controlPort: Int,
        bridges: String,
        exitCountry: String
    ): Result<Unit> {
        val torDir = File(context.filesDir, "tor").apply { mkdirs() }
        val dataDir = File(torDir, "data").apply { mkdirs() }
        val torrc = File(torDir, "torrc")
        val lines = mutableListOf(
            "SocksPort 127.0.0.1:$socksPort",
            "ControlPort 127.0.0.1:$controlPort",
            "DataDirectory ${dataDir.absolutePath}",
            "AvoidDiskWrites 1"
        )
        if (exitCountry.trim().length == 2) {
            lines.add("ExitNodes {${exitCountry.trim().lowercase()}}")
            lines.add("StrictNodes 1")
        }
        val bridgeLines = bridges.lineSequence().map { it.trim() }.filter { it.isNotEmpty() && !it.startsWith("#") }.toList()
        if (bridgeLines.isNotEmpty()) {
            lines.add("UseBridges 1")
            bridgeLines.forEach { lines.add("Bridge $it") }
        }
        torrc.writeText(lines.joinToString("\n") + "\n")
        return if (isBinaryInstalled(context, "tor")) {
            val pb = ProcessBuilder(listOf(binaryFile(context, "tor").absolutePath, "-f", torrc.absolutePath))
                .directory(torDir)
                .redirectErrorStream(true)
            runCatching {
                stopSidecar("tor")
                val torBin = binaryFile(context, "tor")
                runCatching { torBin.setReadable(true, false) }
                runCatching { torBin.setExecutable(true, false) }
                val proc = try {
                    pb.start()
                } catch (t: Throwable) {
                    val msg = t.message.orEmpty()
                    if ((msg.contains("error=13", true) || msg.contains("Permission denied", true)) &&
                        android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q
                    ) {
                        throw IllegalStateException("محدودیت اندروید ۱۰+ (W^X) اجازه اجرای Tor از حافظه اپ را نمی‌دهد. اپ Orbot یا Termux را روی پورت $socksPort اجرا و به آن متصل شوید.")
                    }
                    throw t
                }
                runningProcs["tor"] = proc
                SayebanVpnService.appendLog("INFO: Started Tor (SOCKS 127.0.0.1:$socksPort)")
                Thread {
                    runCatching {
                        proc.inputStream.bufferedReader().forEachLine { SayebanVpnService.appendLog("[tor] $it") }
                    }
                    runningProcs.remove("tor", proc)
                }.apply { isDaemon = true; start() }
                Unit
            }
        } else {
            Result.failure(IllegalStateException("باینری Tor نصب نیست. می‌توانید Orbot را نصب و روی پورت 9050 استفاده کنید یا باینری Tor اندروید را ایمپورت کنید."))
        }
    }

    suspend fun torNewIdentity(controlPort: Int): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            Socket().use { s ->
                s.soTimeout = 4_000
                s.connect(InetSocketAddress("127.0.0.1", controlPort.coerceIn(1, 65535)), 3_000)
                val out = s.getOutputStream()
                out.write("AUTHENTICATE \"\"\r\nSIGNAL NEWNYM\r\nQUIT\r\n".toByteArray(Charsets.US_ASCII))
                out.flush()
                val resp = s.getInputStream().bufferedReader().use { it.readText() }
                if (!resp.contains("250 OK", ignoreCase = true)) {
                    error(resp.trim().ifBlank { "Tor ControlPort rejected NEWNYM" })
                }
            }
            Unit
        }
    }

    suspend fun startDnstt(
        context: Context,
        domain: String,
        pubkey: String,
        resolver: String,
        dohUrl: String,
        listenPort: Int
    ): Result<Unit> {
        val d = domain.trim()
        val pk = pubkey.trim()
        if (d.isEmpty() || pk.isEmpty()) {
            return Result.failure(IllegalArgumentException("دامنه (domain) و کلید عمومی (pubkey) الزامی است"))
        }
        val args = mutableListOf<String>()
        if (dohUrl.isNotBlank()) {
            args.add("-doh"); args.add(dohUrl.trim())
        } else {
            args.add("-udp"); args.add(resolver.trim().ifBlank { "1.1.1.1:53" })
        }
        args.add("-pubkey"); args.add(pk)
        args.add(d)
        args.add("127.0.0.1:${listenPort.coerceIn(1024, 65535)}")
        return startSidecar(context, "dnstt", args)
    }

    suspend fun startSlipstream(
        context: Context,
        domain: String,
        resolver: String,
        listenPort: Int
    ): Result<Unit> {
        val d = domain.trim()
        if (d.isEmpty()) return Result.failure(IllegalArgumentException("دامنه Slipstream الزامی است"))
        val args = listOf(
            "--domain", d,
            "--resolver", resolver.trim().ifBlank { "1.1.1.1:53" },
            "--tcp-listen-port", listenPort.coerceIn(1024, 65535).toString()
        )
        return startSidecar(context, "slipstream", args)
    }

    suspend fun startNaive(
        context: Context,
        proxyUrl: String,
        listenPort: Int
    ): Result<Unit> {
        val u = proxyUrl.trim()
        if (!u.startsWith("https://", true) && !u.startsWith("quic://", true)) {
            return Result.failure(IllegalArgumentException("آدرس باید با https:// یا quic:// شروع شود"))
        }
        val args = listOf(
            "--listen=socks://127.0.0.1:${listenPort.coerceIn(1024, 65535)}",
            "--proxy=$u"
        )
        return startSidecar(context, "naive", args)
    }

    suspend fun startAether(
        context: Context,
        transport: String,
        scanMode: String,
        port: Int,
        noize: Boolean,
        torInside: Boolean
    ): Result<Unit> {
        val args = mutableListOf(
            when (transport.lowercase()) {
                "wg" -> "--wg"
                "gool" -> "--gool"
                else -> "--masque"
            },
            "--scan", scanMode.lowercase(),
            "--bind", "127.0.0.1:${port.coerceIn(1024, 65535)}"
        )
        if (noize) args.add("--noize")
        if (torInside) args.add("--tor")
        return startSidecar(context, "aether", args)
    }

    // --- Mozilla Firefox VPN (live Mozilla catalog + local arman-vpn-core API) ---

    suspend fun fetchFirefoxLocations(
        dashboardPort: Int = 10820,
        localToken: String = "",
        host: String = "127.0.0.1"
    ): List<FirefoxLocation> =
        withContext(Dispatchers.IO) {
            val knownFlags = BUILTIN_FIREFOX_LOCATIONS.associateBy { it.code }
            // 1. Try local/LAN arman-vpn-core dashboard first
            runCatching {
                val res = armanRequest(dashboardPort, "GET", "/api/locations", null, localToken, 1_800, host)
                if (res.first in 200..299) {
                    val obj = JSONObject(res.second)
                    val arr = obj.optJSONArray("locations") ?: obj.optJSONArray("servers")
                    if (arr != null && arr.length() > 0) {
                        val out = mutableListOf(BUILTIN_FIREFOX_LOCATIONS[0], BUILTIN_FIREFOX_LOCATIONS[1])
                        val seen = mutableSetOf("auto", "fastest")
                        for (i in 0 until arr.length()) {
                            val it = arr.optJSONObject(i) ?: continue
                            val code = it.optString("code").ifBlank { it.optString("country_code") }.lowercase()
                            if (code.isBlank() || !seen.add(code)) continue
                            val known = knownFlags[code]
                            val ping = it.optInt("ping_ms", -1).takeIf { p -> p > 0 }
                            out.add(
                                FirefoxLocation(
                                    code = code,
                                    nameFa = known?.nameFa ?: it.optString("name", code.uppercase()),
                                    nameEn = it.optString("name", known?.nameEn ?: code.uppercase()),
                                    flag = known?.flag ?: "🏳️",
                                    latencyMs = ping
                                )
                            )
                        }
                        if (out.size > 2) return@withContext out
                    }
                }
            }

            // 2. Live Mozilla official server list
            runCatching {
                val conn = (URL("https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/vpn-serverlist/records")
                    .openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5_000
                    readTimeout = 6_000
                    setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    conn.disconnect()
                    val recs = JSONObject(body).optJSONArray("data") ?: JSONArray()
                    val out = mutableListOf(BUILTIN_FIREFOX_LOCATIONS[0], BUILTIN_FIREFOX_LOCATIONS[1])
                    val seen = mutableSetOf("auto", "fastest")
                    for (i in 0 until recs.length()) {
                        val r = recs.optJSONObject(i) ?: continue
                        val code = r.optString("code").lowercase()
                        if (code.isBlank() || !seen.add(code)) continue
                        val known = knownFlags[code]
                        out.add(
                            FirefoxLocation(
                                code = code,
                                nameFa = known?.nameFa ?: r.optString("name", code.uppercase()),
                                nameEn = r.optString("name", known?.nameEn ?: code.uppercase()),
                                flag = known?.flag ?: "🏳️"
                            )
                        )
                    }
                    if (out.size > 2) return@withContext out
                }
            }

            BUILTIN_FIREFOX_LOCATIONS
        }

    suspend fun fetchFirefoxCoreStatus(
        dashboardPort: Int = 10820,
        localToken: String = "",
        host: String = "127.0.0.1"
    ): FirefoxCoreStatus =
        withContext(Dispatchers.IO) {
            val cleanHost = host.trim().ifBlank { "127.0.0.1" }
            runCatching {
                val (code, body) = armanRequest(dashboardPort, "GET", "/api/status", null, localToken, 2_000, cleanHost)
                if (code == 401) {
                    return@withContext FirefoxCoreStatus(reachable = true, authRequired = true, error = "X-Local-Token لازم است")
                }
                if (code !in 200..299) {
                    return@withContext FirefoxCoreStatus(reachable = true, error = "HTTP $code")
                }
                val d = JSONObject(body)
                val rawState = d.opt("state")
                val stateStr = when (rawState) {
                    is String -> rawState
                    is JSONObject -> rawState.optString("status").ifBlank { rawState.optString("state") }.ifBlank { "stopped" }
                    else -> "stopped"
                }
                val connected = d.optBoolean("connected", false) || stateStr.equals("connected", true) || stateStr.equals("ready", true)
                val loc = d.optString("selection").ifBlank { d.optString("location") }.ifBlank { "auto" }.lowercase()
                val accounts = mutableListOf<FirefoxAccountInfo>()
                val (accCode, accBody) = armanRequest(dashboardPort, "GET", "/api/accounts", null, localToken, 1_800, cleanHost)
                if (accCode in 200..299) {
                    val accArr = runCatching { JSONArray(accBody) }.getOrNull()
                        ?: runCatching { JSONObject(accBody).optJSONArray("accounts") }.getOrNull()
                        ?: JSONArray()
                    for (i in 0 until accArr.length()) {
                        val a = accArr.optJSONObject(i) ?: continue
                        val id = a.optString("id").ifBlank { a.optString("email") }
                        if (id.isBlank()) continue
                        accounts.add(
                            FirefoxAccountInfo(
                                id = id,
                                name = a.optString("name").ifBlank { a.optString("email").ifBlank { id } },
                                email = a.optString("email"),
                                active = a.optBoolean("active", false),
                                enabled = a.optBoolean("enabled", true),
                                status = a.optString("status", "ready")
                            )
                        )
                    }
                }
                FirefoxCoreStatus(
                    reachable = true,
                    state = stateStr,
                    connected = connected,
                    currentLocation = loc,
                    version = d.optString("version"),
                    accounts = accounts
                )
            }.getOrElse {
                FirefoxCoreStatus(reachable = false, error = "هسته Firefox VPN روی $cleanHost:$dashboardPort پاسخ نداد")
            }
        }

    suspend fun firefoxPower(
        dashboardPort: Int,
        on: Boolean,
        token: String,
        host: String = "127.0.0.1"
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val (code, body) = armanRequest(dashboardPort, "POST", "/api/power", JSONObject().put("on", on), token, 5_000, host)
            if (code !in 200..299) error(body.ifBlank { "HTTP $code" })
            Unit
        }
    }

    suspend fun firefoxSelectLocation(
        dashboardPort: Int,
        locationCode: String,
        token: String,
        host: String = "127.0.0.1"
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val country = when (locationCode.lowercase()) {
                "auto", "recommended" -> ""
                "fastest" -> "fastest"
                else -> locationCode.uppercase()
            }
            val (code, body) = armanRequest(dashboardPort, "POST", "/api/location", JSONObject().put("country", country), token, 5_000, host)
            if (code !in 200..299) error(body.ifBlank { "HTTP $code" })
            Unit
        }
    }

    suspend fun firefoxDeleteAccount(
        dashboardPort: Int,
        accountId: String,
        token: String,
        host: String = "127.0.0.1"
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val (code, body) = armanRequest(dashboardPort, "DELETE", "/api/accounts/${Uri.encode(accountId)}", JSONObject(), token, 5_000, host)
            if (code !in 200..299) error(body.ifBlank { "HTTP $code" })
            Unit
        }
    }

    fun buildLocalSocksNode(name: String, port: Int, host: String = "127.0.0.1"): NodeItem {
        val cleanHost = host.trim().ifBlank { "127.0.0.1" }
        val safePort = port.coerceIn(1, 65535)
        return NodeItem(
            name = name,
            protocol = ProtocolType.SOCKS,
            server = cleanHost,
            port = safePort,
            rawUri = "socks5://$cleanHost:$safePort#${Uri.encode(name)}"
        )
    }

    private fun armanRequest(
        port: Int,
        method: String,
        path: String,
        body: JSONObject?,
        token: String,
        timeoutMs: Int = 5_000,
        host: String = "127.0.0.1"
    ): Pair<Int, String> {
        val cleanHost = host.trim().ifBlank { "127.0.0.1" }
        val conn = (URL("http://$cleanHost:${port.coerceIn(1024, 65535)}$path").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            if (token.isNotBlank()) setRequestProperty("X-Local-Token", token.trim())
            if (method != "GET" && method != "HEAD") {
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
        }
        return try {
            if (method != "GET" && method != "HEAD") {
                conn.outputStream.use { it.write((body ?: JSONObject()).toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            code to text
        } finally {
            conn.disconnect()
        }
    }
}
