package ir.sayeban.vpn.model

import java.util.UUID

enum class ProtocolType(val label: String) {
    VLESS("VLESS"),
    VMESS("VMess"),
    TROJAN("Trojan"),
    SHADOWSOCKS("SS"),
    HYSTERIA2("Hysteria2"),
    TUIC("TUIC"),
    SOCKS("SOCKS5"),
    HTTP("HTTP"),
    WIREGUARD("WireGuard");

    companion object {
        fun fromScheme(raw: String): ProtocolType? = when (raw.lowercase()) {
            "vless" -> VLESS
            "vmess" -> VMESS
            "trojan" -> TROJAN
            "ss", "shadowsocks" -> SHADOWSOCKS
            "hy2", "hysteria2" -> HYSTERIA2
            "tuic" -> TUIC
            "socks", "socks5", "socks5h" -> SOCKS
            "http", "https" -> HTTP
            "wg", "wireguard" -> WIREGUARD
            else -> null
        }
    }
}

enum class RoutingMode {
    ALL,
    BYPASS_LAN,
    BYPASS_LAN_AND_IR
}

enum class SplitTunnelMode {
    DISABLED,
    BYPASS_SELECTED,
    ONLY_SELECTED
}

enum class TunnelPhase {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    ERROR
}

enum class EngineCore(val id: String, val label: String) {
    SING_BOX("sing-box", "sing-box (libbox)"),
    XRAY("xray", "Xray-core"),
    MIHOMO("mihomo", "Mihomo"),
    HYSTERIA2("hysteria", "Hysteria2"),
    GOST("gost", "GoST v3");

    companion object {
        fun fromId(raw: String): EngineCore = entries.firstOrNull { it.id.equals(raw, true) } ?: SING_BOX
    }
}

data class SplitDnsConfig(
    val enabled: Boolean = false,
    val aiDns: String = "https://1.0.0.1/dns-query",
    val streamingDns: String = "https://8.8.8.8/dns-query",
    val workDns: String = "https://9.9.9.9/dns-query",
    val workDomains: String = ""
)

data class NodeItem(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val protocol: ProtocolType,
    val server: String,
    val port: Int,
    val rawUri: String = "",
    val subscriptionId: String? = null,
    val pingMs: Int? = null,
    // Auth & crypto
    val uuid: String = "",
    val password: String = "",
    val username: String = "",
    val method: String = "",
    val flow: String = "",
    val alterId: Int = 0,
    // Transport
    val network: String = "tcp",
    val path: String = "",
    val host: String = "",
    val serviceName: String = "",
    val alpn: List<String> = emptyList(),
    // TLS / Reality / PattNG
    val tls: Boolean = false,
    val sni: String = "",
    val fingerprint: String = "",
    val insecure: Boolean = false,
    val realityPublicKey: String = "",
    val realityShortId: String = "",
    val echConfig: String = "",
    val cipherSuites: String = "",
    val fragmentMode: String = "",
    // Hysteria2 / TUIC
    val obfsType: String = "",
    val obfsPassword: String = "",
    val congestionControl: String = "",
    // WireGuard
    val privateKey: String = "",
    val peerPublicKey: String = "",
    val preSharedKey: String = "",
    val localAddresses: List<String> = emptyList(),
    val reserved: List<Int> = emptyList(),
    val mtu: Int = 1280,
    // N-Hop Chain detour (optional next-hop node id)
    val chainViaNodeId: String = ""
)

data class SubscriptionItem(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val url: String,
    val updatedAt: Long = 0L,
    val nodeCount: Int = 0,
    val uploadBytes: Long = 0L,
    val downloadBytes: Long = 0L,
    val totalBytes: Long = 0L,
    val expireUnixSec: Long = 0L,
    val lastError: String = ""
)

data class OperatorProfile(
    val key: String, // wifi, irancell, mci, rightel, shatel, mokhaberat
    val label: String,
    val nodeId: String = "",
    val fragmentEnabled: Boolean = false,
    val dnsServer: String = "",
    val routingMode: RoutingMode = RoutingMode.BYPASS_LAN_AND_IR
)

data class SayebanSettings(
    val language: String = "fa",
    val darkTheme: Boolean = true,
    // Full 20-theme studio
    val themeId: String = "midnight-teal",
    val customAccentHex: String = "",
    val cardStyle: String = "glass",       // glass, solid, bordered, flat
    val cornerStyle: String = "balanced",  // sharp, balanced, soft
    val density: String = "normal",        // compact, normal, spacious
    // Core & routing
    val activeCore: EngineCore = EngineCore.SING_BOX,
    val routingMode: RoutingMode = RoutingMode.BYPASS_LAN_AND_IR,
    val dnsServer: String = "https://1.1.1.1/dns-query",
    val domesticDns: String = "223.5.5.5",
    val bootstrapDns: String = "223.5.5.5",
    val splitDns: SplitDnsConfig = SplitDnsConfig(),
    val ipv6Enabled: Boolean = false,
    val mtu: Int = 1400,
    val mixedPort: Int = 10808,
    val localProxyEnabled: Boolean = true,
    val fragmentEnabled: Boolean = false,
    val autoConnectOnBoot: Boolean = false,
    // Reliability, automation & quotas (v3.9.0)
    val autoFailoverEnabled: Boolean = true,
    val subAutoRefreshHours: Int = 0, // 0=Off, 6, 12, 24
    val dailyQuotaMb: Int = 0,        // 0=Unlimited
    val monthlyQuotaMb: Int = 0,      // 0=Unlimited
    val quotaAutoDisconnect: Boolean = false,
    val githubRepo: String = "aminsg/sayeban",
    val operatorProfiles: List<OperatorProfile> = emptyList(),
    // ACE v2 Usage Profile & Battery-Aware AutoPilot (v3.10.0)
    val usageProfile: String = "balanced",
    val batteryAwareAutoPilot: Boolean = true,
    // Custom rules & split tunneling
    val customDirectDomains: String = "",
    val customProxyDomains: String = "",
    val customBlockDomains: String = "",
    val splitTunnelMode: SplitTunnelMode = SplitTunnelMode.BYPASS_SELECTED,
    val splitTunnelApps: Set<String> = emptySet(),
    val selectedNodeId: String? = null
)

data class TunnelState(
    val phase: TunnelPhase = TunnelPhase.DISCONNECTED,
    val activeNodeId: String? = null,
    val activeNodeName: String = "",
    val connectedSinceMs: Long = 0L,
    val message: String = "",
    val engineAvailable: Boolean = false,
    val engineVersion: String = "",
    val exitIp: String = "",
    val realDelayMs: Int? = null
)

data class InstalledAppInfo(
    val packageName: String,
    val label: String,
    val isSystem: Boolean
)

data class NotificationEntry(
    val id: String = UUID.randomUUID().toString(),
    val timestampMs: Long = System.currentTimeMillis(),
    val title: String,
    val body: String,
    val level: String = "info" // info, ok, warn, error
)

data class DailyUsageStat(
    val dayKey: String,
    val rxBytes: Long = 0L,
    val txBytes: Long = 0L,
    val durationSec: Long = 0L,
    val lastNodeName: String = ""
)
