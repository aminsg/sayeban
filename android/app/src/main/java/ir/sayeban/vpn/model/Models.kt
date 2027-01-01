package ir.sayeban.vpn.model

import java.util.UUID

enum class ProtocolType(val label: String) {
    VLESS("VLESS"),
    VMESS("VMess"),
    TROJAN("Trojan"),
    SHADOWSOCKS("SS"),
    HYSTERIA("Hysteria"),
    HYSTERIA2("Hysteria2"),
    TUIC("TUIC"),
    ANYTLS("AnyTLS"),
    SHADOWTLS("ShadowTLS"),
    SOCKS("SOCKS5"),
    HTTP("HTTP"),
    WIREGUARD("WireGuard"),
    OPENVPN("OpenVPN");

    companion object {
        fun fromScheme(raw: String): ProtocolType? = when (raw.lowercase()) {
            "vless" -> VLESS
            "vmess" -> VMESS
            "trojan" -> TROJAN
            "ss", "shadowsocks" -> SHADOWSOCKS
            "hy", "hysteria" -> HYSTERIA
            "hy2", "hysteria2" -> HYSTERIA2
            "tuic" -> TUIC
            "anytls" -> ANYTLS
            "shadowtls" -> SHADOWTLS
            "socks", "socks5", "socks5h" -> SOCKS
            "http", "https" -> HTTP
            "wg", "wireguard" -> WIREGUARD
            "ovpn", "openvpn" -> OPENVPN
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
    val pingHistory: List<Int> = emptyList(),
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
    // Hysteria / Hysteria2 / TUIC / AnyTLS / ShadowTLS
    val obfsType: String = "",
    val obfsPassword: String = "",
    val congestionControl: String = "",
    val paddingScheme: String = "",
    val shadowTlsVersion: Int = 3,
    val upMbps: Int = 0,
    val downMbps: Int = 0,
    val hopPorts: String = "",
    val hopInterval: String = "",
    // WireGuard
    val privateKey: String = "",
    val peerPublicKey: String = "",
    val preSharedKey: String = "",
    val localAddresses: List<String> = emptyList(),
    val reserved: List<Int> = emptyList(),
    val mtu: Int = 1280,
    // N-Hop Chain detour (optional next-hop node id)
    val chainViaNodeId: String = "",
    // OpenVPN profile (VPNGate / RiseupVPN)
    val ovpnConfig: String = ""
)

/**
 * Stability-aware node score (lower is better).
 * Combines average latency with jitter and timeout penalty from [NodeItem.pingHistory].
 */
fun computeStabilityScore(node: NodeItem): Int {
    val hist = node.pingHistory
    val okSamples = hist.filter { it > 0 }.toMutableList()
    if (okSamples.isEmpty() && node.pingMs != null && node.pingMs > 0) {
        okSamples.add(node.pingMs)
    }
    if (okSamples.isEmpty()) return Int.MAX_VALUE
    val avg = okSamples.average()
    val variance = if (okSamples.size > 1) {
        okSamples.sumOf { (it - avg) * (it - avg) } / okSamples.size
    } else 0.0
    val jitter = kotlin.math.sqrt(variance)
    val failCount = hist.count { it <= 0 }
    val failRate = if (hist.isNotEmpty()) failCount.toDouble() / hist.size else 0.0
    return (avg + jitter * 0.65 + failRate * 450.0).toInt()
}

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
    val darkTheme: Boolean = false,
    // Sayeban Air signature mobile theme + 28 classic presets
    val themeId: String = "sayeban-air",
    val customAccentHex: String = "",
    val cardStyle: String = "solid",       // glass, solid, bordered, flat
    val cornerStyle: String = "soft",      // sharp, balanced, soft
    val density: String = "normal",        // compact, normal, spacious
    // Core & routing
    val activeCore: EngineCore = EngineCore.SING_BOX,
    val routingMode: RoutingMode = RoutingMode.BYPASS_LAN_AND_IR,
    val dnsServer: String = "https://1.1.1.1/dns-query",
    val domesticDns: String = "1.1.1.1",
    val bootstrapDns: String = "1.1.1.1",
    val splitDns: SplitDnsConfig = SplitDnsConfig(),
    val geoRulesEnabled: Boolean = false,
    val fakeIpEnabled: Boolean = false,
    val ipv6Enabled: Boolean = false,
    val mtu: Int = 1400,
    val mixedPort: Int = 10808,
    val localProxyEnabled: Boolean = true,
    val fragmentEnabled: Boolean = false,
    val blockQuic: Boolean = false,
    val utlsRotation: Boolean = false,
    val dnsPoolEnabled: Boolean = false,
    val blockDnsLeakUdp53: Boolean = false,
    val paddingProfile: String = "balanced",
    val autoConnectOnBoot: Boolean = false,
    // Reliability, automation & quotas (v4.3.0)
    val autoFailoverEnabled: Boolean = true,
    val autoSwitchOperatorProfile: Boolean = true,
    val subAutoRefreshHours: Int = 0, // 0=Off, 6, 12, 24
    val dailyQuotaMb: Int = 0,        // 0=Unlimited
    val monthlyQuotaMb: Int = 0,      // 0=Unlimited
    val quotaAutoDisconnect: Boolean = false,
    val githubRepo: String = "aminsg/sayeban",
    val operatorProfiles: List<OperatorProfile> = emptyList(),
    val favoriteNodeIds: Set<String> = emptySet(),
    // ACE v2 Usage Profile & Battery-Aware AutoPilot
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
    val realDelayMs: Int? = null,
    val rxSpeedBps: Long = 0L,
    val txSpeedBps: Long = 0L,
    val totalSessionRx: Long = 0L,
    val totalSessionTx: Long = 0L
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

data class NetworkScenarioPreset(
    val id: String,
    val labelFa: String,
    val labelEn: String,
    val descFa: String,
    val descEn: String,
    val dnsServer: String,
    val domesticDns: String,
    val bootstrapDns: String,
    val routingMode: RoutingMode,
    val geoRulesEnabled: Boolean,
    val fragmentEnabled: Boolean,
    val usageProfile: String,
    val applyIranBanksBypass: Boolean = false
)

val SAYEBAN_SCENARIO_PRESETS: List<NetworkScenarioPreset> = listOf(
    NetworkScenarioPreset(
        id = "balanced",
        labelFa = "متعادل",
        labelEn = "Balanced",
        descFa = "DNS کلودفلر، عبور مستقیم .ir و قوانین Geo فعال",
        descEn = "Cloudflare DoH, bypass LAN/.ir, Geo rules on",
        dnsServer = "https://1.1.1.1/dns-query",
        domesticDns = "1.1.1.1",
        bootstrapDns = "1.1.1.1",
        routingMode = RoutingMode.BYPASS_LAN_AND_IR,
        geoRulesEnabled = true,
        fragmentEnabled = false,
        usageProfile = "balanced"
    ),
    NetworkScenarioPreset(
        id = "gaming",
        labelFa = "گیمینگ",
        labelEn = "Gaming",
        descFa = "تأخیر کم، Fragment خاموش و مسیر مستقیم داخلی",
        descEn = "Low latency, Fragment off, bypass LAN/.ir",
        dnsServer = "https://1.1.1.1/dns-query",
        domesticDns = "1.1.1.1",
        bootstrapDns = "1.1.1.1",
        routingMode = RoutingMode.BYPASS_LAN_AND_IR,
        geoRulesEnabled = false,
        fragmentEnabled = false,
        usageProfile = "gaming"
    ),
    NetworkScenarioPreset(
        id = "streaming",
        labelFa = "استریم",
        labelEn = "Streaming",
        descFa = "DNS گوگل (8.8.8.8) مناسب ویدیو و دانلود",
        descEn = "Google DoH (8.8.8.8) tuned for media & downloads",
        dnsServer = "https://8.8.8.8/dns-query",
        domesticDns = "1.1.1.1",
        bootstrapDns = "8.8.8.8",
        routingMode = RoutingMode.BYPASS_LAN_AND_IR,
        geoRulesEnabled = true,
        fragmentEnabled = false,
        usageProfile = "streaming"
    ),
    NetworkScenarioPreset(
        id = "iran_banks",
        labelFa = "بانک و داخلی",
        labelEn = "Iran Banks",
        descFa = "عبور مستقیم اپ‌های بانکی و داخلی + DNS شکن",
        descEn = "Bypass local/bank apps + Shecan domestic DNS",
        dnsServer = "https://1.1.1.1/dns-query",
        domesticDns = "178.22.122.100",
        bootstrapDns = "178.22.122.100",
        routingMode = RoutingMode.BYPASS_LAN_AND_IR,
        geoRulesEnabled = true,
        fragmentEnabled = false,
        usageProfile = "browsing",
        applyIranBanksBypass = true
    ),
    NetworkScenarioPreset(
        id = "privacy",
        labelFa = "حریم خصوصی",
        labelEn = "Privacy",
        descFa = "Quad9 + عبور کل ترافیک + حذف تبلیغات + Fragment",
        descEn = "Quad9 DoH, full tunnel, ad-block & Fragment on",
        dnsServer = "https://9.9.9.9/dns-query",
        domesticDns = "9.9.9.9",
        bootstrapDns = "9.9.9.9",
        routingMode = RoutingMode.ALL,
        geoRulesEnabled = true,
        fragmentEnabled = true,
        usageProfile = "browsing"
    )
)
