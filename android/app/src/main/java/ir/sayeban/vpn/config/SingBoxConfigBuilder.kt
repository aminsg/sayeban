package ir.sayeban.vpn.config

import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import org.json.JSONArray
import org.json.JSONObject

object SingBoxConfigBuilder {

    private val IPV4_RE = Regex("""^(?:\d{1,3}\.){3}\d{1,3}$""")

    private fun needsAddressResolver(dnsAddress: String): Boolean {
        val raw = dnsAddress.trim()
        if (raw.isEmpty() || raw.startsWith("rcode://") || raw == "local") return false
        val stripped = raw
            .removePrefix("https://")
            .removePrefix("http://")
            .removePrefix("tls://")
            .removePrefix("quic://")
            .removePrefix("udp://")
            .removePrefix("tcp://")
            .substringBefore("/")
            .substringBefore(":")
            .trim('[', ']')
        if (stripped.isEmpty()) return false
        if (IPV4_RE.matches(stripped)) return false
        if (stripped.contains(':')) return false // IPv6 literal
        return true
    }

    private fun parseDomainList(raw: String): List<String> = raw
        .split(',', '\n', ';', ' ')
        .map { it.trim().lowercase().removePrefix("*.") }
        .filter { it.isNotEmpty() && it.contains('.') }
        .distinct()

    private val AI_DOMAINS = listOf("openai.com", "chatgpt.com", "anthropic.com", "claude.ai", "gemini.google.com", "aistudio.google.com")
    private val STREAMING_DOMAINS = listOf("youtube.com", "googlevideo.com", "ytimg.com", "netflix.com", "spotify.com", "twitch.tv")

