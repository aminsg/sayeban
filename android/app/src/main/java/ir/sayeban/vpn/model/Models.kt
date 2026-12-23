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
    // TLS / Reality
    val tls: Boolean = false,
    val sni: String = "",
    val fingerprint: String = "",
    val insecure: Boolean = false,
    val realityPublicKey: String = "",
    val realityShortId: String = "",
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
    val mtu: Int = 1280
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

data class SayebanSettings(
    val language: String = "fa",
    val darkTheme: Boolean = true,
    val routingMode: RoutingMode = RoutingMode.BYPASS_LAN_AND_IR,
    val dnsServer: String = "https://1.1.1.1/dns-query",
    val domesticDns: String = "https://dns.shecan.ir/dns-query",
    val ipv6Enabled: Boolean = false,
    val mtu: Int = 1400,
    val autoConnectOnBoot: Boolean = false,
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
    val engineVersion: String = ""
)

data class InstalledAppInfo(
    val packageName: String,
    val label: String,
    val isSystem: Boolean
)
