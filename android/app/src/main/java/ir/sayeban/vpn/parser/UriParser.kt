package ir.sayeban.vpn.parser

import android.util.Base64
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import org.json.JSONObject
import java.net.URI
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

object UriParser {

    fun parseBatch(rawInput: String, subscriptionId: String? = null): List<NodeItem> {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return emptyList()

        // If the entire payload looks like WireGuard INI config
        if (trimmed.contains("[Interface]", ignoreCase = true) && trimmed.contains("[Peer]", ignoreCase = true)) {
            return listOfNotNull(parseWireGuardIni(trimmed, subscriptionId))
        }

        // Expand if the payload is base64-encoded subscription content
        val expanded = if (!trimmed.contains("://")) {
            decodeBase64Safe(trimmed)?.takeIf { it.contains("://") } ?: trimmed
        } else {
            trimmed
        }

        return expanded
            .lineSequence()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains("://") }
            .mapNotNull { line -> runCatching { parseSingle(line, subscriptionId) }.getOrNull() }
            .toList()
    }

    fun parseSingle(rawLine: String, subscriptionId: String? = null): NodeItem? {
        val line = rawLine.trim()
        val scheme = line.substringBefore("://", "").lowercase()
        val protocol = ProtocolType.fromScheme(scheme) ?: return null
        return when (protocol) {
            ProtocolType.VLESS -> parseVless(line, subscriptionId)
            ProtocolType.VMESS -> parseVmess(line, subscriptionId)
            ProtocolType.TROJAN -> parseTrojan(line, subscriptionId)
            ProtocolType.SHADOWSOCKS -> parseShadowsocks(line, subscriptionId)
            ProtocolType.HYSTERIA -> parseHysteriaV1(line, subscriptionId)
            ProtocolType.HYSTERIA2 -> parseHysteria2(line, subscriptionId)
            ProtocolType.TUIC -> parseTuic(line, subscriptionId)
            ProtocolType.ANYTLS -> parseAnyTls(line, subscriptionId)
            ProtocolType.SHADOWTLS -> parseShadowTls(line, subscriptionId)
            ProtocolType.SOCKS -> parseProxyUri(line, ProtocolType.SOCKS, 1080, subscriptionId)
            ProtocolType.HTTP -> parseProxyUri(line, ProtocolType.HTTP, 8080, subscriptionId)
            ProtocolType.WIREGUARD -> parseWireGuardUri(line, subscriptionId)
            ProtocolType.OPENVPN -> null
        }
    }

    private fun parseHysteriaV1(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val q = parseQuery(uri.rawQuery)
        val name = decodeComponent(uri.rawFragment).ifBlank { "Hysteria $host:$port" }
        val auth = q["auth"].orEmpty().ifBlank { q["auth_str"].orEmpty() }.ifBlank { decodeComponent(uri.userInfo.orEmpty()) }
        return NodeItem(
            name = name,
            protocol = ProtocolType.HYSTERIA,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            password = auth,
            tls = true,
            sni = q["peer"].orEmpty().ifBlank { q["sni"].orEmpty() }.ifBlank { host },
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            insecure = q["insecure"] == "1" || q["insecure"] == "true" || q["allowInsecure"] == "1",
            obfsType = if (q["obfs"].orEmpty().isNotBlank() || q["obfsParam"].orEmpty().isNotBlank()) "salamander" else "",
            obfsPassword = q["obfsParam"].orEmpty().ifBlank { q["obfs"].orEmpty() },
            upMbps = q["upmbps"]?.toIntOrNull()?.coerceIn(1, 2000) ?: 20,
            downMbps = q["downmbps"]?.toIntOrNull()?.coerceIn(1, 2000) ?: 100
        )
    }

    private fun parseShadowTls(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val q = parseQuery(uri.rawQuery)
        val name = decodeComponent(uri.rawFragment).ifBlank { "ShadowTLS $host:$port" }
        val ver = q["version"]?.toIntOrNull()?.coerceIn(1, 3) ?: 3
        val password = decodeComponent(uri.userInfo.orEmpty()).ifBlank { q["password"].orEmpty() }
        return NodeItem(
            name = name,
            protocol = ProtocolType.SHADOWTLS,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            password = password,
            tls = true,
            sni = q["sni"].orEmpty().ifBlank { host },
            fingerprint = q["fp"].orEmpty(),
            shadowTlsVersion = ver
        )
    }

    private fun parseAnyTls(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val userInfo = uri.userInfo ?: return null
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val q = parseQuery(uri.rawQuery)
        val name = decodeComponent(uri.rawFragment).ifBlank { "AnyTLS $host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.ANYTLS,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            password = decodeComponent(userInfo),
            tls = true,
            sni = q["sni"].orEmpty().ifBlank { q["peer"].orEmpty() },
            fingerprint = q["fp"].orEmpty(),
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            insecure = q["allowInsecure"] == "1" || q["insecure"] == "1" || q["insecure"] == "true",
            paddingScheme = q["padding_scheme"].orEmpty().ifBlank { q["padding"].orEmpty() }
        )
    }

    private fun parseVless(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val uuid = uri.userInfo ?: return null
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val q = parseQuery(uri.rawQuery)
        val security = q["security"].orEmpty().lowercase()
        val tls = security == "tls" || security == "reality"
        val name = decodeComponent(uri.rawFragment).ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.VLESS,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            uuid = decodeComponent(uuid),
            flow = q["flow"].orEmpty(),
            network = q["type"].orEmpty().ifBlank { "tcp" }.lowercase(),
            path = q["path"].orEmpty(),
            host = q["host"].orEmpty(),
            serviceName = q["serviceName"].orEmpty(),
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            tls = tls,
            sni = q["sni"].orEmpty().ifBlank { q["peer"].orEmpty() },
            fingerprint = q["fp"].orEmpty(),
            insecure = q["allowInsecure"] == "1" || q["insecure"] == "1" || q["insecure"] == "true",
            realityPublicKey = q["pbk"].orEmpty(),
            realityShortId = q["sid"].orEmpty()
        )
    }

    private fun parseVmess(raw: String, subscriptionId: String?): NodeItem? {
        val payload = raw.removePrefix("vmess://").removePrefix("VMESS://").trim()
        val jsonStr = decodeBase64Safe(payload) ?: return null
        val obj = JSONObject(jsonStr)
        val host = obj.optString("add").trim()
        val port = obj.optInt("port", 443)
        val uuid = obj.optString("id").trim()
        if (host.isEmpty() || uuid.isEmpty() || port !in 1..65535) return null
        val net = obj.optString("net", "tcp").ifBlank { "tcp" }.lowercase()
        val tlsStr = obj.optString("tls", "").lowercase()
        val name = obj.optString("ps").ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.VMESS,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            uuid = uuid,
            alterId = obj.optInt("aid", 0),
            method = obj.optString("scy", "auto").ifBlank { "auto" },
            network = net,
            host = obj.optString("host"),
            path = obj.optString("path"),
            serviceName = if (net == "grpc") obj.optString("path") else "",
            alpn = obj.optString("alpn").split(",").map { it.trim() }.filter { it.isNotEmpty() },
            tls = tlsStr == "tls",
            sni = obj.optString("sni").ifBlank { obj.optString("host") },
            fingerprint = obj.optString("fp")
        )
    }

    private fun parseTrojan(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val password = decodeComponent(uri.userInfo.orEmpty())
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        if (password.isEmpty()) return null
        val q = parseQuery(uri.rawQuery)
        val security = q["security"].orEmpty().ifBlank { "tls" }.lowercase()
        val name = decodeComponent(uri.rawFragment).ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.TROJAN,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            password = password,
            network = q["type"].orEmpty().ifBlank { "tcp" }.lowercase(),
            path = q["path"].orEmpty(),
            host = q["host"].orEmpty(),
            serviceName = q["serviceName"].orEmpty(),
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            tls = security != "none",
            sni = q["sni"].orEmpty().ifBlank { q["peer"].orEmpty() },
            fingerprint = q["fp"].orEmpty(),
            insecure = q["allowInsecure"] == "1" || q["insecure"] == "1" || q["insecure"] == "true",
            realityPublicKey = q["pbk"].orEmpty(),
            realityShortId = q["sid"].orEmpty()
        )
    }

    private fun parseShadowsocks(raw: String, subscriptionId: String?): NodeItem? {
        val withoutScheme = raw.substringAfter("://")
        val fragment = withoutScheme.substringAfter("#", "")
        val body = withoutScheme.substringBefore("#").substringBefore("?")
        val (method, password, hostPort) = if (body.contains("@")) {
            val userPart = body.substringBefore("@")
            val hp = body.substringAfter("@")
            val creds = if (userPart.contains(":")) decodeComponent(userPart) else (decodeBase64Safe(userPart) ?: return null)
            Triple(creds.substringBefore(":"), creds.substringAfter(":", ""), hp)
        } else {
            val decoded = decodeBase64Safe(body) ?: return null
            val creds = decoded.substringBeforeLast("@")
            val hp = decoded.substringAfterLast("@")
            Triple(creds.substringBefore(":"), creds.substringAfter(":", ""), hp)
        }
        val (host, port) = splitHostPort(hostPort) ?: return null
        if (method.isBlank() || host.isBlank()) return null
        val name = decodeComponent(fragment).ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.SHADOWSOCKS,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            method = method.trim(),
            password = password
        )
    }

    private fun parseHysteria2(raw: String, subscriptionId: String?): NodeItem? {
        val normalized = raw.replaceFirst(Regex("^hy2://", RegexOption.IGNORE_CASE), "hysteria2://")
        val uri = URI(sanitizeUri(normalized))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val q = parseQuery(uri.rawQuery)
        val name = decodeComponent(uri.rawFragment).ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.HYSTERIA2,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            password = decodeComponent(uri.userInfo.orEmpty()),
            tls = true,
            sni = q["sni"].orEmpty().ifBlank { host },
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            insecure = q["insecure"] == "1" || q["insecure"] == "true",
            obfsType = q["obfs"].orEmpty(),
            obfsPassword = q["obfs-password"].orEmpty(),
            hopPorts = q["mport"].orEmpty().ifBlank { q["hop-ports"].orEmpty() },
            hopInterval = q["hop-interval"].orEmpty().ifBlank { if (q["mport"].isNullOrBlank()) "" else "30s" }
        )
    }

    private fun parseTuic(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 443
        val userInfo = decodeComponent(uri.userInfo.orEmpty())
        val uuid = userInfo.substringBefore(":")
        val password = userInfo.substringAfter(":", "")
        val q = parseQuery(uri.rawQuery)
        val name = decodeComponent(uri.rawFragment).ifBlank { "$host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.TUIC,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            uuid = uuid,
            password = password,
            tls = true,
            sni = q["sni"].orEmpty().ifBlank { host },
            alpn = q["alpn"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }.orEmpty(),
            insecure = q["allow_insecure"] == "1" || q["insecure"] == "1",
            congestionControl = q["congestion_control"].orEmpty().ifBlank { "bbr" }
        )
    }

    private fun parseProxyUri(raw: String, protocol: ProtocolType, defaultPort: Int, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else defaultPort
        val userInfo = uri.userInfo?.let { decodeComponent(it) }.orEmpty()
        val username = userInfo.substringBefore(":", "")
        val password = if (userInfo.contains(":")) userInfo.substringAfter(":", "") else ""
        val name = decodeComponent(uri.rawFragment).ifBlank { "${protocol.label} $host:$port" }
        return NodeItem(
            name = name,
            protocol = protocol,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            username = username,
            password = password,
            tls = raw.startsWith("https://", ignoreCase = true)
        )
    }

    private fun parseWireGuardUri(raw: String, subscriptionId: String?): NodeItem? {
        val uri = URI(sanitizeUri(raw))
        val host = uri.host ?: return null
        val port = if (uri.port > 0) uri.port else 51820
        val q = parseQuery(uri.rawQuery)
        val priv = decodeComponent(uri.userInfo.orEmpty())
        val pub = q["publickey"].orEmpty()
        if (priv.isBlank() || pub.isBlank()) return null
        val addresses = q["address"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }
            ?: listOf("10.0.0.2/32")
        val reserved = q["reserved"]?.split(",")?.mapNotNull { it.trim().toIntOrNull() }.orEmpty()
        val name = decodeComponent(uri.rawFragment).ifBlank { "WireGuard $host:$port" }
        return NodeItem(
            name = name,
            protocol = ProtocolType.WIREGUARD,
            server = host,
            port = port,
            rawUri = raw,
            subscriptionId = subscriptionId,
            privateKey = priv,
            peerPublicKey = pub,
            preSharedKey = q["psk"].orEmpty(),
            localAddresses = addresses,
            reserved = reserved,
            mtu = q["mtu"]?.toIntOrNull() ?: 1280
        )
    }

    fun parseWireGuardIni(content: String, subscriptionId: String? = null, nameHint: String = "WireGuard"): NodeItem? {
        var section = ""
        val iface = mutableMapOf<String, String>()
        val peer = mutableMapOf<String, String>()
        content.lineSequence().forEach { rawLine ->
            val line = rawLine.substringBefore("#").trim()
            if (line.isEmpty()) return@forEach
            if (line.startsWith("[") && line.endsWith("]")) {
                section = line.substring(1, line.length - 1).trim().lowercase()
            } else if (line.contains("=")) {
                val k = line.substringBefore("=").trim().lowercase()
                val v = line.substringAfter("=").trim()
                if (section == "interface") iface[k] = v
                else if (section == "peer") peer[k] = v
            }
        }
        val priv = iface["privatekey"] ?: return null
        val pub = peer["publickey"] ?: return null
        val endpoint = peer["endpoint"] ?: return null
        val (host, port) = splitHostPort(endpoint) ?: return null
        val addresses = iface["address"]?.split(",")?.map { it.trim() }?.filter { it.isNotEmpty() }
            ?: listOf("172.16.0.2/32")
        return NodeItem(
            name = "$nameHint ($host)",
            protocol = ProtocolType.WIREGUARD,
            server = host,
            port = port,
            rawUri = content,
            subscriptionId = subscriptionId,
            privateKey = priv,
            peerPublicKey = pub,
            preSharedKey = peer["presharedkey"].orEmpty(),
            localAddresses = addresses,
            mtu = iface["mtu"]?.toIntOrNull() ?: 1280
        )
    }

    private fun sanitizeUri(raw: String): String =
        raw.replace(" ", "%20").replace("|", "%7C")

    private fun parseQuery(rawQuery: String?): Map<String, String> {
        if (rawQuery.isNullOrBlank()) return emptyMap()
        return rawQuery.split("&").mapNotNull { pair ->
            if (!pair.contains("=")) return@mapNotNull null
            val key = decodeComponent(pair.substringBefore("="))
            val value = decodeComponent(pair.substringAfter("=", ""))
            key to value
        }.toMap()
    }

    private fun decodeComponent(value: String?): String {
        if (value.isNullOrEmpty()) return ""
        return runCatching { URLDecoder.decode(value, StandardCharsets.UTF_8.name()) }.getOrDefault(value)
    }

    private fun decodeBase64Safe(input: String): String? {
        val cleaned = input.replace("\\s+".toRegex(), "").replace('-', '+').replace('_', '/')
        if (cleaned.isEmpty()) return null
        val padded = cleaned + "=".repeat((4 - cleaned.length % 4) % 4)
        return runCatching {
            String(Base64.decode(padded, Base64.DEFAULT), StandardCharsets.UTF_8)
        }.getOrNull()
    }

    private fun splitHostPort(hostPort: String): Pair<String, Int>? {
        val hp = hostPort.trim()
        return if (hp.startsWith("[")) {
            val end = hp.indexOf(']')
            if (end < 0) return null
            val host = hp.substring(1, end)
            val port = hp.substring(end + 1).removePrefix(":").toIntOrNull() ?: return null
            host to port
        } else {
            val idx = hp.lastIndexOf(':')
            if (idx < 0) return null
            val host = hp.substring(0, idx)
            val port = hp.substring(idx + 1).toIntOrNull() ?: return null
            host to port
        }
    }
}
