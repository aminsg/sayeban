package ir.sayeban.vpn.data

import ir.sayeban.vpn.model.NodeItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.net.InetSocketAddress
import java.net.Socket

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
