package ir.sayeban.vpn.vpn

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Network
import android.net.TrafficStats
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.Process
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import ir.sayeban.vpn.MainActivity
import ir.sayeban.vpn.R
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.config.SingBoxConfigBuilder
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.tools.SyncAndStats
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.model.TunnelState
import kotlinx.coroutines.Job
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class SayebanVpnService : VpnService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    @Volatile
    private var tunInterface: ParcelFileDescriptor? = null
    private var bridge: LibboxBridge? = null
    private var watchdogJob: Job? = null
    private var speedMeterJob: Job? = null
    private var currentSettings: SayebanSettings = SayebanSettings()
    private var sessionStartMs: Long = 0L
    private var sessionStartRx: Long = -1L
    private var sessionStartTx: Long = -1L
    private var sessionNodeName: String = ""
    private var quotaWarned = false
    @Volatile
    private var lastUnderlyingNetwork: Network? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_DISCONNECT -> {
                stopTunnel(preserveError = false)
                return START_NOT_STICKY
            }
            ACTION_NEXT_SERVER -> {
                val app = application as SayebanApp
                val eligible = app.store.nodes.value.filter { it.protocol != ProtocolType.OPENVPN }
                if (eligible.isNotEmpty()) {
                    val topStable = eligible
                        .sortedWith(
                            compareBy<NodeItem> { ir.sayeban.vpn.model.computeStabilityScore(it) == Int.MAX_VALUE }
                                .thenBy { ir.sayeban.vpn.model.computeStabilityScore(it) }
                                .thenBy { it.pingMs ?: Int.MAX_VALUE }
                        )
                        .take(3)
                    val curId = _state.value.activeNodeId ?: app.store.settings.value.selectedNodeId
                    val curIdx = topStable.indexOfFirst { it.id == curId }
                    val nextNode = topStable[(curIdx + 1) % topStable.size]
                    app.store.updateSettings { it.copy(selectedNodeId = nextNode.id) }
                    startTunnel(nextNode, app.store.settings.value)
                    return START_STICKY
                }
                return START_STICKY
            }
            ACTION_CYCLE_PRESET -> {
                val app = application as SayebanApp
                val presets = ir.sayeban.vpn.model.SAYEBAN_SCENARIO_PRESETS
                val curProfile = app.store.settings.value.usageProfile
                val curIdx = presets.indexOfFirst { it.id == curProfile }
                val next = presets[(curIdx + 1) % presets.size]
                app.store.updateSettings {
                    it.copy(
                        dnsServer = next.dnsServer,
                        domesticDns = next.domesticDns,
                        bootstrapDns = next.bootstrapDns,
                        routingMode = next.routingMode,
                        geoRulesEnabled = next.geoRulesEnabled,
                        fragmentEnabled = next.fragmentEnabled,
                        usageProfile = next.id
                    )
                }
                val activeNode = app.store.selectedNode()
                if (activeNode != null && _state.value.phase == TunnelPhase.CONNECTED) {
                    startTunnel(activeNode, app.store.settings.value)
                }
                return START_STICKY
            }
            ACTION_CONNECT, null -> {
                val app = application as SayebanApp
                val settings = app.store.settings.value
                val nodeId = intent?.getStringExtra(EXTRA_NODE_ID) ?: settings.selectedNodeId
                val node = app.store.nodes.value.firstOrNull { it.id == nodeId }
                    ?: app.store.selectedNode()
                if (node == null) {
                    val msg = if (settings.language == "fa") "هیچ سروری انتخاب نشده است" else "No server selected"
                    appendLog("ERROR: $msg")
                    emitState(TunnelPhase.ERROR, message = msg)
                    stopSelf()
                    return START_NOT_STICKY
                }
                startTunnel(node, settings)
            }
        }
        return START_STICKY
    }

    private fun startTunnel(node: NodeItem, settings: SayebanSettings) {
        currentSettings = settings
        val notif = buildNotification(
            if (settings.language == "fa") "در حال اتصال به ${node.name}..." else "Connecting to ${node.name}..."
        )
        startForegroundSafe(notif)

        if (node.protocol == ProtocolType.OPENVPN) {
            val msg = if (settings.language == "fa") {
                "کانفیگ OpenVPN (.ovpn) مستقیماً در هسته libbox (sing-box) اجرا نمی‌شود. از جزئیات سرور فایل .ovpn را ذخیره یا در OpenVPN Connect باز کنید."
            } else {
                "OpenVPN (.ovpn) profiles cannot run inside libbox (sing-box). Save or open the .ovpn file from Server Details."
            }
            appendLog("WARN: $msg")
            emitState(TunnelPhase.ERROR, nodeId = node.id, nodeName = node.name, message = msg)
            runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
            stopSelf()
            return
        }

        appendLog("INFO: Connecting to ${node.name} (${node.protocol.label} ${node.server}:${node.port})")
        emitState(
            phase = TunnelPhase.CONNECTING,
            nodeId = node.id,
            nodeName = node.name,
            message = if (settings.language == "fa") "در حال آماده‌سازی تونل..." else "Preparing tunnel..."
        )

        scope.launch {
            val hadPrevious = bridge != null || tunInterface != null
            runCatching { bridge?.stop() }
            runCatching { tunInterface?.close() }
            tunInterface = null
            if (hadPrevious) {
                delay(300L)
            }

            val libbox = LibboxBridge(
                context = applicationContext,
                onProtectFd = { fd -> protect(fd) },
                onOpenTun = { mtu, ipv4, ipv6, dns -> establishTun(mtu, ipv4, ipv6, dns) },
                onLog = { line -> appendLog(line) },
                onUnderlyingNetworkChanged = { net ->
                    lastUnderlyingNetwork = net
                    if (tunInterface != null) {
                        runCatching { setUnderlyingNetworks(if (net != null) arrayOf(net) else null) }
                    }
                }
            )
            bridge = libbox

            val (available, ver) = libbox.availability()
            if (!available) {
                val msg = if (settings.language == "fa") {
                    "هسته libbox.aar در این بیلد وجود ندارد. برای اتصال واقعی VPN، APK را از GitHub Actions دانلود کنید."
                } else {
                    "libbox.aar is missing from this build. Use the APK built by GitHub Actions."
                }
                appendLog("ERROR: $msg")
                emitState(
                    phase = TunnelPhase.ERROR,
                    nodeId = node.id,
                    nodeName = node.name,
                    engineAvailable = false,
                    message = msg
                )
                runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
                stopSelf()
                return@launch
            }

            val allNodes = (application as SayebanApp).store.nodes.value
            val cachedSrs = ir.sayeban.vpn.tools.SrsRuleSetManager.cachedRuleSetPaths(applicationContext)
            if (settings.geoRulesEnabled && cachedSrs.size < ir.sayeban.vpn.tools.SrsRuleSetManager.SPECS.size) {
                val missing = ir.sayeban.vpn.tools.SrsRuleSetManager.missingTags(applicationContext).joinToString(", ")
                appendLog("INFO: .srs cache incomplete (missing: $missing) — connecting safely with built-in rules and downloading via mirrors in background")
            }
            val configJson = SingBoxConfigBuilder.build(node, settings, allNodes, cachedSrs)
            var result = libbox.start(configJson)
            if (result.isFailure) {
                val firstErr = result.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName }.orEmpty()
                if (isTransientTunStartError(firstErr)) {
                    appendLog("WARN: First TUN start attempt failed ($firstErr); settling 550ms and retrying once...")
                    emitState(
                        phase = TunnelPhase.CONNECTING,
                        nodeId = node.id,
                        nodeName = node.name,
                        engineAvailable = true,
                        engineVersion = ver,
                        message = if (settings.language == "fa") "در حال تلاش مجدد برای برقراری تونل..." else "Retrying tunnel startup..."
                    )
                    runCatching { libbox.stop() }
                    runCatching { tunInterface?.close() }
                    tunInterface = null
                    delay(550L)
                    result = libbox.start(configJson)
                }
            }
            if (result.isSuccess) {
                val now = System.currentTimeMillis()
                sessionStartMs = now
                sessionNodeName = node.name
                val uid = Process.myUid()
                sessionStartRx = TrafficStats.getUidRxBytes(uid)
                sessionStartTx = TrafficStats.getUidTxBytes(uid)
                appendLog("INFO: Tunnel started successfully (libbox $ver)")
                SyncAndStats.addNotification(
                    applicationContext,
                    if (settings.language == "fa") "اتصال برقرار شد" else "Tunnel Connected",
                    "${node.name} (${node.protocol.label})",
                    "ok"
                )
                updateNotification(
                    if (settings.language == "fa") "متصل به ${node.name}" else "Connected to ${node.name}"
                )
                emitState(
                    phase = TunnelPhase.CONNECTED,
                    nodeId = node.id,
                    nodeName = node.name,
                    connectedSinceMs = now,
                    engineAvailable = true,
                    engineVersion = ver,
                    message = if (settings.language == "fa") "تونل رمزنگاری‌شده فعال است" else "Encrypted tunnel active"
                )
                SayebanWidgetProvider.updateAll(applicationContext)
                SayebanTileService.requestUpdate(applicationContext)
                // Run background real-delay & exit IP probe so Home shows real connectivity immediately
                launch {
                    delay(1500L)
                    probeExitAndDelay(settings, node.id, node.name, now, ver)
                }
                if (settings.geoRulesEnabled && cachedSrs.size < ir.sayeban.vpn.tools.SrsRuleSetManager.SPECS.size) {
                    launch {
                        delay(2500L)
                        val proxyPort = if (settings.localProxyEnabled) settings.mixedPort else null
                        val dl = ir.sayeban.vpn.tools.SrsRuleSetManager.downloadAll(applicationContext, proxyPort = proxyPort)
                        dl.onSuccess { count ->
                            if (count > 0) appendLog("INFO: Cached $count .srs rule-set(s) for offline use on next connect")
                        }.onFailure { err ->
                            appendLog("WARN: Background .srs download skipped: ${err.message}")
                        }
                    }
                }
                startSpeedMeter(node.id)
                startWatchdog(node.id, settings)
            } else {
                val err = result.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName } ?: "Unknown error"
                appendLog("ERROR: Failed to start tunnel: $err")
                SyncAndStats.addNotification(
                    applicationContext,
                    if (settings.language == "fa") "خطای اتصال" else "Connection Error",
                    "${node.name}: ${err.take(120)}",
                    "error"
                )
                emitState(
                    phase = TunnelPhase.ERROR,
                    nodeId = node.id,
                    nodeName = node.name,
                    engineAvailable = true,
                    engineVersion = ver,
                    message = err
                )
                stopTunnel(preserveError = true)
            }
        }
    }

    private fun isTransientTunStartError(message: String): Boolean {
        val m = message.lowercase()
        if (m.isBlank()) return false
        if (m.contains("permission") || m.contains("decode config") || m.contains("unknown field") || m.contains("invalid")) {
            return false
        }
        return m.contains("bind") ||
            m.contains("address already in use") ||
            m.contains("interface") ||
            m.contains("network") ||
            m.contains("tun") ||
            m.contains("timeout") ||
            m.contains("busy") ||
            m.contains("io") ||
            m.contains("reset")
    }

    private fun probeExitAndDelay(
        settings: SayebanSettings,
        nodeId: String,
        nodeName: String,
        connectedSinceMs: Long,
        ver: String
    ) {
        if (!settings.localProxyEnabled) {
            appendLog("INFO: Real delay & Exit IP probe skipped because Local Mixed Proxy is disabled (app excludes itself from TUN).")
            return
        }
        val proxy = Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", settings.mixedPort.coerceIn(1024, 65535)))
        val start = System.nanoTime()
        val delayMs = runCatching {
            val conn = (URL("https://cp.cloudflare.com/generate_204").openConnection(proxy) as HttpURLConnection).apply {
                connectTimeout = 6_000
                readTimeout = 6_000
                instanceFollowRedirects = false
            }
            val code = conn.responseCode
            conn.disconnect()
            if (code in 200..204) ((System.nanoTime() - start) / 1_000_000L).toInt().coerceAtLeast(1) else null
        }.getOrNull()

        val exitIp = runCatching {
            val conn = (URL("https://api.ipify.org").openConnection(proxy) as HttpURLConnection).apply {
                connectTimeout = 6_000
                readTimeout = 6_000
            }
            val body = conn.inputStream.bufferedReader().use { it.readText().trim() }
            conn.disconnect()
            body.takeIf { it.length in 7..45 && !it.contains('<') }.orEmpty()
        }.getOrDefault("")

        if (_state.value.phase == TunnelPhase.CONNECTED && _state.value.activeNodeId == nodeId) {
            if (delayMs != null) appendLog("INFO: Real delay ${delayMs}ms" + if (exitIp.isNotBlank()) " · Exit IP: $exitIp" else "")
            _state.value = _state.value.copy(
                activeNodeName = nodeName,
                connectedSinceMs = connectedSinceMs,
                engineVersion = ver,
                exitIp = exitIp.ifBlank { _state.value.exitIp },
                realDelayMs = delayMs ?: _state.value.realDelayMs
            )
            SayebanWidgetProvider.updateAll(applicationContext)
            SayebanTileService.requestUpdate(applicationContext)
        }
    }

    private fun startSpeedMeter(activeNodeId: String) {
        speedMeterJob?.cancel()
        speedMeterJob = scope.launch {
            val uid = Process.myUid()
            var prevRx = TrafficStats.getUidRxBytes(uid).coerceAtLeast(0L)
            var prevTx = TrafficStats.getUidTxBytes(uid).coerceAtLeast(0L)
            val baseRx = prevRx
            val baseTx = prevTx
            var tick = 0
            while (isActive && _state.value.phase == TunnelPhase.CONNECTED && _state.value.activeNodeId == activeNodeId) {
                delay(1_000L)
                val curRx = TrafficStats.getUidRxBytes(uid).coerceAtLeast(0L)
                val curTx = TrafficStats.getUidTxBytes(uid).coerceAtLeast(0L)
                val rxRate = (curRx - prevRx).coerceAtLeast(0L)
                val txRate = (curTx - prevTx).coerceAtLeast(0L)
                prevRx = curRx
                prevTx = curTx
                if (_state.value.phase == TunnelPhase.CONNECTED && _state.value.activeNodeId == activeNodeId) {
                    _state.value = _state.value.copy(
                        rxSpeedBps = rxRate,
                        txSpeedBps = txRate,
                        totalSessionRx = (curRx - baseRx).coerceAtLeast(0L),
                        totalSessionTx = (curTx - baseTx).coerceAtLeast(0L)
                    )
                    tick++
                    if (tick % 3 == 0) {
                        SayebanWidgetProvider.updateAll(applicationContext)
                    }
                }
            }
        }
    }

    private fun startWatchdog(activeNodeId: String, settings: SayebanSettings) {
        watchdogJob?.cancel()
        quotaWarned = false
        watchdogJob = scope.launch {
            var consecutiveFailures = 0
            while (isActive && _state.value.phase == TunnelPhase.CONNECTED && _state.value.activeNodeId == activeNodeId) {
                delay(25_000L)
                if (_state.value.phase != TunnelPhase.CONNECTED) break

                // 1. Check daily / monthly data quota
                val uid = Process.myUid()
                val curRx = TrafficStats.getUidRxBytes(uid)
                val curTx = TrafficStats.getUidTxBytes(uid)
                val liveDelta = (if (sessionStartRx >= 0 && curRx >= sessionStartRx) curRx - sessionStartRx else 0L) +
                    (if (sessionStartTx >= 0 && curTx >= sessionStartTx) curTx - sessionStartTx else 0L)
                val app = application as SayebanApp
                val liveSettings = app.store.settings.value
                val dailyLimit = liveSettings.dailyQuotaMb.toLong() * 1024L * 1024L
                val monthlyLimit = liveSettings.monthlyQuotaMb.toLong() * 1024L * 1024L
                val todayBytes = SyncAndStats.todayTotalBytes(applicationContext) + liveDelta
                val monthBytes = SyncAndStats.monthTotalBytes(applicationContext) + liveDelta

                val overDaily = dailyLimit > 0L && todayBytes >= dailyLimit
                val overMonthly = monthlyLimit > 0L && monthBytes >= monthlyLimit
                if ((overDaily || overMonthly) && !quotaWarned) {
                    quotaWarned = true
                    val label = if (overDaily) {
                        if (liveSettings.language == "fa") "سقف مصرف روزانه" else "Daily data quota"
                    } else {
                        if (liveSettings.language == "fa") "سقف مصرف ماهانه" else "Monthly data quota"
                    }
                    appendLog("WARN: $label reached")
                    SyncAndStats.addNotification(
                        applicationContext,
                        label,
                        if (liveSettings.quotaAutoDisconnect) {
                            if (liveSettings.language == "fa") "اتصال به صورت خودکار قطع شد" else "Auto-disconnecting tunnel"
                        } else {
                            if (liveSettings.language == "fa") "از حد مجاز عبور کردید" else "Quota limit exceeded"
                        },
                        "warn"
                    )
                    if (liveSettings.quotaAutoDisconnect) {
                        stopTunnel(preserveError = false)
                        break
                    }
                }

                // 2. Auto-failover HTTP 204 health check
                if (!liveSettings.autoFailoverEnabled || !liveSettings.localProxyEnabled) continue
                val proxy = Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", liveSettings.mixedPort.coerceIn(1024, 65535)))
                val t0 = System.nanoTime()
                val ms = runCatching {
                    val conn = (URL("https://cp.cloudflare.com/generate_204").openConnection(proxy) as HttpURLConnection).apply {
                        connectTimeout = 5_000
                        readTimeout = 5_000
                        instanceFollowRedirects = false
                    }
                    val code = conn.responseCode
                    conn.disconnect()
                    if (code in 200..204) ((System.nanoTime() - t0) / 1_000_000L).toInt().coerceAtLeast(1) else null
                }.getOrNull()

                if (ms != null) {
                    consecutiveFailures = 0
                    if (_state.value.phase == TunnelPhase.CONNECTED && _state.value.activeNodeId == activeNodeId) {
                        _state.value = _state.value.copy(realDelayMs = ms)
                        SayebanWidgetProvider.updateAll(applicationContext)
                        SayebanTileService.requestUpdate(applicationContext)
                    }
                } else {
                    consecutiveFailures++
                    appendLog("WARN: Watchdog probe failed ($consecutiveFailures/2)")
                    if (consecutiveFailures >= 2) {
                        val candidates = app.store.nodes.value.filter { it.id != activeNodeId }
                        val fallback = candidates
                            .filter { ir.sayeban.vpn.model.computeStabilityScore(it) != Int.MAX_VALUE }
                            .minByOrNull { ir.sayeban.vpn.model.computeStabilityScore(it) }
                            ?: candidates.filter { it.pingMs != null && it.pingMs > 0 }
                                .minByOrNull { it.pingMs ?: Int.MAX_VALUE }
                            ?: candidates.firstOrNull()
                        if (fallback != null) {
                            appendLog("INFO: Auto-Failover switching to ${fallback.name}")
                            SyncAndStats.addNotification(
                                applicationContext,
                                if (liveSettings.language == "fa") "جابه‌جایی خودکار سرور" else "Auto-Failover",
                                "${sessionNodeName} -> ${fallback.name}",
                                "warn"
                            )
                            app.store.updateSettings { it.copy(selectedNodeId = fallback.id) }
                            flushSessionUsage()
                            startTunnel(fallback, app.store.settings.value)
                            break
                        }
                    }
                }
            }
        }
    }

    private fun establishTun(mtu: Int, ipv4: String?, ipv6: String?, dnsServer: String?): Int {
        val builder = Builder()
            .setSession("Sayeban")
            .setMtu(mtu.coerceIn(1200, 1500))

        // IPv4 TUN address
        val (v4Addr, v4Prefix) = splitCidr(ipv4 ?: "172.19.0.1/30", "172.19.0.1", 30)
        builder.addAddress(v4Addr, v4Prefix)
        builder.addRoute("0.0.0.0", 0)

        // Optional IPv6
        if (currentSettings.ipv6Enabled) {
            val (v6Addr, v6Prefix) = splitCidr(ipv6 ?: "fdfe:dcba:9876::1/126", "fdfe:dcba:9876::1", 126)
            runCatching {
                builder.addAddress(v6Addr, v6Prefix)
                builder.addRoute("::", 0)
            }
        }

        // DNS (avoid invalid StringBox object text or HTTP URLs)
        val cleanDns = dnsServer
            ?.trim()
            ?.takeIf { it.isNotBlank() && !it.startsWith("http") && !it.contains('@') }
            ?: "1.1.1.1"
        runCatching { builder.addDnsServer(cleanDns) }

        // Per-app split tunneling
        when (currentSettings.splitTunnelMode) {
            SplitTunnelMode.BYPASS_SELECTED -> {
                runCatching { builder.addDisallowedApplication(packageName) }
                currentSettings.splitTunnelApps.forEach { pkg ->
                    if (pkg != packageName) runCatching { builder.addDisallowedApplication(pkg) }
                }
            }
            SplitTunnelMode.ONLY_SELECTED -> {
                val allowed = currentSettings.splitTunnelApps.filter { it != packageName }
                if (allowed.isNotEmpty()) {
                    allowed.forEach { pkg -> runCatching { builder.addAllowedApplication(pkg) } }
                } else {
                    runCatching { builder.addDisallowedApplication(packageName) }
                }
            }
            SplitTunnelMode.DISABLED -> {
                runCatching { builder.addDisallowedApplication(packageName) }
            }
        }

        val pfd = builder.establish() ?: error("Failed to establish Android VPN TUN interface (permission denied or blocked by another VPN)")
        tunInterface = pfd
        lastUnderlyingNetwork?.let { net ->
            runCatching { setUnderlyingNetworks(arrayOf(net)) }
        }
        return pfd.fd
    }

    private fun splitCidr(cidr: String, defaultIp: String, defaultPrefix: Int): Pair<String, Int> {
        val parts = cidr.trim().split("/")
        val ip = parts.getOrNull(0)?.takeIf { it.isNotBlank() } ?: defaultIp
        val prefix = parts.getOrNull(1)?.toIntOrNull() ?: defaultPrefix
        return ip to prefix
    }

    private fun flushSessionUsage() {
        val start = sessionStartMs
        if (start <= 0L) return
        val durSec = ((System.currentTimeMillis() - start) / 1000L).coerceAtLeast(0L)
        val uid = Process.myUid()
        val endRx = TrafficStats.getUidRxBytes(uid)
        val endTx = TrafficStats.getUidTxBytes(uid)
        val rxDelta = if (sessionStartRx >= 0L && endRx >= sessionStartRx) endRx - sessionStartRx else 0L
        val txDelta = if (sessionStartTx >= 0L && endTx >= sessionStartTx) endTx - sessionStartTx else 0L
        SyncAndStats.recordUsage(applicationContext, rxDelta, txDelta, durSec, sessionNodeName)
        sessionStartMs = 0L
        sessionStartRx = -1L
        sessionStartTx = -1L
    }

    private fun stopTunnel(preserveError: Boolean = false) {
        watchdogJob?.cancel()
        watchdogJob = null
        speedMeterJob?.cancel()
        speedMeterJob = null
        flushSessionUsage()
        runCatching { bridge?.stop() }
        bridge = null
        runCatching { tunInterface?.close() }
        tunInterface = null
        lastUnderlyingNetwork = null
        if (!preserveError) {
            appendLog("INFO: Disconnected")
            SyncAndStats.addNotification(
                applicationContext,
                if (currentSettings.language == "fa") "اتصال قطع شد" else "Disconnected",
                sessionNodeName.ifBlank { "Sayeban VPN" },
                "info"
            )
            emitState(TunnelPhase.DISCONNECTED)
        }
        SayebanWidgetProvider.updateAll(applicationContext)
        SayebanTileService.requestUpdate(applicationContext)
        runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
        stopSelf()
    }

    private fun startForegroundSafe(notification: Notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                ServiceCompat.startForeground(
                    this,
                    NOTIF_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED
                )
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (t: Throwable) {
            appendLog("WARN: Foreground type fallback: ${t.message}")
            runCatching { startForeground(NOTIF_ID, notification) }
        }
    }

    private fun updateNotification(text: String) {
        val nm = getSystemService(android.app.NotificationManager::class.java) ?: return
        runCatching { nm.notify(NOTIF_ID, buildNotification(text)) }
    }

    private fun buildNotification(text: String): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, SayebanVpnService::class.java).apply { action = ACTION_DISCONNECT },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val nextIntent = PendingIntent.getService(
            this,
            2,
            Intent(this, SayebanVpnService::class.java).apply { action = ACTION_NEXT_SERVER },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val presetIntent = PendingIntent.getService(
            this,
            3,
            Intent(this, SayebanVpnService::class.java).apply { action = ACTION_CYCLE_PRESET },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val isFa = currentSettings.language == "fa"
        return NotificationCompat.Builder(this, SayebanApp.CHANNEL_VPN)
            .setSmallIcon(R.drawable.ic_tile_vpn)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, getString(R.string.action_disconnect), stopIntent)
            .addAction(0, if (isFa) "سرور بعدی" else "Next", nextIntent)
            .addAction(0, if (isFa) "پروفایل" else "Preset", presetIntent)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    override fun onRevoke() {
        appendLog("WARN: VPN permission revoked by Android")
        stopTunnel(preserveError = false)
        super.onRevoke()
    }

    override fun onDestroy() {
        flushSessionUsage()
        runCatching { bridge?.stop() }
        runCatching { tunInterface?.close() }
        scope.cancel()
        if (_state.value.phase == TunnelPhase.CONNECTED || _state.value.phase == TunnelPhase.CONNECTING) {
            emitState(TunnelPhase.DISCONNECTED)
        }
        super.onDestroy()
    }

    companion object {
        const val ACTION_CONNECT = "ir.sayeban.vpn.ACTION_CONNECT"
        const val ACTION_DISCONNECT = "ir.sayeban.vpn.ACTION_DISCONNECT"
        const val ACTION_NEXT_SERVER = "ir.sayeban.vpn.ACTION_NEXT_SERVER"
        const val ACTION_CYCLE_PRESET = "ir.sayeban.vpn.ACTION_CYCLE_PRESET"
        const val EXTRA_NODE_ID = "node_id"
        private const val NOTIF_ID = 3701
        private const val MAX_LOGS = 250

        private val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.US)

        private val _logs = MutableStateFlow<List<String>>(emptyList())
        val logs: StateFlow<List<String>> = _logs.asStateFlow()

        private val _state = MutableStateFlow(
            TunnelState(
                engineAvailable = LibboxBridge.isAvailable(),
                engineVersion = LibboxBridge.versionOrEmpty()
            )
        )
        val state: StateFlow<TunnelState> = _state.asStateFlow()

        fun appendLog(message: String) {
            val clean = message.trim()
            if (clean.isEmpty()) return
            val line = "[${timeFmt.format(Date())}] $clean"
            val cur = _logs.value
            val next = if (cur.size >= MAX_LOGS) cur.drop(cur.size - MAX_LOGS + 1) + line else cur + line
            _logs.value = next
        }

        fun clearLogs() {
            _logs.value = emptyList()
        }

        private fun emitState(
            phase: TunnelPhase,
            nodeId: String? = null,
            nodeName: String = "",
            connectedSinceMs: Long = 0L,
            message: String = "",
            engineAvailable: Boolean = LibboxBridge.isAvailable(),
            engineVersion: String = LibboxBridge.versionOrEmpty(),
            exitIp: String = "",
            realDelayMs: Int? = null
        ) {
            _state.value = TunnelState(
                phase = phase,
                activeNodeId = nodeId,
                activeNodeName = nodeName,
                connectedSinceMs = connectedSinceMs,
                message = message,
                engineAvailable = engineAvailable,
                engineVersion = engineVersion,
                exitIp = exitIp,
                realDelayMs = realDelayMs
            )
        }

        fun start(context: Context, nodeId: String?) {
            val intent = Intent(context, SayebanVpnService::class.java).apply {
                action = ACTION_CONNECT
                if (nodeId != null) putExtra(EXTRA_NODE_ID, nodeId)
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (t: Throwable) {
                val msg = t.message ?: t.javaClass.simpleName
                appendLog("ERROR: Failed to launch VPN service: $msg")
                emitState(TunnelPhase.ERROR, nodeId = nodeId, message = msg)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, SayebanVpnService::class.java).apply {
                action = ACTION_DISCONNECT
            }
            runCatching { context.startService(intent) }
                .onFailure { emitState(TunnelPhase.DISCONNECTED) }
        }
    }
}
