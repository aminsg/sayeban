package ir.sayeban.vpn.tools

import ir.sayeban.vpn.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class ReleaseCheckResult(
    val ok: Boolean,
    val currentVersion: String,
    val latestVersion: String = "",
    val hasUpdate: Boolean = false,
    val releaseNotes: String = "",
    val htmlUrl: String = "",
    val apkDownloadUrl: String = "",
    val error: String = ""
)

object UpdateChecker {

    suspend fun checkLatestRelease(
        repo: String = "aminsg/sayeban",
        currentVersion: String = BuildConfig.VERSION_NAME
    ): ReleaseCheckResult = withContext(Dispatchers.IO) {
        val cleanRepo = repo.trim().removePrefix("https://github.com/").trim('/')
        if (!cleanRepo.contains('/')) {
            return@withContext ReleaseCheckResult(
                ok = false,
                currentVersion = currentVersion,
                error = "نام مخزن گیت‌هاب نامعتبر است"
            )
        }
        val conn = try {
            val url = URL("https://api.github.com/repos/$cleanRepo/releases/latest")
            (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 9000
                readTimeout = 9000
                requestMethod = "GET"
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "Sayeban-Android/$currentVersion")
            }
        } catch (e: Exception) {
            return@withContext ReleaseCheckResult(
                ok = false,
                currentVersion = currentVersion,
                error = e.message ?: "خطا در اتصال به گیت‌هاب"
            )
        }

        try {
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                return@withContext ReleaseCheckResult(
                    ok = false,
                    currentVersion = currentVersion,
                    error = if (code == 404) "نسخه منتشرشده‌ای در گیت‌هاب یافت نشد" else "پاسخ HTTP $code از گیت‌هاب"
                )
            }
            val obj = JSONObject(body)
            val tag = obj.optString("tag_name").ifBlank { obj.optString("name") }
            val latest = normalizeVersion(tag)
            val notes = obj.optString("body").take(800)
            val htmlUrl = obj.optString("html_url")
            var apkUrl = ""
            val assets = obj.optJSONArray("assets")
            if (assets != null) {
                for (i in 0 until assets.length()) {
                    val a = assets.optJSONObject(i) ?: continue
                    val name = a.optString("name").lowercase()
                    if (name.endsWith(".apk")) {
                        val dl = a.optString("browser_download_url")
                        if (apkUrl.isBlank() || name.contains("universal") || name.contains("arm64")) {
                            apkUrl = dl
                        }
                    }
                }
            }
            ReleaseCheckResult(
                ok = true,
                currentVersion = currentVersion,
                latestVersion = latest,
                hasUpdate = compareSemver(latest, currentVersion) > 0,
                releaseNotes = notes,
                htmlUrl = htmlUrl,
                apkDownloadUrl = apkUrl
            )
        } catch (e: Exception) {
            ReleaseCheckResult(
                ok = false,
                currentVersion = currentVersion,
                error = e.message ?: "خطا در بررسی نسخه جدید"
            )
        } finally {
            conn.disconnect()
        }
    }

    fun normalizeVersion(raw: String): String =
        raw.trim().removePrefix("v").removePrefix("V").substringBefore("-").substringBefore("+")

    fun compareSemver(a: String, b: String): Int {
        val pa = normalizeVersion(a).split('.').map { it.toIntOrNull() ?: 0 }
        val pb = normalizeVersion(b).split('.').map { it.toIntOrNull() ?: 0 }
        val max = maxOf(pa.size, pb.size, 3)
        for (i in 0 until max) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }
}
