package ir.sayeban.vpn.tools

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URL

/**
 * Local offline-safe cache manager for sing-box binary rule-sets (.srs).
 *
 * Fixes the cold-start GitHub failure where `type: "remote"` rule-sets pointing at
 * `raw.githubusercontent.com` block VPN startup or throw GitHub errors when GitHub is filtered.
 * Files are downloaded atomically via multi-mirror fallback (jsDelivr CDN -> GitHub raw) and
 * referenced as `type: "local"` in `SingBoxConfigBuilder`.
 */
object SrsRuleSetManager {

    data class RuleSetSpec(
        val tag: String,
        val fileName: String,
        val urls: List<String>
    )

    data class CacheStatus(
        val cachedCount: Int,
        val totalCount: Int,
        val totalBytes: Long,
        val cachedTags: Set<String>
    )

    val SPECS: List<RuleSetSpec> = listOf(
        RuleSetSpec(
            tag = "geosite-ir",
            fileName = "geosite-ir.srs",
            urls = listOf(
                "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-ir.srs",
                "https://fastly.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-ir.srs",
                "https://gcore.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-ir.srs",
                "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-ir.srs"
            )
        ),
        RuleSetSpec(
            tag = "geoip-ir",
            fileName = "geoip-ir.srs",
            urls = listOf(
                "https://cdn.jsdelivr.net/gh/SagerNet/sing-geoip@rule-set/geoip-ir.srs",
                "https://fastly.jsdelivr.net/gh/SagerNet/sing-geoip@rule-set/geoip-ir.srs",
                "https://gcore.jsdelivr.net/gh/SagerNet/sing-geoip@rule-set/geoip-ir.srs",
                "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-ir.srs"
            )
        ),
        RuleSetSpec(
            tag = "geosite-ads",
            fileName = "geosite-category-ads-all.srs",
            urls = listOf(
                "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-category-ads-all.srs",
                "https://fastly.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-category-ads-all.srs",
                "https://gcore.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-category-ads-all.srs",
                "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-category-ads-all.srs"
            )
        )
    )

    private const val MIN_VALID_BYTES = 64L

    fun rulesDir(context: Context): File = File(context.filesDir, "rules").apply { mkdirs() }

    /**
     * Returns only rule-sets that exist locally and are valid non-empty binary files.
     */
    fun cachedRuleSetPaths(context: Context): Map<String, String> {
        val dir = rulesDir(context)
        val out = linkedMapOf<String, String>()
        for (spec in SPECS) {
            val file = File(dir, spec.fileName)
            if (file.isFile && file.length() > MIN_VALID_BYTES) {
                out[spec.tag] = file.absolutePath
            }
        }
        return out
    }

    fun status(context: Context): CacheStatus {
        val dir = rulesDir(context)
        var bytes = 0L
        val tags = linkedSetOf<String>()
        for (spec in SPECS) {
            val file = File(dir, spec.fileName)
            if (file.isFile && file.length() > MIN_VALID_BYTES) {
                bytes += file.length()
                tags.add(spec.tag)
            }
        }
        return CacheStatus(
            cachedCount = tags.size,
            totalCount = SPECS.size,
            totalBytes = bytes,
            cachedTags = tags
        )
    }

    fun missingTags(context: Context): List<String> {
        val cached = cachedRuleSetPaths(context).keys
        return SPECS.map { it.tag }.filter { it !in cached }
    }

    /**
     * Downloads all missing (or all if [force] is true) .srs rule-sets with multi-mirror fallback.
     * Uses the local HTTP/SOCKS mixed proxy port when provided and reachable.
     */
    suspend fun downloadAll(
        context: Context,
        proxyPort: Int? = null,
        force: Boolean = false
    ): Result<Int> = withContext(Dispatchers.IO) {
        runCatching {
            val dir = rulesDir(context)
            val proxy = proxyPort
                ?.takeIf { it in 1024..65535 }
                ?.let { Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", it)) }

            var downloaded = 0
            var lastErr: Throwable? = null

            for (spec in SPECS) {
                val target = File(dir, spec.fileName)
                if (!force && target.isFile && target.length() > MIN_VALID_BYTES) {
                    continue
                }
                val tmp = File(dir, "${spec.fileName}.tmp")
                var saved = false
                val candidates = buildList {
                    if (proxy != null) {
                        for (u in spec.urls) add(proxy to u)
                    }
                    for (u in spec.urls) add(Proxy.NO_PROXY to u)
                }
                for ((useProxy, urlStr) in candidates) {
                    try {
                        val conn = (URL(urlStr).openConnection(useProxy) as HttpURLConnection).apply {
                            connectTimeout = 9_000
                            readTimeout = 15_000
                            instanceFollowRedirects = true
                            setRequestProperty("User-Agent", "Sayeban-Android/4.2")
                        }
                        val code = conn.responseCode
                        if (code in 200..299) {
                            conn.inputStream.use { input ->
                                tmp.outputStream().use { output ->
                                    input.copyTo(output)
                                }
                            }
                            if (tmp.length() > MIN_VALID_BYTES) {
                                if (target.exists()) target.delete()
                                if (tmp.renameTo(target)) {
                                    downloaded++
                                    saved = true
                                } else {
                                    tmp.copyTo(target, overwrite = true)
                                    tmp.delete()
                                    downloaded++
                                    saved = true
                                }
                            } else {
                                tmp.delete()
                            }
                        }
                        conn.disconnect()
                        if (saved) break
                    } catch (t: Throwable) {
                        lastErr = t
                        runCatching { tmp.delete() }
                    }
                }
            }
            val nowCached = cachedRuleSetPaths(context).size
            if (downloaded == 0 && nowCached == 0 && lastErr != null) {
                throw IllegalStateException("دانلود فایل‌های .srs ناموفق بود (آینه‌ها در دسترس نبودند): ${lastErr.message}", lastErr)
            }
            downloaded
        }
    }
}
