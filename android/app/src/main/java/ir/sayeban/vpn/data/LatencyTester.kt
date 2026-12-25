package ir.sayeban.vpn.data

import ir.sayeban.vpn.model.NodeItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.Socket
import java.net.URL
import kotlin.math.abs

data class TcpProbeResult(
    val host: String,
    val port: Int,
    val samplesMs: List<Int>,
    val minMs: Int?,
    val avgMs: Int?,
    val maxMs: Int?,
    val jitterMs: Int?,
    val lossPct: Int,
    val ok: Boolean
)

data class SpeedTestResult(
    val ok: Boolean,
    val viaProxy: Boolean,
    val routeLabel: String,
    val tcpMs: Int? = null,
    val httpPingMs: Int? = null,
    val jitterMs: Int? = null,
    val lossPct: Int = 0,
    val downloadMbps: Double = 0.0,
    val uploadMbps: Double = 0.0,
    val exitIp: String = "",
    val elapsedMs: Long = 0L,
    val phase: String = "done",
    val error: String = ""
)

object LatencyTester {

    suspend fun tcpPing(host: String, port: Int, timeoutMs: Int = 3_000): Int? = withContext(Dispatchers.IO) {
        if (host.isBlank() || port !in 1..65535) return@withContext null
        val start = System.nanoTime()
        runCatching {
            Socket().use { socket ->
                socket.connect(InetSocketAddress(host, port), timeoutMs)
            }
            ((System.nanoTime() - start) / 1_000_000L).toInt().coerceAtLeast(1)
        }.getOrNull()
    }

    suspend fun tcpPingMulti(
        host: String,
        port: Int,
        samples: Int = 4,
        timeoutMs: Int = 2_600
    ): TcpProbeResult = withContext(Dispatchers.IO) {
        val count = samples.coerceIn(1, 8)
        val okSamples = mutableListOf<Int>()
        for (i in 0 until count) {
            val ms = tcpPing(host, port, timeoutMs)
            if (ms != null) okSamples.add(ms)
        }
        val lossPct = (((count - okSamples.size).toDouble() / count.toDouble()) * 100.0).toInt()
        if (okSamples.isEmpty()) {
            return@withContext TcpProbeResult(host, port, emptyList(), null, null, null, null, 100, false)
        }
        val jitter = if (okSamples.size >= 2) {
            okSamples.zipWithNext { a, b -> abs(b - a) }.average().toInt()
        } else {
            0
        }
        TcpProbeResult(
            host = host,
            port = port,
            samplesMs = okSamples,
            minMs = okSamples.minOrNull(),
            avgMs = okSamples.average().toInt(),
            maxMs = okSamples.maxOrNull(),
            jitterMs = jitter,
            lossPct = lossPct,
            ok = true
        )
    }

    suspend fun httpRealDelay(
        proxyPort: Int? = null,
        probeUrl: String = "https://cp.cloudflare.com/generate_204",
        timeoutMs: Int = 5_500
    ): Int? = withContext(Dispatchers.IO) {
        val proxy = proxyPort?.takeIf { it in 1024..65535 }?.let {
            Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", it))
        }
        val start = System.nanoTime()
        runCatching {
            val conn = (if (proxy != null) URL(probeUrl).openConnection(proxy) else URL(probeUrl).openConnection()) as HttpURLConnection
            try {
                conn.connectTimeout = timeoutMs
                conn.readTimeout = timeoutMs
                conn.instanceFollowRedirects = false
                conn.setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                val code = conn.responseCode
                if (code in 200..204) ((System.nanoTime() - start) / 1_000_000L).toInt().coerceAtLeast(1) else null
            } finally {
                conn.disconnect()
            }
        }.getOrNull()
    }