    fun build(
        node: NodeItem,
        settings: SayebanSettings,
        allNodes: List<NodeItem> = emptyList(),
        localRuleSetPaths: Map<String, String> = emptyMap()
    ): String {
        val root = JSONObject()
        val hasLocalGeositeIr = settings.geoRulesEnabled && !localRuleSetPaths["geosite-ir"].isNullOrBlank()
        val hasLocalGeoipIr = settings.geoRulesEnabled && !localRuleSetPaths["geoip-ir"].isNullOrBlank()
        val hasLocalGeositeAds = settings.geoRulesEnabled && !localRuleSetPaths["geosite-ads"].isNullOrBlank()

        root.put("log", JSONObject().apply {
            put("level", "info")
            put("timestamp", true)
        })

        val remoteDnsAddr = settings.dnsServer.trim().ifBlank { "https://1.1.1.1/dns-query" }
        val localDnsAddr = settings.domesticDns.trim().ifBlank { "1.1.1.1" }
        val bootDnsAddr = settings.bootstrapDns.trim().ifBlank { "1.1.1.1" }
        val sd = settings.splitDns

        // DNS with safe IP bootstrap resolver so DoH hostnames (like dns.shecan.ir or dns.google)
        // never crash sing-box v1.11+ with "missing address_resolver for domain address".
        val dnsServers = JSONArray().apply {
            put(JSONObject().apply {
                put("tag", "bootstrap-dns")
                put("address", bootDnsAddr)
                put("detour", "direct")
            })
            put(JSONObject().apply {
                put("tag", "remote-dns")
                put("address", remoteDnsAddr)
                put("detour", "proxy")
                if (needsAddressResolver(remoteDnsAddr)) {
                    put("address_resolver", "bootstrap-dns")
                }
            })
            put(JSONObject().apply {
                put("tag", "local-dns")
                put("address", localDnsAddr)
                put("detour", "direct")
                if (needsAddressResolver(localDnsAddr)) {
                    put("address_resolver", "bootstrap-dns")
                }
            })
            if (sd.enabled) {
                if (sd.aiDns.isNotBlank()) {
                    put(JSONObject().apply {
                        put("tag", "dns-ai")
                        put("address", sd.aiDns.trim())
                        put("detour", "proxy")
                        if (needsAddressResolver(sd.aiDns)) put("address_resolver", "bootstrap-dns")
                    })
                }
                if (sd.streamingDns.isNotBlank()) {
                    put(JSONObject().apply {
                        put("tag", "dns-streaming")
                        put("address", sd.streamingDns.trim())
                        put("detour", "proxy")
                        if (needsAddressResolver(sd.streamingDns)) put("address_resolver", "bootstrap-dns")
                    })
                }
                if (sd.workDns.isNotBlank() && sd.workDomains.isNotBlank()) {
                    put(JSONObject().apply {
                        put("tag", "dns-work")
                        put("address", sd.workDns.trim())
                        put("detour", "proxy")
                        if (needsAddressResolver(sd.workDns)) put("address_resolver", "bootstrap-dns")
                    })
                }
            }
            if (settings.fakeIpEnabled) {
                put(JSONObject().apply {
                    put("tag", "fakeip-dns")
                    put("address", "fakeip")
                })
            }
        }

        val customDirect = parseDomainList(settings.customDirectDomains)
        val customProxy = parseDomainList(settings.customProxyDomains)
        val customBlock = parseDomainList(settings.customBlockDomains)
        val workDomains = parseDomainList(sd.workDomains)

        val dnsRules = JSONArray().apply {
            put(JSONObject().apply {
                put("outbound", JSONArray().put("any"))
                put("server", "local-dns")
            })
            if (customBlock.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customBlock))
                    put("action", "reject")
                })
            }
            if (sd.enabled) {
                if (sd.aiDns.isNotBlank()) {
                    put(JSONObject().apply {
                        put("domain_suffix", JSONArray(AI_DOMAINS))
                        put("server", "dns-ai")
                    })
                }
                if (sd.streamingDns.isNotBlank()) {
                    put(JSONObject().apply {
                        put("domain_suffix", JSONArray(STREAMING_DOMAINS))
                        put("server", "dns-streaming")
                    })
                }
                if (sd.workDns.isNotBlank() && workDomains.isNotEmpty()) {
                    put(JSONObject().apply {
                        put("domain_suffix", JSONArray(workDomains))
                        put("server", "dns-work")
                    })
                }
            }
            if (customProxy.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customProxy))
                    put("server", "remote-dns")
                })
            }
            if (customDirect.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customDirect))
                    put("server", "local-dns")
                })
            }
            if (settings.routingMode == RoutingMode.BYPASS_LAN_AND_IR) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray().put(".ir"))
                    put("server", "local-dns")
                })
                if (hasLocalGeositeIr) {
                    put(JSONObject().apply {
                        put("rule_set", "geosite-ir")
                        put("server", "local-dns")
                    })
                }
            }
            if (hasLocalGeositeAds) {
                put(JSONObject().apply {
                    put("rule_set", "geosite-ads")
                    put("action", "reject")
                })
            }
            if (settings.fakeIpEnabled) {
                put(JSONObject().apply {
                    put("query_type", JSONArray().put("A").put("AAAA"))
                    put("server", "fakeip-dns")
                })
            }
        }

        root.put("dns", JSONObject().apply {
            put("servers", dnsServers)
            put("rules", dnsRules)
            if (settings.fakeIpEnabled) {
                put("fakeip", JSONObject().apply {
                    put("enabled", true)
                    put("inet4_range", "198.18.0.0/15")
                    if (settings.ipv6Enabled) put("inet6_range", "fc00::/18")
                })
            }
            put("final", "remote-dns")
            put("strategy", if (settings.ipv6Enabled) "prefer_ipv4" else "ipv4_only")
            put("independent_cache", true)
        })

        // Inbounds (TUN for system VPN + optional local mixed SOCKS/HTTP proxy for diagnostics/apps)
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
                put("strict_route", false)
                put("stack", "gvisor")
            })
            if (settings.localProxyEnabled) {
                put(JSONObject().apply {
                    put("type", "mixed")
                    put("tag", "mixed-in")
                    put("listen", "127.0.0.1")
                    put("listen_port", settings.mixedPort.coerceIn(1024, 65535))
                })
            }
        }
        root.put("inbounds", inbounds)

        // Outbounds with cycle-guarded N-Hop detour chain support
        val nodeById = allNodes.associateBy { it.id }
        val chainNodes = mutableListOf<NodeItem>()
        val seenIds = mutableSetOf(node.id)
        var cursorId = node.chainViaNodeId
        while (cursorId.isNotBlank() && seenIds.add(cursorId) && chainNodes.size < 4) {
            val next = nodeById[cursorId] ?: break
            chainNodes.add(next)
            cursorId = next.chainViaNodeId
        }

        val outbounds = JSONArray().apply {
            val mainOut = buildProxyOutbound(node, settings)
            if (chainNodes.isNotEmpty()) {
                mainOut.put("detour", "hop-1")
            }
            put(mainOut)
            chainNodes.forEachIndexed { idx, hopNode ->
                val hopOut = buildProxyOutbound(hopNode, settings)
                hopOut.put("tag", "hop-${idx + 1}")
                if (idx + 1 < chainNodes.size) {
                    hopOut.put("detour", "hop-${idx + 2}")
                }
                put(hopOut)
            }
            put(JSONObject().put("type", "direct").put("tag", "direct"))
            put(JSONObject().put("type", "block").put("tag", "block"))
        }
        root.put("outbounds", outbounds)

        // Route using modern sing-box v1.11 rule actions (sniff + hijack-dns)
        val routeRules = JSONArray().apply {
            put(JSONObject().put("action", "sniff"))
            put(JSONObject().apply {
                put("protocol", "dns")
                put("action", "hijack-dns")
            })
            if (settings.blockQuic) {
                put(JSONObject().apply {
                    put("network", "udp")
                    put("port", 443)
                    put("action", "reject")
                })
            }
            if (settings.blockDnsLeakUdp53 || settings.dnsPoolEnabled) {
                put(JSONObject().apply {
                    put("network", "udp")
                    put("port", 53)
                    put("action", "reject")
                })
            }
            if (customBlock.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customBlock))
                    put("outbound", "block")
                })
            }
            if (settings.routingMode != RoutingMode.ALL) {
                put(JSONObject().apply {
                    put("ip_is_private", true)
                    put("outbound", "direct")
                })
            }
            if (customProxy.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customProxy))
                    put("outbound", "proxy")
                })
            }
            if (customDirect.isNotEmpty()) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray(customDirect))
                    put("outbound", "direct")
                })
            }
            if (hasLocalGeositeAds) {
                put(JSONObject().apply {
                    put("rule_set", "geosite-ads")
                    put("outbound", "block")
                })
            }
            if (settings.routingMode == RoutingMode.BYPASS_LAN_AND_IR) {
                put(JSONObject().apply {
                    put("domain_suffix", JSONArray().put(".ir"))
                    put("outbound", "direct")
                })
                val irSets = JSONArray()
                if (hasLocalGeositeIr) irSets.put("geosite-ir")
                if (hasLocalGeoipIr) irSets.put("geoip-ir")
                if (irSets.length() > 0) {
                    put(JSONObject().apply {
                        put("rule_set", irSets)
                        put("outbound", "direct")
                    })
                }
            }
        }
        val localRuleSets = JSONArray().apply {
            if (hasLocalGeositeIr) {
                put(JSONObject().apply {
                    put("tag", "geosite-ir")
                    put("type", "local")
                    put("format", "binary")
                    put("path", localRuleSetPaths["geosite-ir"])
                })
            }
            if (hasLocalGeoipIr) {
                put(JSONObject().apply {
                    put("tag", "geoip-ir")
                    put("type", "local")
                    put("format", "binary")
                    put("path", localRuleSetPaths["geoip-ir"])
                })
            }
            if (hasLocalGeositeAds) {
                put(JSONObject().apply {
                    put("tag", "geosite-ads")
                    put("type", "local")
                    put("format", "binary")
                    put("path", localRuleSetPaths["geosite-ads"])
                })
            }
        }
        root.put("route", JSONObject().apply {
            put("auto_detect_interface", true)
            if (localRuleSets.length() > 0) {
                put("rule_set", localRuleSets)
            }
            put("rules", routeRules)
            put("final", "proxy")
        })

        return root.toString(2)
    }

    private fun buildProxyOutbound(node: NodeItem, settings: SayebanSettings): JSONObject {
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
                applyTls(out, node, settings)
            }
            ProtocolType.VMESS -> {
                out.put("type", "vmess")
                out.put("uuid", node.uuid)
                out.put("security", node.method.ifBlank { "auto" })
                out.put("alter_id", node.alterId)
                applyTransport(out, node)
                applyTls(out, node, settings)
            }
            ProtocolType.TROJAN -> {
                out.put("type", "trojan")
                out.put("password", node.password)
                applyTransport(out, node)
                applyTls(out, node, settings)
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
                val hopRanges = normalizeHopPorts(node.hopPorts)
                if (hopRanges.isNotEmpty()) {
                    out.put("server_ports", JSONArray(hopRanges))
                    out.put("hop_interval", node.hopInterval.ifBlank { "30s" })
                    out.remove("server_port")
                }
                applyTls(out, node.copy(tls = true), settings, allowFragment = false)
            }
            ProtocolType.TUIC -> {
                out.put("type", "tuic")
                out.put("uuid", node.uuid)
                out.put("password", node.password)
                out.put("congestion_control", node.congestionControl.ifBlank { "bbr" })
                applyTls(out, node.copy(tls = true), settings, allowFragment = false)
            }
            ProtocolType.ANYTLS -> {
                out.put("type", "anytls")
                out.put("password", node.password)
                val padLines = node.paddingScheme
                    .split('\n', ';')
                    .map { it.trim() }
                    .filter { it.isNotEmpty() }
                    .take(16)
                if (padLines.isNotEmpty()) {
                    out.put("padding_scheme", JSONArray(padLines))
                } else if (settings.fragmentEnabled) {
                    out.put(
                        "padding_scheme",
                        JSONArray(
                            listOf(
                                "stop=8",
                                "0=30-30",
                                "1=100-400",
                                "2=400-500,c,500-1000,c,500-1000,c,500-1000,c,500-1000"
                            )
                        )
                    )
                }
                applyTls(out, node.copy(tls = true), settings)
            }
            ProtocolType.HYSTERIA -> {
                out.put("type", "hysteria")
                out.put("up_mbps", node.upMbps.coerceIn(1, 2000).takeIf { node.upMbps > 0 } ?: 20)
                out.put("down_mbps", node.downMbps.coerceIn(1, 2000).takeIf { node.downMbps > 0 } ?: 100)
                if (node.password.isNotBlank()) out.put("auth_str", node.password)
                if (node.obfsPassword.isNotBlank()) out.put("obfs", node.obfsPassword)
                applyTls(out, node.copy(tls = true), settings, allowFragment = false)
            }
            ProtocolType.SHADOWTLS -> {
                out.put("type", "shadowtls")
                out.put("version", node.shadowTlsVersion.coerceIn(1, 3))
                if (node.shadowTlsVersion >= 2 && node.password.isNotBlank()) {
                    out.put("password", node.password)
                }
                applyTls(out, node.copy(tls = true), settings)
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
                if (node.tls) applyTls(out, node, settings)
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
            ProtocolType.OPENVPN -> {
                throw IllegalArgumentException(
                    "OpenVPN profiles (.ovpn) cannot run directly inside sing-box (libbox). Use 'Save .ovpn' or 'Open in OpenVPN' from the server details."
                )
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

    private fun applyTls(
        out: JSONObject,
        node: NodeItem,
        settings: SayebanSettings,
        allowFragment: Boolean = true
    ) {
        if (!node.tls) return
        val tls = JSONObject().put("enabled", true)
        val serverName = node.sni.ifBlank { node.host.ifBlank { node.server } }
        if (serverName.isNotBlank()) tls.put("server_name", serverName)
        if (node.insecure) tls.put("insecure", true)
        if (node.alpn.isNotEmpty()) tls.put("alpn", JSONArray(node.alpn))
        val effectiveFp = when {
            settings.utlsRotation && !node.fingerprint.equals("unsafe", ignoreCase = true) ->
                pickRotatedFingerprint(node.id.ifBlank { node.server })
            node.fingerprint.isNotBlank() && !node.fingerprint.equals("unsafe", ignoreCase = true) ->
                node.fingerprint
            else -> ""
        }
        if (effectiveFp.isNotBlank()) {
            tls.put("utls", JSONObject().apply {
                put("enabled", true)
                put("fingerprint", effectiveFp)
            })
        }
        if (node.echConfig.isNotBlank() && node.realityPublicKey.isBlank()) {
            tls.put("ech", JSONObject().apply {
                put("enabled", true)
                put("config", JSONArray().put(node.echConfig.trim()))
            })
        }
        if (node.realityPublicKey.isNotBlank()) {
            tls.put("reality", JSONObject().apply {
                put("enabled", true)
                put("public_key", node.realityPublicKey)
                if (node.realityShortId.isNotBlank()) put("short_id", node.realityShortId)
            })
        } else if (allowFragment && settings.fragmentEnabled) {
            tls.put("fragment", true)
            tls.put("record_fragment", true)
        }
        out.put("tls", tls)
    }

    private val UTLS_POOL = listOf("chrome", "firefox", "safari", "ios", "edge", "qq")

    private fun pickRotatedFingerprint(seed: String): String {
        val bucket = System.currentTimeMillis() / 3_600_000L
        val hash = ("$seed:$bucket").fold(2166136261u) { acc, c -> (acc xor c.code.toUInt()) * 16777619u }
        return UTLS_POOL[(hash % UTLS_POOL.size.toUInt()).toInt()]
    }

    private fun normalizeHopPorts(raw: String): List<String> {
        if (raw.isBlank()) return emptyList()
        return raw.split(',', ';', ' ')
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .mapNotNull { part ->
                val m = Regex("^(\\d{1,5})(?:[-:](\\d{1,5}))?$").matchEntire(part) ?: return@mapNotNull null
                val start = m.groupValues[1].toIntOrNull() ?: return@mapNotNull null
                val end = m.groupValues[2].takeIf { it.isNotEmpty() }?.toIntOrNull() ?: start
                if (start !in 1..65535 || end !in 1..65535) return@mapNotNull null
                val lo = minOf(start, end)
                val hi = maxOf(start, end)
                "$lo:$hi"
            }
            .take(16)
    }
}
