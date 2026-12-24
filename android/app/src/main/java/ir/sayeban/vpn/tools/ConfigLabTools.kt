package ir.sayeban.vpn.tools

import android.util.Base64
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.parser.UriParser
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.security.SecureRandom
import java.util.zip.GZIPInputStream
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object ConfigLabTools {

    private val rng = SecureRandom()

    // --- Multi-core config exporters (Xray JSON, Mihomo YAML, Hysteria2 YAML, GoST JSON) ---

    fun exportXrayJson(node: NodeItem, settings: SayebanSettings): String {
        val outbound = JSONObject().apply {
            put("tag", "proxy")
            when (node.protocol) {
                ProtocolType.VLESS -> {
                    put("protocol", "vless")
                    put("settings", JSONObject().put("vnext", JSONArray().put(
                        JSONObject()
                            .put("address", node.server)
                            .put("port", node.port)
                            .put("users", JSONArray().put(
                                JSONObject()
                                    .put("id", node.uuid)
                                    .put("encryption", "none")
                                    .apply { if (node.flow.isNotBlank()) put("flow", node.flow) }
                            ))
                    )))
                }
                ProtocolType.VMESS -> {
                    put("protocol", "vmess")
                    put("settings", JSONObject().put("vnext", JSONArray().put(
                        JSONObject()
                            .put("address", node.server)
                            .put("port", node.port)
                            .put("users", JSONArray().put(
                                JSONObject()
                                    .put("id", node.uuid)
                                    .put("alterId", node.alterId)
                                    .put("security", node.method.ifBlank { "auto" })
                            ))
                    )))
                }
                ProtocolType.TROJAN -> {
                    put("protocol", "trojan")
                    put("settings", JSONObject().put("servers", JSONArray().put(
                        JSONObject()
                            .put("address", node.server)
                            .put("port", node.port)
                            .put("password", node.password)
                    )))
                }
                ProtocolType.SHADOWSOCKS -> {
                    put("protocol", "shadowsocks")
                    put("settings", JSONObject().put("servers", JSONArray().put(
                        JSONObject()
                            .put("address", node.server)
                            .put("port", node.port)
                            .put("method", node.method.ifBlank { "aes-256-gcm" })
                            .put("password", node.password)
                    )))
                }
                else -> {
                    put("protocol", "socks")
                    put("settings", JSONObject().put("servers", JSONArray().put(
                        JSONObject()
                            .put("address", node.server)
                            .put("port", node.port)
                            .apply {
                                if (node.username.isNotBlank() || node.password.isNotBlank()) {
                                    put("users", JSONArray().put(
                                        JSONObject().put("user", node.username).put("pass", node.password)
                                    ))
                                }
                            }
                    )))
                }
            }

            if (node.protocol in setOf(ProtocolType.VLESS, ProtocolType.VMESS, ProtocolType.TROJAN)) {
                val stream = JSONObject().put("network", node.network.ifBlank { "tcp" })
                if (node.network.equals("ws", true)) {
                    stream.put("wsSettings", JSONObject().apply {
                        if (node.path.isNotBlank()) put("path", node.path)
                        if (node.host.isNotBlank()) put("headers", JSONObject().put("Host", node.host))
                    })
                } else if (node.network.equals("grpc", true)) {
                    stream.put("grpcSettings", JSONObject().put("serviceName", node.serviceName))
                } else if (node.network.equals("xhttp", true) || node.network.equals("splithttp", true)) {
                    stream.put("network", "xhttp")
                    stream.put("xhttpSettings", JSONObject().apply {
                        if (node.path.isNotBlank()) put("path", node.path)
                        if (node.host.isNotBlank()) put("host", node.host)
                    })
                }
                if (node.realityPublicKey.isNotBlank()) {
                    stream.put("security", "reality")
                    stream.put("realitySettings", JSONObject().apply {
                        put("serverName", node.sni.ifBlank { node.host.ifBlank { node.server } })
                        put("fingerprint", node.fingerprint.ifBlank { "chrome" })
                        put("publicKey", node.realityPublicKey)
                        if (node.realityShortId.isNotBlank()) put("shortId", node.realityShortId)
                    })
                } else if (node.tls) {
                    stream.put("security", "tls")
                    stream.put("tlsSettings", JSONObject().apply {
                        put("serverName", node.sni.ifBlank { node.host.ifBlank { node.server } })
                        put("allowInsecure", node.insecure)
                        if (node.fingerprint.isNotBlank()) put("fingerprint", node.fingerprint)
                        if (node.alpn.isNotEmpty()) put("alpn", JSONArray(node.alpn))
                    })
                }
                put("streamSettings", stream)
            }
        }

        val root = JSONObject().apply {
            put("log", JSONObject().put("loglevel", "warning"))
            put("inbounds", JSONArray().put(
                JSONObject()
                    .put("tag", "socks-in")
                    .put("listen", "127.0.0.1")
                    .put("port", settings.mixedPort.coerceIn(1024, 65535))
                    .put("protocol", "socks")
                    .put("settings", JSONObject().put("udp", true))
            ))
            put("outbounds", JSONArray()
                .put(outbound)
                .put(JSONObject().put("tag", "direct").put("protocol", "freedom"))
            )
        }
        return root.toString(2)
    }

    fun exportMihomoYaml(node: NodeItem, settings: SayebanSettings): String {
        val sb = StringBuilder()
        val port = settings.mixedPort.coerceIn(1024, 65535)
        sb.appendLine("mixed-port: $port")
        sb.appendLine("allow-lan: false")
        sb.appendLine("mode: rule")
        sb.appendLine("log-level: warning")
        sb.appendLine("proxies:")
        sb.appendLine("  - name: \"${node.name.replace("\"", "")}\"")
        sb.appendLine("    server: ${node.server}")
        sb.appendLine("    port: ${node.port}")
        when (node.protocol) {
            ProtocolType.VLESS -> {
                sb.appendLine("    type: vless")
                sb.appendLine("    uuid: ${node.uuid}")
                sb.appendLine("    udp: true")
                if (node.flow.isNotBlank()) sb.appendLine("    flow: ${node.flow}")
                sb.appendLine("    tls: ${node.tls || node.realityPublicKey.isNotBlank()}")
                sb.appendLine("    servername: ${node.sni.ifBlank { node.host.ifBlank { node.server } }}")
                if (node.fingerprint.isNotBlank()) sb.appendLine("    client-fingerprint: ${node.fingerprint}")
                if (node.realityPublicKey.isNotBlank()) {
                    sb.appendLine("    reality-opts:")
                    sb.appendLine("      public-key: ${node.realityPublicKey}")
                    if (node.realityShortId.isNotBlank()) sb.appendLine("      short-id: ${node.realityShortId}")
                }
            }
            ProtocolType.VMESS -> {
                sb.appendLine("    type: vmess")
                sb.appendLine("    uuid: ${node.uuid}")
                sb.appendLine("    alterId: ${node.alterId}")
                sb.appendLine("    cipher: ${node.method.ifBlank { "auto" }}")
                sb.appendLine("    tls: ${node.tls}")
                if (node.sni.isNotBlank()) sb.appendLine("    servername: ${node.sni}")
            }
            ProtocolType.TROJAN -> {
                sb.appendLine("    type: trojan")
                sb.appendLine("    password: \"${node.password}\"")
                if (node.sni.isNotBlank()) sb.appendLine("    sni: ${node.sni}")
                sb.appendLine("    skip-cert-verify: ${node.insecure}")
            }
            ProtocolType.SHADOWSOCKS -> {
                sb.appendLine("    type: ss")
                sb.appendLine("    cipher: ${node.method.ifBlank { "aes-256-gcm" }}")
                sb.appendLine("    password: \"${node.password}\"")
            }
            ProtocolType.HYSTERIA2 -> {
                sb.appendLine("    type: hysteria2")
                sb.appendLine("    password: \"${node.password}\"")
                if (node.sni.isNotBlank()) sb.appendLine("    sni: ${node.sni}")
                sb.appendLine("    skip-cert-verify: ${node.insecure}")
            }
            else -> {
                sb.appendLine("    type: socks5")
                if (node.username.isNotBlank()) sb.appendLine("    username: \"${node.username}\"")
                if (node.password.isNotBlank()) sb.appendLine("    password: \"${node.password}\"")
            }
        }
        sb.appendLine("proxy-groups:")
        sb.appendLine("  - name: PROXY")
        sb.appendLine("    type: select")
        sb.appendLine("    proxies:")
        sb.appendLine("      - \"${node.name.replace("\"", "")}\"")
        sb.appendLine("      - DIRECT")
        sb.appendLine("rules:")
        sb.appendLine("  - GEOIP,LAN,DIRECT")
        sb.appendLine("  - DOMAIN-SUFFIX,ir,DIRECT")
        sb.appendLine("  - MATCH,PROXY")
        return sb.toString()
    }

    fun exportHysteria2Yaml(node: NodeItem, listenPort: Int): String = buildString {
        appendLine("server: ${node.server}:${node.port}")
        if (node.password.isNotBlank()) appendLine("auth: \"${node.password}\"")
        appendLine("tls:")
        appendLine("  sni: ${node.sni.ifBlank { node.server }}")
        appendLine("  insecure: ${node.insecure}")
        if (node.obfsType.isNotBlank()) {
            appendLine("obfs:")
            appendLine("  type: ${node.obfsType}")
            if (node.obfsPassword.isNotBlank()) appendLine("  salamander:\n    password: \"${node.obfsPassword}\"")
        }
        appendLine("socks5:\n  listen: 127.0.0.1:$listenPort")
    }

    fun exportGostArgs(node: NodeItem, listenPort: Int): List<String> {
        val auth = if (node.username.isNotBlank() || node.password.isNotBlank()) {
            "${node.username}:${node.password}@"
        } else ""
        val scheme = when (node.protocol) {
            ProtocolType.HTTP -> if (node.tls) "https" else "http"
            ProtocolType.SHADOWSOCKS -> "ss"
            else -> "socks5"
        }
        return listOf("-L", "socks5://127.0.0.1:$listenPort", "-F", "$scheme://$auth${node.server}:${node.port}")
    }

    // --- NapsternetV (.npv / .npvt / .npvs encrypted) import/export ---

    fun exportNpvt(nodes: List<NodeItem>): String {
        val arr = JSONArray()
        nodes.forEach { n ->
            arr.put(JSONObject().apply {
                put("name", n.name)
                put("protocol", n.protocol.name.lowercase())
                put("server", n.server)
                put("port", n.port)
                put("uuid", n.uuid)
                put("password", n.password)
                put("network", n.network)
                put("path", n.path)
                put("host", n.host)
                put("sni", n.sni)
                put("tls", n.tls)
                put("fingerprint", n.fingerprint)
                put("realityPublicKey", n.realityPublicKey)
                put("realityShortId", n.realityShortId)
                put("echConfig", n.echConfig)
                put("uri", n.rawUri)
            })
        }
        val envelope = JSONObject().put("format", "sayeban-npvt").put("version", 1).put("nodes", arr)
        return Base64.encodeToString(envelope.toString().toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
    }

    fun exportNpvsEncrypted(nodes: List<NodeItem>, password: String): Result<String> = runCatching {
        require(password.length >= 4) { "رمز عبور حداقل ۴ کاراکتر باشد" }
        val plain = exportNpvt(nodes).toByteArray(Charsets.UTF_8)
        val salt = ByteArray(16).also(rng::nextBytes)
        val iv = ByteArray(12).also(rng::nextBytes)
        val key = deriveAesKey(password, salt)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
        val ct = cipher.doFinal(plain)
        "NPVS1:" + Base64.encodeToString(salt, Base64.NO_WRAP) + ":" +
            Base64.encodeToString(iv, Base64.NO_WRAP) + ":" +
            Base64.encodeToString(ct, Base64.NO_WRAP)
    }

    fun importNapsternet(rawInput: String, password: String = ""): Result<List<NodeItem>> = runCatching {
        val text = rawInput.trim()
        require(text.isNotEmpty()) { "ورودی خالی است" }
        val decodedText = when {
            text.startsWith("NPVS1:") -> {
                require(password.isNotBlank()) { "برای فایل رمزنگاری‌شده .npvs رمز عبور لازم است" }
                val parts = text.split(":")
                require(parts.size == 4) { "ساختار NPVS1 نامعتبر است" }
                val salt = Base64.decode(parts[1], Base64.DEFAULT)
                val iv = Base64.decode(parts[2], Base64.DEFAULT)
                val ct = Base64.decode(parts[3], Base64.DEFAULT)
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, deriveAesKey(password, salt), GCMParameterSpec(128, iv))
                String(cipher.doFinal(ct), Charsets.UTF_8)
            }
            else -> text
        }
        val unwrapped = tryUnwrapBase64OrGzip(decodedText)
        if (unwrapped.trimStart().startsWith("{") || unwrapped.trimStart().startsWith("[")) {
            val out = mutableListOf<NodeItem>()
            val obj = runCatching { JSONObject(unwrapped) }.getOrNull()
            val arr = obj?.optJSONArray("nodes") ?: runCatching { JSONArray(unwrapped) }.getOrNull()
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val uri = o.optString("uri")
                    if (uri.isNotBlank()) {
                        val parsed = UriParser.parseBatch(uri).firstOrNull()
                        if (parsed != null) {
                            out.add(parsed)
                            continue
                        }
                    }
                    val proto = ProtocolType.fromScheme(o.optString("protocol")) ?: continue
                    val srv = o.optString("server")
                    val prt = o.optInt("port", 0)
                    if (srv.isBlank() || prt <= 0) continue
                    out.add(
                        NodeItem(
                            name = o.optString("name", "$proto $srv"),
                            protocol = proto,
                            server = srv,
                            port = prt,
                            uuid = o.optString("uuid"),
                            password = o.optString("password"),
                            network = o.optString("network", "tcp"),
                            path = o.optString("path"),
                            host = o.optString("host"),
                            sni = o.optString("sni"),
                            tls = o.optBoolean("tls", false),
                            fingerprint = o.optString("fingerprint"),
                            realityPublicKey = o.optString("realityPublicKey"),
                            realityShortId = o.optString("realityShortId"),
                            echConfig = o.optString("echConfig")
                        )
                    )
                }
            }
            if (out.isNotEmpty()) return@runCatching out
        }
        UriParser.parseBatch(unwrapped).also {
            require(it.isNotEmpty()) { "کانفیگ معتبری در فایل NapsternetV یافت نشد" }
        }
    }

    private fun tryUnwrapBase64OrGzip(text: String): String {
        val clean = text.trim()
        if (clean.contains("://") || clean.startsWith("{")) return clean
        val bytes = runCatching { Base64.decode(clean, Base64.DEFAULT) }.getOrNull() ?: return clean
        if (bytes.size > 2 && bytes[0] == 0x1f.toByte() && bytes[1] == 0x8b.toByte()) {
            return runCatching {
                GZIPInputStream(ByteArrayInputStream(bytes)).bufferedReader(Charsets.UTF_8).use { it.readText() }
            }.getOrDefault(clean)
        }
        val asStr = String(bytes, Charsets.UTF_8)
        return if (asStr.startsWith("{") || asStr.contains("://")) asStr else tryUnwrapBase64OrGzip(asStr)
    }

    private fun deriveAesKey(password: String, salt: ByteArray): SecretKeySpec {
        val spec = PBEKeySpec(password.toCharArray(), salt, 40_000, 256)
        val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return SecretKeySpec(raw, "AES")
    }

    // --- 1-Click VPS Setup & Iran ↔ Foreign Relay Script Generator ---

    fun generateVpsScript(mode: String, port: Int, sniOrDomain: String, remoteIp: String = ""): String {
        val p = port.coerceIn(1, 65535)
        val d = sniOrDomain.trim().ifBlank { "www.microsoft.com" }
        val rIp = remoteIp.trim().ifBlank { "FOREIGN_SERVER_IP" }
        return when (mode) {
            "vless_reality" -> """
                #!/usr/bin/env bash
                set -e
                apt update && apt install -y curl jq openssl
                bash <(curl -fsSL https://github.com/XTLS/Xray-install/raw/main/install-release.sh) @ install
                UUID=$(xray uuid)
                KEYS=$(xray x25519)
                PRIV=$(echo "${'$'}KEYS" | awk '/Private/{print ${'$'}3}')
                PUB=$(echo "${'$'}KEYS" | awk '/Public/{print ${'$'}3}')
                SID=$(openssl rand -hex 8)
                cat >/usr/local/etc/xray/config.json <<EOF
                {"inbounds":[{"port":$p,"protocol":"vless","settings":{"clients":[{"id":"${'$'}UUID","flow":"xtls-rprx-vision"}],"decryption":"none"},"streamSettings":{"network":"tcp","security":"reality","realitySettings":{"show":false,"dest":"$d:443","serverNames":["$d"],"privateKey":"${'$'}PRIV","shortIds":["${'$'}SID"]}}}],"outbounds":[{"protocol":"freedom"}]}
                EOF
                systemctl restart xray && systemctl enable xray
                echo "vless://${'$'}UUID@$(curl -s4 ifconfig.me):$p?encryption=none&flow=xtls-rprx-vision&security=reality&sni=$d&fp=chrome&pbk=${'$'}PUB&sid=${'$'}SID#Sayeban-Reality"
            """.trimIndent()
            "hysteria2" -> """
                #!/usr/bin/env bash
                set -e
                bash <(curl -fsSL https://get.hy2.sh/)
                PASS=$(openssl rand -base64 16)
                mkdir -p /etc/hysteria
                openssl req -x509 -nodes -newkey ec:<(openssl ecparam -name prime256v1) -keyout /etc/hysteria/server.key -out /etc/hysteria/server.crt -subj "/CN=$d" -days 3650
                cat >/etc/hysteria/config.yaml <<EOF
                listen: :$p
                tls:
                  cert: /etc/hysteria/server.crt
                  key: /etc/hysteria/server.key
                auth:
                  type: password
                  password: ${'$'}PASS
                EOF
                systemctl restart hysteria-server && systemctl enable hysteria-server
                echo "hysteria2://${'$'}PASS@$(curl -s4 ifconfig.me):$p/?insecure=1&sni=$d#Sayeban-Hy2"
            """.trimIndent()
            "gost_relay" -> """
                #!/usr/bin/env bash
                # Run on Iran entry server -> forwards to $rIp:$p via GoST v3
                set -e
                curl -fsSL https://github.com/go-gost/gost/releases/latest/download/gost_3.0.0_linux_amd64.tar.gz -o /tmp/gost.tgz
                tar -xzf /tmp/gost.tgz -C /usr/local/bin gost && chmod +x /usr/local/bin/gost
                cat >/etc/systemd/system/sayeban-relay.service <<EOF
                [Unit]
                Description=Sayeban GoST Relay
                After=network.target
                [Service]
                ExecStart=/usr/local/bin/gost -L tcp://:$p/$rIp:$p -L udp://:$p/$rIp:$p
                Restart=always
                [Install]
                WantedBy=multi-user.target
                EOF
                systemctl daemon-reload && systemctl enable --now sayeban-relay
            """.trimIndent()
            "iptables_nat" -> """
                #!/usr/bin/env bash
                # Run on Iran entry server -> transparent NAT relay to $rIp:$p
                set -e
                sysctl -w net.ipv4.ip_forward=1
                echo "net.ipv4.ip_forward=1" >> /etc/sysctl.conf
                iptables -t nat -A PREROUTING -p tcp --dport $p -j DNAT --to-destination $rIp:$p
                iptables -t nat -A PREROUTING -p udp --dport $p -j DNAT --to-destination $rIp:$p
                iptables -t nat -A POSTROUTING -j MASQUERADE
                echo "NAT relay active: :$p -> $rIp:$p"
            """.trimIndent()
            else -> """
                #!/usr/bin/env bash
                # Run on Iran entry server (sing-box direct relay)
                set -e
                cat >/etc/sing-box/relay.json <<EOF
                {"inbounds":[{"type":"direct","listen":"::","listen_port":$p,"override_address":"$rIp","override_port":$p}],"outbounds":[{"type":"direct"}]}
                EOF
                sing-box run -c /etc/sing-box/relay.json
            """.trimIndent()
        }
    }
}
