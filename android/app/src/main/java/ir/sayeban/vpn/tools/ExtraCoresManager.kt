package ir.sayeban.vpn.tools

import android.content.Context
import android.os.Build
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.vpn.SayebanVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.zip.GZIPInputStream
import java.util.zip.ZipInputStream

data class CoreBinarySpec(
    val id: String,
    val titleFa: String,
    val titleEn: String,
    val binName: String,
    val defaultPort: Int,
    val githubRepo: String,
    val releaseUrl: String,
    val assetKeywords: List<String>,
    val isExtraCore: Boolean
)

data class CoreBinaryStatus(
    val spec: CoreBinarySpec,
    val installed: Boolean,
    val sizeBytes: Long,
    val running: Boolean,
    val portOpen: Boolean,
    val version: String,
    val sha256: String = "",
    val fromNativeLib: Boolean = false,
    val execRestrictedByAndroid: Boolean = false
)

object ExtraCoresManager {

    val PSIPHON_COUNTRIES = listOf(
        "AUTO" to "خودکار (Auto)",
        "DE" to "آلمان (DE)",
        "NL" to "هلند (NL)",
        "GB" to "بریتانیا (GB)",
        "US" to "آمریکا (US)",
        "CA" to "کانادا (CA)",
        "FR" to "فرانسه (FR)",
        "CH" to "سوئیس (CH)",
        "SE" to "سوئد (SE)",
        "FI" to "فنلاند (FI)",
        "SG" to "سنگاپور (SG)",
        "JP" to "ژاپن (JP)"
    )

    val CATALOG: List<CoreBinarySpec> = listOf(
        CoreBinarySpec(
            id = "xray",
            titleFa = "Xray-core (XTLS / xHTTP / Reality)",
            titleEn = "Xray-core (XTLS / xHTTP / Reality)",
            binName = "xray",
            defaultPort = 10818,
            githubRepo = "XTLS/Xray-core",
            releaseUrl = "https://github.com/XTLS/Xray-core/releases/latest",
            assetKeywords = listOf("android"),
            isExtraCore = true
        ),
        CoreBinarySpec(
            id = "mihomo",
            titleFa = "Mihomo (Clash Meta)",
            titleEn = "Mihomo (Clash Meta)",
            binName = "mihomo",
            defaultPort = 10819,
            githubRepo = "MetaCubeX/mihomo",
            releaseUrl = "https://github.com/MetaCubeX/mihomo/releases/latest",
            assetKeywords = listOf("android"),
            isExtraCore = true
        ),
        CoreBinarySpec(
            id = "hysteria",
            titleFa = "Hysteria2 (مستقل QUIC)",
            titleEn = "Hysteria2 (Standalone QUIC)",
            binName = "hysteria",
            defaultPort = 10822,
            githubRepo = "apernet/hysteria",
            releaseUrl = "https://github.com/apernet/hysteria/releases/latest",
            assetKeywords = listOf("android"),
            isExtraCore = true
        ),
        CoreBinarySpec(
            id = "gost",
            titleFa = "GoST v3 (چندپروتکلی و رله)",
            titleEn = "GoST v3 (Multi-protocol & Relay)",
            binName = "gost",
            defaultPort = 10823,
            githubRepo = "go-gost/gost",
            releaseUrl = "https://github.com/go-gost/gost/releases/latest",
            assetKeywords = listOf("android"),
            isExtraCore = true
        ),
        CoreBinarySpec(
            id = "psiphon",
            titleFa = "Psiphon (تونل سایفون)",
            titleEn = "Psiphon Tunnel Core",
            binName = "psiphon-tunnel-core",
            defaultPort = 10824,
            githubRepo = "Psiphon-Labs/psiphon-tunnel-core-binaries",
            releaseUrl = "https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries",
            assetKeywords = listOf("android"),
            isExtraCore = false
        ),
        CoreBinarySpec(
            id = "i2pd",
            titleFa = "I2Pd (شبکه ناشناس I2P)",
            titleEn = "I2Pd (Invisible Internet)",
            binName = "i2pd",
            defaultPort = 4444,
            githubRepo = "PurpleI2P/i2pd",
            releaseUrl = "https://github.com/PurpleI2P/i2pd/releases/latest",
            assetKeywords = listOf("android"),
            isExtraCore = false
        )
    )

