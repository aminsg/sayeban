package ir.sayeban.vpn.tools

import android.content.Context
import android.util.Base64
import ir.sayeban.vpn.model.DailyUsageStat
import ir.sayeban.vpn.model.NotificationEntry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object SyncAndStats {

    private const val MAX_NOTIFICATIONS = 100
    private const val MAX_DAYS = 90
    private const val ENVELOPE_PREFIX = "SAYEBAN_E2E_V1:"

    private val rng = SecureRandom()
    private val dayFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    private val _notifications = MutableStateFlow<List<NotificationEntry>>(emptyList())
    val notifications: StateFlow<List<NotificationEntry>> = _notifications.asStateFlow()

    private val _usageStats = MutableStateFlow<List<DailyUsageStat>>(emptyList())
    val usageStats: StateFlow<List<DailyUsageStat>> = _usageStats.asStateFlow()

    @Volatile
    private var loaded = false

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        loaded = true
        _notifications.value = loadNotifications(context)
        _usageStats.value = loadUsage(context)
    }

    @Synchronized
    fun addNotification(
        context: Context,
        title: String,
        body: String,
        level: String = "info"
    ) {
        ensureLoaded(context)
        val entry = NotificationEntry(
            title = title.trim().ifBlank { "Sayeban" },
            body = body.trim(),
            level = level
        )
        val next = (listOf(entry) + _notifications.value).take(MAX_NOTIFICATIONS)
        _notifications.value = next
        saveNotifications(context, next)
    }

    @Synchronized
    fun clearNotifications(context: Context) {
        ensureLoaded(context)
        _notifications.value = emptyList()
        saveNotifications(context, emptyList())
    }

    @Synchronized
    fun recordUsage(
        context: Context,
        rxBytes: Long,
        txBytes: Long,
        durationSec: Long,
        nodeName: String
    ) {
        ensureLoaded(context)
        val safeRx = rxBytes.coerceAtLeast(0L)
        val safeTx = txBytes.coerceAtLeast(0L)
        val safeDur = durationSec.coerceAtLeast(0L)
        if (safeRx == 0L && safeTx == 0L && safeDur == 0L) return

        val key = dayFmt.format(Date())
        val map = _usageStats.value.associateBy { it.dayKey }.toMutableMap()
        val prev = map[key] ?: DailyUsageStat(dayKey = key)
        map[key] = prev.copy(
            rxBytes = prev.rxBytes + safeRx,
            txBytes = prev.txBytes + safeTx,
            durationSec = prev.durationSec + safeDur,
            lastNodeName = nodeName.ifBlank { prev.lastNodeName }
        )
        val sorted = map.values.sortedByDescending { it.dayKey }.take(MAX_DAYS)
        _usageStats.value = sorted
        saveUsage(context, sorted)
    }

    @Synchronized
    fun clearUsage(context: Context) {
        ensureLoaded(context)
        _usageStats.value = emptyList()
        saveUsage(context, emptyList())
    }

    fun todayTotalBytes(context: Context): Long {
        ensureLoaded(context)
        val today = dayFmt.format(Date())
        val stat = _usageStats.value.firstOrNull { it.dayKey == today } ?: return 0L
        return stat.rxBytes + stat.txBytes
    }

    fun monthTotalBytes(context: Context): Long {
        ensureLoaded(context)
        val monthPrefix = dayFmt.format(Date()).take(7) // yyyy-MM
        return _usageStats.value
            .filter { it.dayKey.startsWith(monthPrefix) }
            .sumOf { it.rxBytes + it.txBytes }
    }

    // --- E2E Encrypted Cloud Sync (PBKDF2WithHmacSHA256 + AES/GCM/NoPadding) ---

    fun encryptEnvelope(plainJson: String, passphrase: String): Result<String> = runCatching {
        require(passphrase.length >= 4) { "رمز همگام‌سازی حداقل ۴ کاراکتر باشد" }
        val salt = ByteArray(16).also(rng::nextBytes)
        val iv = ByteArray(12).also(rng::nextBytes)
        val key = deriveKey(passphrase, salt)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        val ct = cipher.doFinal(plainJson.toByteArray(Charsets.UTF_8))
        ENVELOPE_PREFIX +
            Base64.encodeToString(salt, Base64.NO_WRAP) + ":" +
            Base64.encodeToString(iv, Base64.NO_WRAP) + ":" +
            Base64.encodeToString(ct, Base64.NO_WRAP)
    }

    fun decryptEnvelope(envelope: String, passphrase: String): Result<String> = runCatching {
        require(passphrase.isNotBlank()) { "رمز همگام‌سازی وارد نشده است" }
        val clean = envelope.trim()
        require(clean.startsWith(ENVELOPE_PREFIX)) { "فرمت بسته رمزنگاری‌شده معتبر نیست ($ENVELOPE_PREFIX)" }
        val body = clean.removePrefix(ENVELOPE_PREFIX)
        val parts = body.split(":")
        require(parts.size == 3) { "ساختار بسته رمزنگاری‌شده ناقص است" }
        val salt = Base64.decode(parts[0], Base64.DEFAULT)
        val iv = Base64.decode(parts[1], Base64.DEFAULT)
        val ct = Base64.decode(parts[2], Base64.DEFAULT)
        val key = deriveKey(passphrase, salt)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
        String(cipher.doFinal(ct), Charsets.UTF_8)
    }

    suspend fun pushWebDav(
        url: String,
        username: String,
        password: String,
        payload: String
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanUrl = url.trim()
            require(cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
                "آدرس WebDAV نامعتبر است"
            }
            val conn = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "PUT"
                doOutput = true
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("Content-Type", "text/plain; charset=utf-8")
                if (username.isNotBlank() || password.isNotBlank()) {
                    val token = Base64.encodeToString(
                        "$username:$password".toByteArray(Charsets.UTF_8),
                        Base64.NO_WRAP
                    )
                    setRequestProperty("Authorization", "Basic $token")
                }
            }
            try {
                conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                if (code !in 200..299) error("WebDAV HTTP $code")
                "HTTP $code"
            } finally {
                conn.disconnect()
            }
        }
    }

    suspend fun pullWebDav(
        url: String,
        username: String,
        password: String
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanUrl = url.trim()
            require(cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
                "آدرس WebDAV نامعتبر است"
            }
            val conn = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 15_000
                if (username.isNotBlank() || password.isNotBlank()) {
                    val token = Base64.encodeToString(
                        "$username:$password".toByteArray(Charsets.UTF_8),
                        Base64.NO_WRAP
                    )
                    setRequestProperty("Authorization", "Basic $token")
                }
            }
            try {
                val code = conn.responseCode
                if (code !in 200..299) error("WebDAV HTTP $code")
                conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            } finally {
                conn.disconnect()
            }
        }
    }

    suspend fun pushGitHubGist(
        token: String,
        gistId: String,
        payload: String
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanToken = token.trim()
            require(cleanToken.isNotBlank()) { "توکن GitHub Gist الزامی است" }
            val cleanId = gistId.trim()
            val endpoint = if (cleanId.isNotBlank()) {
                "https://api.github.com/gists/$cleanId"
            } else {
                "https://api.github.com/gists"
            }
            val method = if (cleanId.isNotBlank()) "PATCH" else "POST"
            val bodyJson = JSONObject().apply {
                put("description", "Sayeban Encrypted Sync")
                put("public", false)
                put("files", JSONObject().put(
                    "sayeban-sync.txt",
                    JSONObject().put("content", payload)
                ))
            }.toString()

            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                doOutput = true
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("Authorization", "Bearer $cleanToken")
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("User-Agent", "Sayeban-Android/4.0.0")
            }
            try {
                conn.outputStream.use { it.write(bodyJson.toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                val resp = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                if (code !in 200..299) error("GitHub HTTP $code")
                JSONObject(resp).optString("id").ifBlank { cleanId }
            } finally {
                conn.disconnect()
            }
        }
    }

    suspend fun pullGitHubGist(
        token: String,
        gistId: String
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanToken = token.trim()
            val cleanId = gistId.trim()
            require(cleanToken.isNotBlank() && cleanId.isNotBlank()) {
                "توکن و شناسه Gist الزامی است"
            }
            val conn = (URL("https://api.github.com/gists/$cleanId").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("Authorization", "Bearer $cleanToken")
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "Sayeban-Android/4.0.0")
            }
            try {
                val code = conn.responseCode
                if (code !in 200..299) error("GitHub HTTP $code")
                val resp = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                val files = JSONObject(resp).optJSONObject("files") ?: error("فایل همگام‌سازی در Gist یافت نشد")
                val target = files.optJSONObject("sayeban-sync.txt")
                    ?: files.keys().asSequence().firstOrNull()?.let { files.optJSONObject(it) }
                    ?: error("محتوای Gist خالی است")
                target.optString("content").ifBlank {
                    val rawUrl = target.optString("raw_url")
                    require(rawUrl.isNotBlank()) { "محتوای فایل در Gist در دسترس نیست" }
                    val rawConn = (URL(rawUrl).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 10_000
                        readTimeout = 15_000
                    }
                    try {
                        rawConn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    } finally {
                        rawConn.disconnect()
                    }
                }
            } finally {
                conn.disconnect()
            }
        }
    }

    private fun deriveKey(passphrase: String, salt: ByteArray): SecretKeySpec {
        val spec = PBEKeySpec(passphrase.toCharArray(), salt, 50_000, 256)
        val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return SecretKeySpec(raw, "AES")
    }

    private fun notifFile(context: Context) = File(context.filesDir, "notifications.json")
    private fun usageFile(context: Context) = File(context.filesDir, "usage_stats.json")

    private fun loadNotifications(context: Context): List<NotificationEntry> {
        val f = notifFile(context)
        if (!f.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(f.readText())
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    add(
                        NotificationEntry(
                            id = o.optString("id").ifBlank { java.util.UUID.randomUUID().toString() },
                            timestampMs = o.optLong("ts", System.currentTimeMillis()),
                            title = o.optString("title"),
                            body = o.optString("body"),
                            level = o.optString("level", "info")
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    private fun saveNotifications(context: Context, list: List<NotificationEntry>) {
        runCatching {
            val arr = JSONArray()
            list.forEach { n ->
                arr.put(JSONObject().apply {
                    put("id", n.id)
                    put("ts", n.timestampMs)
                    put("title", n.title)
                    put("body", n.body)
                    put("level", n.level)
                })
            }
            notifFile(context).writeText(arr.toString())
        }
    }

    private fun loadUsage(context: Context): List<DailyUsageStat> {
        val f = usageFile(context)
        if (!f.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(f.readText())
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val key = o.optString("day")
                    if (key.isBlank()) continue
                    add(
                        DailyUsageStat(
                            dayKey = key,
                            rxBytes = o.optLong("rx", 0L),
                            txBytes = o.optLong("tx", 0L),
                            durationSec = o.optLong("dur", 0L),
                            lastNodeName = o.optString("node")
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    private fun saveUsage(context: Context, list: List<DailyUsageStat>) {
        runCatching {
            val arr = JSONArray()
            list.forEach { u ->
                arr.put(JSONObject().apply {
                    put("day", u.dayKey)
                    put("rx", u.rxBytes)
                    put("tx", u.txBytes)
                    put("dur", u.durationSec)
                    put("node", u.lastNodeName)
                })
            }
            usageFile(context).writeText(arr.toString())
        }
    }
}
