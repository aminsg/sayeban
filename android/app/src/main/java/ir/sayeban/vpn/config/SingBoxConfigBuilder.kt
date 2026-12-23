package ir.sayeban.vpn.config

import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import org.json.JSONArray
import org.json.JSONObject

object SingBoxConfigBuilder {

    fun build(node: NodeItem, settings: SayebanSettings): String {
        val root = JSONObject()

        root.put("log", JSONObject().apply {
            put("level", "info")
            put("timestamp", true)
        })

        // DNS
        val dnsServers = JSONArray().apply {
            put(JSONObject().apply {
                put("tag", "remote-dns")
                put("address", settings.dnsServer.ifBlank { "https://1.1.1.1/dns-query" })
                put("detour", "proxy")
            })
            put(JSONObject().apply {
                put("tag", "local-dns")
                put("address", settings.domesticDns.ifBlank { "https://dns.shecan.ir/dns-query" })
                put("detour", "direct")
            })
            put(JSONObject().apply {
                put("tag", "block-dns")
                put("address", "rcode://success")
            })
        }
        val dnsRules = JSONArray().apply {
            put(JSONObject().apply {
                put("outbound", JSONArray().put("any"))
                put("server", "local-dns")
            })
            if (settings.routingMode == RoutingMode.BYPASS_LAN_AND_IR) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray().put(".ir"))
                    put("server", "local-dns")
                })
            }
        }
        root.put("dns", JSONObject().apply {
            put("servers", dnsServers)
            put("rules", dnsRules)
            put("final", "remote-dns")
            put("strategy", if (settings.ipv6Enabled) "prefer_ipv4" else "ipv4_only")
            put("independent_cache", true)
        })

        // Inbounds
        val tunAddresses = JSONArray().put("172.19.0.1/30")
        if (settings.ipv6Enabled) {
            tunAddresses.put("fdfe:dcba:9876::1/126")
        }
        val inbounds = JSONArray().apply {
            put(JSONObject().apply {
                put("type", "tun")
                put("tag", "tun-in")
                put("address", tunAddresses)
                put("mtu", settings.mtu.coerceIn(1200, 1500))
                put("auto_route", true)
                put("strict_route", true)
                put("stack", "gvisor")
                put("sniff", true)
                put("sniff_override_destination", false)
            })
        }
        root.put("inbounds", inbounds)

        // Outbounds
        val outbounds = JSONArray().apply {
            put(buildProxyOutbound(node))
            put(JSONObject().put("type", "direct").put("tag", "direct"))
            put(JSONObject().put("type", "block").put("tag", "block"))
            put(JSONObject().put("type", "dns").put("tag", "dns-out"))
        }
        root.put("outbounds", outbounds)

        // Route
        val routeRules = JSONArray().apply {
            put(JSONObject().put("protocol", "dns").put("outbound", "dns-out"))
            if (settings.routingMode != RoutingMode.ALL) {
                put(JSONObject().put("ip_is_private", true).put("outbound", "direct"))
            }
            if (settings.routingMode == RoutingMode.BYPASS_LAN_AND_IR) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray().put(".ir"))
                    put("outbound", "direct")
                })
            }
        }
        root.put("route", JSONObject().apply {
            put("auto_detect_interface", true)
            put("rules", routeRules)
            put("final", "proxy")
        })

        return root.toString(2)
    }

    private fun buildProxyOutbound(node: NodeItem): JSONObject {
        val out = JSONObject()
        out.put("tag", "proxy")
        out.put("server", node.server)
        out.put("server_port", node.port)

        when (node.protocol) {
            ProtocolType.VLESS -> {
                out.put("type", "vless")
                out.put("uuid", node.uuid)
                if (node.flow.isNotBlank()) out.put("flow", node.flow)
                applyTransport(out, node)
                applyTls(out, node)
            }
            ProtocolType.VMESS -> {
                out.put("type", "vmess")
                out.put("uuid", node.uuid)
                out.put("security", node.method.ifBlank { "auto" })
                out.put("alter_id", node.alterId)
                applyTransport(out, node)
                applyTls(out, node)
            }
            ProtocolType.TROJAN -> {
                out.put("type", "trojan")
                out.put("password", node.password)
                applyTransport(out, node)
                applyTls(out, node)
            }
            ProtocolType.SHADOWSOCKS -> {
                out.put("type", "shadowsocks")
                out.put("method", node.method)
                out.put("password", node.password)
            }
            ProtocolType.HYSTERIA2 -> {
                out.put("type", "hysteria2")
                if (node.password.isNotBlank()) out.put("password", node.password)
                if (node.obfsType.isNotBlank()) {
                    out.put("obfs", JSONObject().apply {
                        put("type", node.obfsType)
                        if (node.obfsPassword.isNotBlank()) put("password", node.obfsPassword)
                    })
                }
                applyTls(out, node.copy(tls = true))
            }
            ProtocolType.TUIC -> {
                out.put("type", "tuic")
                out.put("uuid", node.uuid)
                out.put("password", node.password)
                out.put("congestion_control", node.congestionControl.ifBlank { "bbr" })
                applyTls(out, node.copy(tls = true))
            }
            ProtocolType.SOCKS -> {
                out.put("type", "socks")
                out.put("version", "5")
                if (node.username.isNotBlank()) out.put("username", node.username)
                if (node.password.isNotBlank()) out.put("password", node.password)
            }
            ProtocolType.HTTP -> {
                out.put("type", "http")
                if (node.username.isNotBlank()) out.put("username", node.username)
                if (node.password.isNotBlank()) out.put("password", node.password)
                if (node.tls) applyTls(out, node)
            }
            ProtocolType.WIREGUARD -> {
                out.put("type", "wireguard")
                out.put("local_address", JSONArray(node.localAddresses.ifEmpty { listOf("10.0.0.2/32") }))
                out.put("private_key", node.privateKey)
                out.put("peer_public_key", node.peerPublicKey)
                if (node.preSharedKey.isNotBlank()) out.put("pre_shared_key", node.preSharedKey)
                if (node.reserved.isNotEmpty()) out.put("reserved", JSONArray(node.reserved))
                out.put("mtu", node.mtu.coerceIn(1200, 1420))
            }
        }
        return out
    }

    private fun applyTransport(out: JSONObject, node: NodeItem) {
        when (node.network.lowercase()) {
            "ws" -> {
                val transport = JSONObject().put("type", "ws")
                if (node.path.isNotBlank()) transport.put("path", node.path)
                if (node.host.isNotBlank()) {
                    transport.put("headers", JSONObject().put("Host", node.host))
                }
                out.put("transport", transport)
            }
            "grpc" -> {
                val transport = JSONObject().put("type", "grpc")
                if (node.serviceName.isNotBlank()) transport.put("service_name", node.serviceName)
                out.put("transport", transport)
            }
            "http", "h2" -> {
                val transport = JSONObject().put("type", "http")
                if (node.path.isNotBlank()) transport.put("path", node.path)
                if (node.host.isNotBlank()) transport.put("host", JSONArray().put(node.host))
                out.put("transport", transport)
            }
            "httpupgrade" -> {
                val transport = JSONObject().put("type", "httpupgrade")
                if (node.path.isNotBlank()) transport.put("path", node.path)
                if (node.host.isNotBlank()) transport.put("host", node.host)
                out.put("transport", transport)
            }
        }
    }

    private fun applyTls(out: JSONObject, node: NodeItem) {
        if (!node.tls) return
        val tls = JSONObject().put("enabled", true)
        val serverName = node.sni.ifBlank { node.host.ifBlank { node.server } }
        if (serverName.isNotBlank()) tls.put("server_name", serverName)
        if (node.insecure) tls.put("insecure", true)
        if (node.alpn.isNotEmpty()) tls.put("alpn", JSONArray(node.alpn))
        if (node.fingerprint.isNotBlank()) {
            tls.put("utls", JSONObject().apply {
                put("enabled", true)
                put("fingerprint", node.fingerprint)
            })
        }
        if (node.realityPublicKey.isNotBlank()) {
            tls.put("reality", JSONObject().apply {
                put("enabled", true)
                put("public_key", node.realityPublicKey)
                if (node.realityShortId.isNotBlank()) put("short_id", node.realityShortId)
            })
        }
        out.put("tls", tls)
    }
}