    private val procs = ConcurrentHashMap<String, Process>()

    fun deviceAbi(): String = Build.SUPPORTED_ABIS.firstOrNull().orEmpty().ifBlank { "arm64-v8a" }

    private fun abiTokens(abi: String): List<String> = when {
        abi.contains("arm64", true) -> listOf("arm64-v8a", "arm64", "aarch64")
        abi.contains("armeabi", true) -> listOf("armeabi-v7a", "arm-v7", "armv7", "arm32", "arm")
        abi.contains("x86_64", true) -> listOf("x86_64", "amd64", "64")
        else -> listOf("x86", "386")
    }

    fun binDir(context: Context): File = File(context.filesDir, "bin").apply { mkdirs() }
    fun coreWorkDir(context: Context, id: String): File = File(context.filesDir, "cores/$id").apply { mkdirs() }

    fun binaryFile(context: Context, id: String): File {
        val spec = CATALOG.firstOrNull { it.id == id }
        return File(binDir(context), spec?.binName ?: id)
    }

    fun nativeLibFile(context: Context, binName: String): File? {
        val dir = context.applicationInfo?.nativeLibraryDir ?: return null
        val candidates = listOf(
            File(dir, "lib${binName}.so"),
            File(dir, "lib${binName.replace('-', '_')}.so")
        )
        return candidates.firstOrNull { it.exists() && it.isFile && it.length() > 1024L }
    }

    fun resolveExecutable(context: Context, id: String): Pair<File, Boolean> {
        val spec = CATALOG.firstOrNull { it.id == id }
        val binName = spec?.binName ?: id
        val native = nativeLibFile(context, binName)
        if (native != null) return native to true
        return File(binDir(context), binName) to false
    }

    fun isAndroidWxRestricted(context: Context, fromNativeLib: Boolean): Boolean {
        if (fromNativeLib) return false
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            context.applicationInfo.targetSdkVersion >= Build.VERSION_CODES.Q
    }

    fun saveManualImportMeta(context: Context, id: String, file: File) {
        val sha = runCatching { sha256File(file) }.getOrDefault("")
        saveVersion(context, id, "imported (${deviceAbi()})")
        if (sha.isNotBlank()) saveHash(context, id, sha)
    }

    fun deleteCore(context: Context, id: String): Boolean {
        stop(id)
        val f = binaryFile(context, id)
        val deleted = if (f.exists()) f.delete() else false
        runCatching {
            val v = loadVersions(context)
            v.remove(id)
            versionsFile(context).writeText(v.toString())
        }
        runCatching {
            val h = loadHashes(context)
            h.remove(id)
            hashesFile(context).writeText(h.toString())
        }
        SayebanVpnService.appendLog("INFO: Deleted core binary $id (deleted=$deleted)")
        return deleted
    }

    fun buildTermuxCommand(id: String, port: Int): String = when (id) {
        "xray" -> "pkg install xray && xray run -c ~/sayeban-xray.json"
        "mihomo" -> "pkg install mihomo && mihomo -f ~/sayeban-mihomo.yaml"
        "hysteria" -> "hysteria client -c ~/sayeban-hy2.yaml"
        "gost" -> "gost -L socks5://127.0.0.1:$port"
        "psiphon" -> "psiphon-tunnel-core -config ~/psiphon.config"
        "i2pd" -> "pkg install i2pd && i2pd --httpproxy.enabled=true --socksproxy.enabled=true"
        else -> "$id # port $port"
    }

    fun buildFullTermuxSetupScript(id: String, port: Int): String = when (id) {
        "xray" -> """
            pkg update -y && pkg install -y curl unzip
            # Install Xray-core inside Termux and start on 127.0.0.1:$port
            pkg install -y xray || true
            echo "Put your exported config in ~/sayeban-xray.json and run:"
            echo "xray run -c ~/sayeban-xray.json"
        """.trimIndent()
        "mihomo" -> """
            pkg update -y && pkg install -y curl
            pkg install -y mihomo || true
            echo "Put your exported config in ~/sayeban-mihomo.yaml and run:"
            echo "mihomo -f ~/sayeban-mihomo.yaml"
        """.trimIndent()
        "gost" -> """
            pkg update -y && pkg install -y golang
            go install github.com/go-gost/gost/cmd/gost@latest
            ~/go/bin/gost -L socks5://127.0.0.1:$port
        """.trimIndent()
        "i2pd" -> """
            pkg update -y && pkg install -y i2pd
            i2pd --httpproxy.enabled=true --httpproxy.port=4444 --socksproxy.enabled=true --socksproxy.port=4447
        """.trimIndent()
        "tor" -> """
            pkg update -y && pkg install -y tor
            tor --SocksPort $port
        """.trimIndent()
        else -> buildTermuxCommand(id, port)
    }

