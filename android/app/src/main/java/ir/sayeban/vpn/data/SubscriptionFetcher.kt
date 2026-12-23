package ir.sayeban.vpn.data

import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.parser.UriParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

data class SubscriptionFetchResult(
    val updatedSub: SubscriptionItem,
    val nodes: List<NodeItem>,
    val error: String? = null
)

object SubscriptionFetcher {

    suspend fun fetch(sub: SubscriptionItem): SubscriptionFetchResult = withContext(Dispatchers.IO) {
        val urlStr = sub.url.trim()
        if (!urlStr.startsWith("http://", ignoreCase = true) && !urlStr.startsWith("https://", ignoreCase = true)) {
            return@withContext SubscriptionFetchResult(
                updatedSub = sub.copy(lastError = "Invalid URL"),
                nodes = emptyList(),
                error = "Invalid URL"
            )
        }
        var conn: HttpURLConnection? = null
        try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                connectTimeout = 12_000
                readTimeout = 15_000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "Sayeban-Android/3.8.0")
            }
            val code = conn.responseCode
            if (code !in 200..299) {
                val err = "HTTP $code"
                return@withContext SubscriptionFetchResult(
                    updatedSub = sub.copy(lastError = err),
                    nodes = emptyList(),
                    error = err
                )
            }
            val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val userInfoHeader = conn.getHeaderField("Subscription-Userinfo")
                ?: conn.getHeaderField("subscription-userinfo")
                ?: ""
            val usage = parseUserInfo(userInfoHeader)
            val parsed = UriParser.parseBatch(body, subscriptionId = sub.id)
            val updated = sub.copy(
                updatedAt = System.currentTimeMillis(),
                nodeCount = parsed.size,
                uploadBytes = usage["upload"] ?: sub.uploadBytes,
                downloadBytes = usage["download"] ?: sub.downloadBytes,
                totalBytes = usage["total"] ?: sub.totalBytes,
                expireUnixSec = usage["expire"] ?: sub.expireUnixSec,
                lastError = ""
            )
            SubscriptionFetchResult(updatedSub = updated, nodes = parsed)
        } catch (t: Throwable) {
            val msg = t.message ?: t.javaClass.simpleName
            SubscriptionFetchResult(
                updatedSub = sub.copy(lastError = msg),
                nodes = emptyList(),
                error = msg
            )
        } finally {
            conn?.disconnect()
        }
    }

    private fun parseUserInfo(header: String): Map<String, Long> {
        if (header.isBlank()) return emptyMap()
        return header.split(";").mapNotNull { part ->
            val kv = part.trim().split("=", limit = 2)
            if (kv.size != 2) return@mapNotNull null
            val key = kv[0].trim().lowercase()
            val value = kv[1].trim().toLongOrNull() ?: return@mapNotNull null
            key to value
        }.toMap()
    }
}