    suspend fun fetchExitIp(proxyPort: Int? = null, timeoutMs: Int = 5_000): String = withContext(Dispatchers.IO) {
        val proxy = proxyPort?.takeIf { it in 1024..65535 }?.let {
            Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", it))
        }
        for (url in listOf("https://api.ipify.org", "https://icanhazip.com")) {
            val ip = runCatching {
                val conn = (if (proxy != null) URL(url).openConnection(proxy) else URL(url).openConnection()) as HttpURLConnection
                try {
                    conn.connectTimeout = timeoutMs
                    conn.readTimeout = timeoutMs
                    conn.setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                    val body = conn.inputStream.bufferedReader().use { it.readText().trim() }
                    body.takeIf { it.length in 7..45 && !it.contains('<') }.orEmpty()
                } finally {
                    conn.disconnect()
                }
            }.getOrDefault("")
            if (ip.isNotBlank()) return@withContext ip
        }
        ""
    }

    suspend fun runSpeedTest(
        nodeHost: String = "",
        nodePort: Int = 0,
        proxyPort: Int? = null,
        downloadBytes: Int = 2_000_000,
        uploadBytes: Int = 262_144,
        onProgress: (SpeedTestResult) -> Unit = {}
    ): SpeedTestResult = withContext(Dispatchers.IO) {
        val tStart = System.currentTimeMillis()
        val viaProxy = proxyPort != null && proxyPort in 1024..65535
        val routeLabel = if (viaProxy) "SOCKS5 :$proxyPort" else "Direct"
        val proxy = if (viaProxy) Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", proxyPort!!)) else null

        // Step 1: TCP probe to selected node (if provided)
        val tcpProbe = if (nodeHost.isNotBlank() && nodePort in 1..65535) {
            onProgress(SpeedTestResult(false, viaProxy, routeLabel, phase = "tcp"))
            tcpPingMulti(nodeHost, nodePort, samples = 3, timeoutMs = 2_500)
        } else null

        // Step 2: HTTP Real Delay + Jitter/Loss (3 samples)
        onProgress(
            SpeedTestResult(
                ok = false,
                viaProxy = viaProxy,
                routeLabel = routeLabel,
                tcpMs = tcpProbe?.avgMs,
                phase = "ping"
            )
        )
        val pingSamples = mutableListOf<Int>()
        for (i in 0 until 3) {
            val ms = httpRealDelay(if (viaProxy) proxyPort else null, timeoutMs = 5_000)
            if (ms != null) pingSamples.add(ms)
        }
        val httpPing = if (pingSamples.isNotEmpty()) pingSamples.average().toInt() else null
        val httpJitter = if (pingSamples.size >= 2) {
            pingSamples.zipWithNext { a, b -> abs(b - a) }.average().toInt()
        } else {
            tcpProbe?.jitterMs
        }
        val httpLoss = (((3 - pingSamples.size) / 3.0) * 100.0).toInt()

        // Step 3: Exit IP
        val exitIp = fetchExitIp(if (viaProxy) proxyPort else null, timeoutMs = 4_500)

        // Step 4: Download Throughput
        onProgress(
            SpeedTestResult(
                ok = false,
                viaProxy = viaProxy,
                routeLabel = routeLabel,
                tcpMs = tcpProbe?.avgMs,
                httpPingMs = httpPing,
                jitterMs = httpJitter,
                lossPct = httpLoss,
                exitIp = exitIp,
                phase = "download"
            )
        )
        var dlMbps = 0.0
        val dlTargets = listOf(
            "https://speed.cloudflare.com/__down?bytes=${downloadBytes.coerceIn(250_000, 10_000_000)}",
            "https://cachefly.cachefly.net/1mb.test"
        )
        for (dlUrl in dlTargets) {
            val measured = runCatching {
                val conn = (if (proxy != null) URL(dlUrl).openConnection(proxy) else URL(dlUrl).openConnection()) as HttpURLConnection
                try {
                    conn.connectTimeout = 7_000
                    conn.readTimeout = 14_000
                    conn.setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                    if (conn.responseCode !in 200..299) return@runCatching 0.0
                    val buf = ByteArray(16 * 1024)
                    var totalBytes = 0L
                    val d0 = System.nanoTime()
                    var lastEmit = 0L
                    conn.inputStream.use { inp ->
                        while (true) {
                            val n = inp.read(buf)
                            if (n <= 0) break
                            totalBytes += n
                            val now = System.nanoTime()
                            val elapsedSec = ((now - d0) / 1_000_000_000.0).coerceAtLeast(0.05)
                            if (now - lastEmit > 180_000_000L && totalBytes > 32_768L) {
                                lastEmit = now
                                val curMbps = (totalBytes * 8.0) / (elapsedSec * 1_000_000.0)
                                onProgress(
                                    SpeedTestResult(
                                        ok = false,
                                        viaProxy = viaProxy,
                                        routeLabel = routeLabel,
                                        tcpMs = tcpProbe?.avgMs,
                                        httpPingMs = httpPing,
                                        jitterMs = httpJitter,
                                        lossPct = httpLoss,
                                        downloadMbps = curMbps,
                                        exitIp = exitIp,
                                        phase = "download"
                                    )
                                )
                            }
                            if (elapsedSec > 10.0) break
                        }
                    }
                    val totalSec = ((System.nanoTime() - d0) / 1_000_000_000.0).coerceAtLeast(0.05)
                    if (totalBytes > 16_384L) (totalBytes * 8.0) / (totalSec * 1_000_000.0) else 0.0
                } finally {
                    conn.disconnect()
                }
            }.getOrDefault(0.0)
            if (measured > 0.05) {
                dlMbps = measured
                break
            }
        }

        // Step 5: Upload Throughput
        onProgress(
            SpeedTestResult(
                ok = false,
                viaProxy = viaProxy,
                routeLabel = routeLabel,
                tcpMs = tcpProbe?.avgMs,
                httpPingMs = httpPing,
                jitterMs = httpJitter,
                lossPct = httpLoss,
                downloadMbps = dlMbps,
                exitIp = exitIp,
                phase = "upload"
            )
        )
        val ulMbps = runCatching {
            val payload = ByteArray(uploadBytes.coerceIn(65_536, 1_048_576)) { 0x53 }
            val url = URL("https://speed.cloudflare.com/__up")
            val conn = (if (proxy != null) url.openConnection(proxy) else url.openConnection()) as HttpURLConnection
            try {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.connectTimeout = 7_000
                conn.readTimeout = 12_000
                conn.setFixedLengthStreamingMode(payload.size)
                conn.setRequestProperty("Content-Type", "application/octet-stream")
                conn.setRequestProperty("User-Agent", "Sayeban-Android/4.2.0")
                val u0 = System.nanoTime()
                conn.outputStream.use { out ->
                    var off = 0
                    val chunk = 16 * 1024
                    while (off < payload.size) {
                        val len = minOf(chunk, payload.size - off)
                        out.write(payload, off, len)
                        off += len
                    }
                    out.flush()
                }
                val code = conn.responseCode
                val uSec = ((System.nanoTime() - u0) / 1_000_000_000.0).coerceAtLeast(0.05)
                if (code in 200..299) (payload.size * 8.0) / (uSec * 1_000_000.0) else 0.0
            } finally {
                conn.disconnect()
            }
        }.getOrDefault(0.0)

        val ok = httpPing != null || dlMbps > 0.05 || tcpProbe?.ok == true
        SpeedTestResult(
            ok = ok,
            viaProxy = viaProxy,
            routeLabel = routeLabel,
            tcpMs = tcpProbe?.avgMs,
            httpPingMs = httpPing,
            jitterMs = httpJitter,
            lossPct = httpLoss,
            downloadMbps = dlMbps,
            uploadMbps = ulMbps,
            exitIp = exitIp,
            elapsedMs = System.currentTimeMillis() - tStart,
            phase = "done",
            error = if (ok) "" else "Speed test could not reach probe endpoints"
        )
    }

    suspend fun testAll(
        nodes: List<NodeItem>,
        concurrency: Int = 8,
        onProgress: (id: String, pingMs: Int?) -> Unit
    ) = coroutineScope {
        val gate = Semaphore(concurrency.coerceIn(1, 16))
        nodes.map { node ->
            async {
                val ms = gate.withPermit {
                    tcpPing(node.server, node.port)
                }
                onProgress(node.id, ms)
            }
        }.awaitAll()
    }
}