    fun isRunning(id: String): Boolean {
        val p = procs[id] ?: return false
        return runCatching { p.exitValue(); false }.getOrDefault(true)
    }

    fun stop(id: String) {
        procs.remove(id)?.let { p ->
            runCatching { p.destroy() }
            SayebanVpnService.appendLog("INFO: Stopped core/sidecar $id")
        }
    }

    suspend fun refreshStatuses(context: Context): List<CoreBinaryStatus> = withContext(Dispatchers.IO) {
        val meta = loadVersions(context)
        val hashes = loadHashes(context)
        CATALOG.map { spec ->
            val (f, fromNative) = resolveExecutable(context, spec.id)
            val installed = f.exists() && f.isFile && f.length() > 1024L
            val open = LatencyTester.tcpPing("127.0.0.1", spec.defaultPort, 300) != null
            CoreBinaryStatus(
                spec = spec,
                installed = installed,
                sizeBytes = if (installed) f.length() else 0L,
                running = isRunning(spec.id),
                portOpen = open,
                version = meta.optString(spec.id).ifBlank { if (fromNative) "bundled" else "" },
                sha256 = hashes.optString(spec.id),
                fromNativeLib = fromNative,
                execRestrictedByAndroid = installed && isAndroidWxRestricted(context, fromNative)
            )
        }
    }

