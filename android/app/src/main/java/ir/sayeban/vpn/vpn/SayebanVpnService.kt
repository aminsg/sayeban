package ir.sayeban.vpn.vpn

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import ir.sayeban.vpn.MainActivity
import ir.sayeban.vpn.R
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.config.SingBoxConfigBuilder
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.model.TunnelState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class SayebanVpnService : VpnService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var tunInterface: ParcelFileDescriptor? = null
    private var bridge: LibboxBridge? = null
    private var currentSettings: SayebanSettings = SayebanSettings()

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_DISCONNECT -> {
                stopTunnel()
                return START_NOT_STICKY
            }
            ACTION_CONNECT, null -> {
                val app = application as SayebanApp
                val settings = app.store.settings.value
                val nodeId = intent?.getStringExtra(EXTRA_NODE_ID) ?: settings.selectedNodeId
                val node = app.store.nodes.value.firstOrNull { it.id == nodeId }
                    ?: app.store.selectedNode()
                if (node == null) {
                    emitState(
                        TunnelPhase.ERROR,
                        message = if (settings.language == "fa") "هیچ سروری انتخاب نشده است" else "No server selected"
                    )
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

        emitState(
            phase = TunnelPhase.CONNECTING,
            nodeId = node.id,
            nodeName = node.name,
            message = if (settings.language == "fa") "در حال آماده‌سازی تونل..." else "Preparing tunnel..."
        )

        scope.launch {
            runCatching { bridge?.stop() }
            runCatching { tunInterface?.close() }
            tunInterface = null

            val libbox = LibboxBridge(
                context = applicationContext,
                onProtectFd = { fd -> protect(fd) },
                onOpenTun = { mtu, ipv4, ipv6, dns -> establishTun(mtu, ipv4, ipv6, dns) },
                onLog = { /* kept concise; attach log ring buffer when needed */ }
            )
            bridge = libbox

            val (available, ver) = libbox.availability()
            if (!available) {
                emitState(
                    phase = TunnelPhase.ERROR,
                    nodeId = node.id,
                    nodeName = node.name,
                    engineAvailable = false,
                    message = if (settings.language == "fa") {
                        "هسته libbox.aar در این بیلد وجود ندارد. برای اتصال واقعی VPN، APK را با GitHub Actions یا پس از افزودن libbox.aar بسازید."
                    } else {
                        "libbox.aar is not embedded in this build. Build the APK via GitHub Actions or add libbox.aar to app/libs/."
                    }
                )
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return@launch
            }

            val configJson = SingBoxConfigBuilder.build(node, settings)
            val result = libbox.start(configJson)
            if (result.isSuccess) {
                val now = System.currentTimeMillis()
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
            } else {
                val err = result.exceptionOrNull()?.message ?: "Unknown error"
                emitState(
                    phase = TunnelPhase.ERROR,
                    nodeId = node.id,
                    nodeName = node.name,
                    engineAvailable = true,
                    engineVersion = ver,
                    message = err
                )
                stopTunnel()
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

        // DNS
        val cleanDns = dnsServer?.takeIf { !it.startsWith("http") && it.isNotBlank() } ?: "1.1.1.1"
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

        val pfd = builder.establish() ?: error("Failed to establish Android VPN TUN interface")
        tunInterface = pfd
        return pfd.fd
    }

    private fun splitCidr(cidr: String, defaultIp: String, defaultPrefix: Int): Pair<String, Int> {
        val parts = cidr.trim().split("/")
        val ip = parts.getOrNull(0)?.takeIf { it.isNotBlank() } ?: defaultIp
        val prefix = parts.getOrNull(1)?.toIntOrNull() ?: defaultPrefix
        return ip to prefix
    }

    private fun stopTunnel() {
        runCatching { bridge?.stop() }
        bridge = null
        runCatching { tunInterface?.close() }
        tunInterface = null
        emitState(TunnelPhase.DISCONNECTED)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun startForegroundSafe(notification: Notification) {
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
    }

    private fun updateNotification(text: String) {
        val nm = getSystemService(android.app.NotificationManager::class.java) ?: return
        nm.notify(NOTIF_ID, buildNotification(text))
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
        return NotificationCompat.Builder(this, SayebanApp.CHANNEL_VPN)
            .setSmallIcon(R.drawable.ic_tile_vpn)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(0, getString(R.string.action_disconnect), stopIntent)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    override fun onRevoke() {
        stopTunnel()
        super.onRevoke()
    }

    override fun onDestroy() {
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
        const val EXTRA_NODE_ID = "node_id"
        private const val NOTIF_ID = 3701

        private val _state = MutableStateFlow(
            TunnelState(
                engineAvailable = LibboxBridge.isAvailable(),
                engineVersion = LibboxBridge.versionOrEmpty()
            )
        )
        val state: StateFlow<TunnelState> = _state.asStateFlow()

        private fun emitState(
            phase: TunnelPhase,
            nodeId: String? = null,
            nodeName: String = "",
            connectedSinceMs: Long = 0L,
            message: String = "",
            engineAvailable: Boolean = LibboxBridge.isAvailable(),
            engineVersion: String = LibboxBridge.versionOrEmpty()
        ) {
            _state.value = TunnelState(
                phase = phase,
                activeNodeId = nodeId,
                activeNodeName = nodeName,
                connectedSinceMs = connectedSinceMs,
                message = message,
                engineAvailable = engineAvailable,
                engineVersion = engineVersion
            )
        }

        fun start(context: Context, nodeId: String?) {
            val intent = Intent(context, SayebanVpnService::class.java).apply {
                action = ACTION_CONNECT
                if (nodeId != null) putExtra(EXTRA_NODE_ID, nodeId)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, SayebanVpnService::class.java).apply {
                action = ACTION_DISCONNECT
            }
            context.startService(intent)
        }
    }
}