    suspend fun probePsiphonLocalTunnel(socksPort: Int = 10824): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val proxy = Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", socksPort.coerceIn(1024, 65535)))
            val t0 = System.nanoTime()
            val conn = (URL("https://cp.cloudflare.com/generate_204").openConnection(proxy) as HttpURLConnection).apply {
                connectTimeout = 7_000
                readTimeout = 7_000
                instanceFollowRedirects = false
            }
            val code = conn.responseCode
            conn.disconnect()
            if (code !in 200..204) error("HTTP $code")
            ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1)
        }
    }

    suspend fun downloadLatestForAndroid(
        context: Context,
        id: String,
        onStatus: (String) -> Unit = {},
        onProgress: (Float, String) -> Unit = { _, _ -> }
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val spec = CATALOG.firstOrNull { it.id == id }
                ?: error("هسته ناشناخته: $id")
            val abi = deviceAbi()
            val tokens = abiTokens(abi)

            onStatus("بررسی آخرین نسخه ${spec.id} برای $abi...")
            onProgress(0.05f, "بررسی نسخه...")
            // Special check: Psiphon publishes raw binaries under master branch, not GitHub releases
            if (id == "psiphon") {
                val rawUrl = when {
                    abi.contains("arm64", true) -> "https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/android/psiphon-tunnel-core-arm64-v8a"
                    abi.contains("armeabi", true) -> "https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/android/psiphon-tunnel-core-armeabi-v7a"
                    else -> "https://github.com/Psiphon-Labs/psiphon-tunnel-core-binaries/raw/master/android/psiphon-tunnel-core-x86_64"
                }
                val bytes = downloadBytesStream(rawUrl) { pct, label ->
                    onProgress(pct, label)
                } ?: error("دانلود مستقیم Psiphon برای $abi در دسترس نیست. فایل باینری را از ${spec.releaseUrl} بگیرید و دستی ایمپورت کنید.")
                val sha = sha256Hex(bytes)
                val dest = binaryFile(context, id)
                dest.writeBytes(bytes)
                dest.setExecutable(true, true)
                saveVersion(context, id, "master ($abi)")
                saveHash(context, id, sha)
                onProgress(1f, "نصب شد")
                SayebanVpnService.appendLog("INFO: Downloaded Psiphon binary (${bytes.size} bytes, sha256=${sha.take(12)}...)")
                return@runCatching "master ($abi)"
            }

            val apiUrl = "https://api.github.com/repos/${spec.githubRepo}/releases/latest"
            val apiText = httpGetText(apiUrl)
                ?: error("عدم دسترسی به GitHub API برای ${spec.githubRepo}")
            val relJson = JSONObject(apiText)
            val tag = relJson.optString("tag_name", "latest")
            val assets = relJson.optJSONArray("assets") ?: JSONArray()

            var matchedName = ""
            var matchedUrl = ""
            var bestScore = -1
            for (i in 0 until assets.length()) {
                val a = assets.optJSONObject(i) ?: continue
                val name = a.optString("name").lowercase(Locale.US)
                val url = a.optString("browser_download_url")
                if (url.isBlank()) continue
                if (name.endsWith(".sha256") || name.endsWith(".sig") || name.endsWith(".dgst") || name.endsWith(".apk")) continue
                val hasAndroid = spec.assetKeywords.all { name.contains(it) }
                if (!hasAndroid) continue
                val abiMatchIdx = tokens.indexOfFirst { name.contains(it) }
                if (abiMatchIdx < 0) continue
                val score = 100 - abiMatchIdx * 10 + (if (name.endsWith(".zip")) 5 else 0)
                if (score > bestScore) {
                    bestScore = score
                    matchedName = a.optString("name")
                    matchedUrl = url
                }
            }

            if (matchedUrl.isBlank()) {
                error("پکیج آماده اندروید ($abi) در آخرین ریلیز ${spec.githubRepo} منتشر نشده است. می‌توانید باینری اندرویدی را از منبع معتبر دانلود و با دکمه ایمپورت اضافه کنید.")
            }

            // Look for matching .sha256 / .dgst sidecar published in release assets
            var expectedSha = ""
            for (i in 0 until assets.length()) {
                val a = assets.optJSONObject(i) ?: continue
                val name = a.optString("name")
                if (name.equals("$matchedName.sha256", true) || name.equals("$matchedName.dgst", true)) {
                    val sidecarUrl = a.optString("browser_download_url")
                    if (sidecarUrl.isNotBlank()) {
                        val txt = httpGetText(sidecarUrl).orEmpty()
                        expectedSha = Regex("[a-fA-F0-9]{64}").find(txt)?.value?.lowercase(Locale.US).orEmpty()
                    }
                    break
                }
            }

            onStatus("در حال دانلود $matchedName...")
            val bytes = downloadBytesStream(matchedUrl) { pct, label ->
                onProgress(pct, "$matchedName · $label")
            } ?: error("خطا در دانلود $matchedName")

            val actualArchiveSha = sha256Hex(bytes)
            if (expectedSha.isNotBlank() && !actualArchiveSha.equals(expectedSha, true)) {
                error("عدم تطابق SHA-256 فایل دانلودشده! نصب متوقف شد.")
            }

            onProgress(0.95f, "در حال استخراج...")
            val dest = binaryFile(context, id)

            val extracted = when {
                matchedName.endsWith(".zip", true) -> extractFirstMatchingFromZip(bytes, spec.binName, dest)
                matchedName.endsWith(".gz", true) && !matchedName.endsWith(".tar.gz", true) -> {
                    GZIPInputStream(ByteArrayInputStream(bytes)).use { g ->
                        FileOutputStream(dest).use { out -> g.copyTo(out) }
                    }
                    true
                }
                else -> {
                    dest.writeBytes(bytes)
                    true
                }
            }
            if (!extracted || !dest.exists() || dest.length() < 1024L) {
                error("استخراج باینری ${spec.binName} از آرشیو $matchedName موفق نبود")
            }
            dest.setExecutable(true, true)
            val binSha = sha256File(dest)
            saveVersion(context, id, tag)
            saveHash(context, id, binSha)
            onProgress(1f, "نصب کامل شد")
            val verifyTag = if (expectedSha.isNotBlank()) "SHA-256 تایید شد" else "sha256=${binSha.take(12)}..."
            SayebanVpnService.appendLog("INFO: Installed $id $tag ($abi, ${dest.length()} bytes, $verifyTag)")
            if (expectedSha.isNotBlank()) "$tag · SHA-256 ✓" else tag
        }
    }

    suspend fun startExtraCoreWithNode(
        context: Context,
        id: String,
        node: NodeItem,
        settings: SayebanSettings
    ): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val spec = CATALOG.firstOrNull { it.id == id } ?: error("هسته نامعتبر: $id")
            val (bin, fromNative) = resolveExecutable(context, id)
            require(bin.exists() && bin.length() > 1024L) {
                "باینری ${spec.titleEn} نصب نیست. ابتدا آن را دانلود یا ایمپورت کنید."
            }
            if (!fromNative) {
                runCatching { bin.setReadable(true, false) }
                runCatching { bin.setExecutable(true, false) }
            }
            val work = coreWorkDir(context, id)
            val port = spec.defaultPort

            val args: List<String> = when (id) {
                "xray" -> {
                    val cfg = File(work, "config.json")
                    cfg.writeText(ConfigLabTools.exportXrayJson(node, settings.copy(mixedPort = port)))
                    listOf("run", "-c", cfg.absolutePath)
                }
                "mihomo" -> {
                    val cfg = File(work, "config.yaml")
                    cfg.writeText(ConfigLabTools.exportMihomoYaml(node, settings.copy(mixedPort = port)))
                    listOf("-d", work.absolutePath, "-f", cfg.absolutePath)
                }
                "hysteria" -> {
                    val cfg = File(work, "config.yaml")
                    cfg.writeText(ConfigLabTools.exportHysteria2Yaml(node, port))
                    listOf("client", "-c", cfg.absolutePath)
                }
                "gost" -> ConfigLabTools.exportGostArgs(node, port)
                else -> error("برای این سرویس از دکمه اختصاصی خودش استفاده کنید")
            }

            launchProc(id, bin, args, work, fromNative)
            port
        }
    }

    suspend fun startPsiphon(
        context: Context,
        countryCode: String,
        socksPort: Int = 10824
    ): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val (bin, fromNative) = resolveExecutable(context, "psiphon")
            require(bin.exists() && bin.length() > 1024L) {
                "باینری Psiphon نصب نیست. می‌توانید دانلود کنید یا از اپ رسمی سایفون استفاده کنید."
            }
            if (!fromNative) {
                runCatching { bin.setReadable(true, false) }
                runCatching { bin.setExecutable(true, false) }
            }
            val work = coreWorkDir(context, "psiphon")
            val cfg = File(work, "psiphon.config")
            val json = JSONObject().apply {
                put("LocalSocksProxyPort", socksPort.coerceIn(1024, 65535))
                put("DataRootDirectory", work.absolutePath)
                if (countryCode.isNotBlank() && !countryCode.equals("AUTO", true)) {
                    put("EgressRegion", countryCode.uppercase())
                }
                put("ClientPlatform", "Android_${Build.VERSION.RELEASE}_Sayeban")
                put("ClientVersion", "1")
            }
            cfg.writeText(json.toString(2))
            launchProc("psiphon", bin, listOf("-config", cfg.absolutePath), work, fromNative)
            socksPort
        }
    }

    suspend fun startI2pd(context: Context, httpPort: Int = 4444, socksPort: Int = 4447): Result<Int> =
        withContext(Dispatchers.IO) {
            runCatching {
                val (bin, fromNative) = resolveExecutable(context, "i2pd")
                require(bin.exists() && bin.length() > 1024L) {
                    "باینری i2pd نصب نیست. می‌توانید دانلود یا ایمپورت کنید."
                }
                if (!fromNative) {
                    runCatching { bin.setReadable(true, false) }
                    runCatching { bin.setExecutable(true, false) }
                }
                val work = coreWorkDir(context, "i2pd")
                val args = listOf(
                    "--datadir=${work.absolutePath}",
                    "--httpproxy.enabled=true",
                    "--httpproxy.address=127.0.0.1",
                    "--httpproxy.port=$httpPort",
                    "--socksproxy.enabled=true",
                    "--socksproxy.address=127.0.0.1",
                    "--socksproxy.port=$socksPort"
                )
                launchProc("i2pd", bin, args, work, fromNative)
                socksPort
            }
        }

    private fun launchProc(id: String, bin: File, args: List<String>, workDir: File, fromNative: Boolean) {
        stop(id)
        val pb = ProcessBuilder(listOf(bin.absolutePath) + args)
            .directory(workDir)
            .redirectErrorStream(true)
        val proc = try {
            pb.start()
        } catch (t: Throwable) {
            val msg = t.message.orEmpty()
            val isPermission = msg.contains("error=13", true) || msg.contains("Permission denied", true) || msg.contains("EACCES", true)
            if (isPermission && !fromNative && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                throw IllegalStateException(
                    "محدودیت امنیتی اندروید ۱۰+ (W^X / SELinux) اجازه اجرای باینری دانلودشده از حافظه برنامه را نمی‌دهد. برای اتصال مستقیم از هسته داخلی sing-box (libbox) استفاده کنید یا با دکمه «خروجی کانفیگ / Termux» هسته $id را در Termux اجرا و به پورت محلی آن متصل شوید."
                )
            }
            throw t
        }
        procs[id] = proc
        SayebanVpnService.appendLog("INFO: Started $id ${args.joinToString(" ")}")
        Thread {
            runCatching {
                proc.inputStream.bufferedReader().forEachLine { line ->
                    SayebanVpnService.appendLog("[$id] $line")
                }
            }
            procs.remove(id, proc)
        }.apply { isDaemon = true; start() }
    }

    private fun extractFirstMatchingFromZip(zipBytes: ByteArray, wantedName: String, dest: File): Boolean {
        ZipInputStream(ByteArrayInputStream(zipBytes)).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val base = entry.name.substringAfterLast('/')
                if (!entry.isDirectory && (base.equals(wantedName, true) || base.startsWith(wantedName, true))) {
                    FileOutputStream(dest).use { out -> zis.copyTo(out) }
                    return true
                }
                entry = zis.nextEntry
            }
        }
        return false
    }

    private fun httpGetText(url: String): String? = runCatching {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 9_000
            readTimeout = 12_000
            setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
            setRequestProperty("Accept", "application/vnd.github+json")
        }
        try {
            if (conn.responseCode in 200..299) conn.inputStream.bufferedReader().use { it.readText() }
            else null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun downloadBytesStream(
        url: String,
        onProgress: (Float, String) -> Unit
    ): ByteArray? = runCatching {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 12_000
            readTimeout = 60_000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
        }
        try {
            if (conn.responseCode !in 200..299) return@runCatching null
            val total = conn.contentLengthLong
            val bos = ByteArrayOutputStream()
            val buf = ByteArray(16 * 1024)
            var downloaded = 0L
            var lastEmit = 0L
            conn.inputStream.use { input ->
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    bos.write(buf, 0, read)
                    downloaded += read
                    val now = System.currentTimeMillis()
                    if (now - lastEmit > 180L) {
                        lastEmit = now
                        val mb = String.format(Locale.US, "%.1f MB", downloaded / 1_048_576.0)
                        val pct = if (total > 0L) (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 0.94f) else 0.4f
                        onProgress(pct, if (total > 0L) "${(pct * 100).toInt()}% ($mb)" else mb)
                    }
                }
            }
            bos.toByteArray()
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun sha256Hex(bytes: ByteArray): String {
        val md = MessageDigest.getInstance("SHA-256")
        return md.digest(bytes).joinToString("") { String.format(Locale.US, "%02x", it) }
    }

    private fun sha256File(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(16 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { String.format(Locale.US, "%02x", it) }
    }

    private fun versionsFile(context: Context) = File(context.filesDir, "cores_versions.json")
    private fun hashesFile(context: Context) = File(context.filesDir, "cores_sha256.json")

    private fun loadVersions(context: Context): JSONObject {
        val f = versionsFile(context)
        if (!f.exists()) return JSONObject()
        return runCatching { JSONObject(f.readText()) }.getOrDefault(JSONObject())
    }

    private fun saveVersion(context: Context, id: String, version: String) {
        runCatching {
            val obj = loadVersions(context)
            obj.put(id, version)
            versionsFile(context).writeText(obj.toString())
        }
    }

    private fun loadHashes(context: Context): JSONObject {
        val f = hashesFile(context)
        if (!f.exists()) return JSONObject()
        return runCatching { JSONObject(f.readText()) }.getOrDefault(JSONObject())
    }

    private fun saveHash(context: Context, id: String, hash: String) {
        runCatching {
            val obj = loadHashes(context)
            obj.put(id, hash)
            hashesFile(context).writeText(obj.toString())
        }
    }
}
