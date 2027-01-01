package ir.sayeban.vpn

import ir.sayeban.vpn.config.SingBoxConfigBuilder
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitDnsConfig
import ir.sayeban.vpn.tools.UpdateChecker
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SayebanUnitTests {

    @Test
    fun updateChecker_comparesSemverProperly() {
        assertTrue(UpdateChecker.compareSemver("3.9.0", "3.8.0") > 0)
        assertTrue(UpdateChecker.compareSemver("v3.10.0", "3.9.9") > 0)
        assertTrue(UpdateChecker.compareSemver("v4.2.0", "4.1.0") > 0)
        assertEquals(0, UpdateChecker.compareSemver("v4.2.0", "4.2.0"))
        assertTrue(UpdateChecker.compareSemver("3.8.5", "3.9.0") < 0)
    }

    @Test
    fun singBoxBuilder_includesCustomBlockAndSplitDns() {
        val node = NodeItem(
            id = "n1",
            name = "Test VLESS",
            protocol = ProtocolType.VLESS,
            server = "example.com",
            port = 443,
            uuid = "11111111-1111-1111-1111-111111111111",
            tls = true,
            sni = "example.com"
        )
        val settings = SayebanSettings(
            customBlockDomains = "ads.example.com",
            geoRulesEnabled = true,
            splitDns = SplitDnsConfig(
                enabled = true,
                workDomains = "corp.local"
            )
        )
        // Without local cached .srs files, builder stays safe with zero blocking GitHub URLs
        val fallbackJson = SingBoxConfigBuilder.build(node, settings, listOf(node))
        assertTrue(fallbackJson.contains("\"example.com\""))
        assertTrue(fallbackJson.contains("ads.example.com"))
        assertTrue(fallbackJson.contains("corp.local"))
        assertTrue(fallbackJson.contains("\"dns-ai\""))
        assertTrue(!fallbackJson.contains("raw.githubusercontent.com"))
        assertTrue(!fallbackJson.contains("\"download_detour\""))

        // With locally cached .srs files, builder emits local rule_set entries cleanly
        val cachedPaths = mapOf(
            "geosite-ir" to "/tmp/rules/geosite-ir.srs",
            "geoip-ir" to "/tmp/rules/geoip-ir.srs",
            "geosite-ads" to "/tmp/rules/geosite-ads.srs"
        )
        val json = SingBoxConfigBuilder.build(node, settings, listOf(node), cachedPaths)
        assertTrue(json.contains("geosite-ir"))
        assertTrue(json.contains("geoip-ir"))
        assertTrue(json.contains("geosite-ads"))
        assertTrue(json.contains("\"type\": \"local\""))
        assertTrue(!json.contains("raw.githubusercontent.com"))
    }

    @Test
    fun singBoxBuilder_handlesChainCycleSafely() {
        val a = NodeItem(
            id = "a",
            name = "Hop A",
            protocol = ProtocolType.SOCKS,
            server = "1.1.1.1",
            port = 1080,
            chainViaNodeId = "b"
        )
        val b = NodeItem(
            id = "b",
            name = "Hop B",
            protocol = ProtocolType.SOCKS,
            server = "8.8.8.8",
            port = 1080,
            chainViaNodeId = "a"
        )
        val json = SingBoxConfigBuilder.build(a, SayebanSettings(), listOf(a, b))
        assertTrue(json.contains("\"proxy\""))
        assertTrue(json.contains("\"hop-1\""))
    }

    @Test
    fun aceV2_qualityScorePredictiveFailoverAndUsageProfiles() {
        val node = NodeItem(
            id = "q1",
            name = "Fast DE",
            protocol = ProtocolType.VLESS,
            server = "de.example.com",
            port = 443,
            uuid = "11111111-1111-1111-1111-111111111111",
            pingMs = 65
        )
        val unmeasured = node.copy(id = "q2", pingMs = null)
        val score = ir.sayeban.vpn.tools.AceAndDiagnostics.computeNodeQualityScore(
            node,
            jitterMs = 8,
            lossPct = 0.0,
            stability = 0.95
        )
        assertTrue(score != null && score in 80..100)
        assertEquals(null, ir.sayeban.vpn.tools.AceAndDiagnostics.computeNodeQualityScore(unmeasured))

        val lowRisk = ir.sayeban.vpn.tools.AceAndDiagnostics.predictFailoverRisk(70, 65, jitterMs = 5, lossPct = 0.0, tlsFailStreak = 0)
        assertEquals("low", lowRisk.level)
        assertTrue(!lowRisk.shouldSwitch)

        val critRisk = ir.sayeban.vpn.tools.AceAndDiagnostics.predictFailoverRisk(600, 120, jitterMs = 160, lossPct = 25.0, tlsFailStreak = 2)
        assertEquals("critical", critRisk.level)
        assertTrue(critRisk.shouldPrepareFallback && critRisk.shouldSwitch)

        val lowPower = ir.sayeban.vpn.tools.AceAndDiagnostics.scoreForUsageProfile(100, 10, "gaming", batteryAware = true, isHeavyProtocol = false)
        val heavyPower = ir.sayeban.vpn.tools.AceAndDiagnostics.scoreForUsageProfile(100, 10, "gaming", batteryAware = true, isHeavyProtocol = true)
        assertTrue(lowPower > heavyPower)
    }

    @Test
    fun sayebanCloudPanel_generatesBrandedBundleAnd28Themes() {
        assertEquals(28, ir.sayeban.vpn.tools.SayebanCloudPanel.THEME_PALETTES.size)
        val bundle = ir.sayeban.vpn.tools.SayebanCloudPanel.generateBundle(
            workerName = "my-edge",
            workerHost = "edge.example.com",
            cleanIps = listOf("104.16.132.229"),
            proxyIps = listOf("proxy1.example.net", "proxy2.example.net"),
            themeId = "crimson-ops",
            utlsFp = "firefox",
            alpn = "h2,http/1.1",
            egressLabel = "FRA",
            enableVless = true,
            enableTrojan = true,
            ports = listOf(443, 8443)
        )
        assertTrue(bundle.script.contains("Sayeban Cloud Panel Pro v4.2"))
        assertTrue(!bundle.script.lowercase().contains("zeus"))
        assertTrue(bundle.vlessLink.startsWith("vless://"))
        assertTrue(bundle.trojanLink.startsWith("trojan://"))
        assertTrue(bundle.subBase64Url.endsWith("?b64=1"))
        assertTrue(bundle.subFragmentUrl.endsWith("?format=fragment"))
        assertTrue(bundle.subWireguardUrl.endsWith("?format=wireguard"))
        assertTrue(bundle.healthUrl.endsWith("/health"))
        assertEquals(ProtocolType.VLESS, bundle.vlessNode?.protocol)
        assertEquals(ProtocolType.TROJAN, bundle.trojanNode?.protocol)
        val (ct, body) = ir.sayeban.vpn.tools.SayebanCloudPanel.buildMultipartWorkerBody(bundle.script, "kv-123")
        assertTrue(ct.startsWith("multipart/form-data; boundary="))
        assertTrue(String(body, Charsets.UTF_8).contains("SAYEBAN_KV"))
        assertEquals(28, ir.sayeban.vpn.ui.theme.SAYEBAN_THEME_PRESETS.size)
    }

    @Test
    fun cryptoSync_roundTripAndRedactsSecrets() {
        val sample = """{"nodes":[{"uuid":"12345678-1234-1234-1234-123456789abc","uri":"vless://secret@1.2.3.4:443"}]}"""
        val enc = ir.sayeban.vpn.tools.CryptoSync.encrypt(sample, "StrongPass!99")
        assertTrue(enc.contains("sayeban-e2e-v1"))
        assertTrue(!enc.contains("12345678-1234-1234-1234-123456789abc"))
        val dec = ir.sayeban.vpn.tools.CryptoSync.decrypt(enc, "StrongPass!99")
        assertEquals(sample, dec)

        val redacted = ir.sayeban.vpn.tools.CryptoSync.redactDiagnostics(
            "uri=vless://abc@example.com:443 uuid=12345678-1234-1234-1234-123456789abc token=supersecret123"
        )
        assertTrue(!redacted.contains("supersecret123"))
        assertTrue(!redacted.contains("12345678-1234-1234-1234-123456789abc"))
        assertTrue(redacted.contains("vless://[REDACTED]"))
        assertTrue(redacted.contains("[UUID-REDACTED]"))
    }

    @Test
    fun freeHarvester_convertsVpnGateAndRiseupToOpenVpnNodes() {
        val relay = ir.sayeban.vpn.tools.VpnGateRelay(
            hostName = "vpn-jp-1",
            ip = "203.0.113.10",
            port = 443,
            proto = "tcp",
            score = 950000L,
            pingMs = 82,
            speedMbps = 120.5,
            countryLong = "Japan",
            countryShort = "JP",
            ovpnConfig = "client\ndev tun\nproto tcp\nremote 203.0.113.10 443\n"
        )
        val vgNode = ir.sayeban.vpn.tools.FreeConfigHarvester.vpnGateRelayToNode(relay)
        assertEquals(ProtocolType.OPENVPN, vgNode.protocol)
        assertEquals("203.0.113.10", vgNode.server)
        assertEquals(443, vgNode.port)
        assertTrue(vgNode.ovpnConfig.contains("remote 203.0.113.10 443"))

        val gw = ir.sayeban.vpn.tools.RiseupGateway(
            host = "vpn01-fra.riseup.net",
            ip = "198.51.100.7",
            location = "Frankfurt",
            countryCode = "DE",
            ports = "1194, 443",
            protocols = "tcp, udp",
            proto = "tcp",
            portNum = 443,
            ovpnConfig = "client\ndev tun\nproto tcp\nremote 198.51.100.7 443\n"
        )
        val ruNode = ir.sayeban.vpn.tools.FreeConfigHarvester.riseupGatewayToNode(gw)
        assertEquals(ProtocolType.OPENVPN, ruNode.protocol)
        assertEquals("198.51.100.7", ruNode.server)
        assertEquals(443, ruNode.port)
        assertTrue(ruNode.ovpnConfig.contains("remote 198.51.100.7 443"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun singBoxBuilder_rejectsOpenVpnProfileClearly() {
        val ovpnNode = NodeItem(
            id = "ovpn-1",
            name = "Riseup DE",
            protocol = ProtocolType.OPENVPN,
            server = "198.51.100.7",
            port = 443,
            ovpnConfig = "client\ndev tun\n"
        )
        SingBoxConfigBuilder.build(ovpnNode, SayebanSettings(), listOf(ovpnNode))
    }

    @Test
    fun extraCoresManager_buildsTermuxCommand() {
        val xrayCmd = ir.sayeban.vpn.tools.ExtraCoresManager.buildTermuxCommand("xray", 10809)
        assertTrue(xrayCmd.contains("xray"))
        val torCmd = ir.sayeban.vpn.tools.ExtraCoresManager.buildTermuxCommand("tor", 9050)
        assertTrue(torCmd.contains("9050"))
        val setup = ir.sayeban.vpn.tools.ExtraCoresManager.buildFullTermuxSetupScript("xray", 10809)
        assertTrue(setup.contains("pkg update"))
        assertTrue(setup.contains("10809"))
    }

    @Test
    fun sayebanAirThemePresets_resolveCleanlyWithoutChanging28ClassicCount() {
        assertEquals(28, ir.sayeban.vpn.ui.theme.SAYEBAN_THEME_PRESETS.size)
        assertEquals(2, ir.sayeban.vpn.ui.theme.SAYEBAN_AIR_PRESETS.size)
        val light = ir.sayeban.vpn.ui.theme.findThemePreset("sayeban-air")
        assertTrue(light.isLight)
        val dark = ir.sayeban.vpn.ui.theme.findThemePreset("sayeban-air-dark")
        assertTrue(!dark.isLight)
    }

    @Test
    fun cryptoSync_compressedMultiFrameQrRoundTripsCleanly() {
        val largeJson = buildString {
            append("""{"nodes":[""")
            repeat(6) { idx ->
                if (idx > 0) append(",")
                append("""{"id":"n$idx","name":"Server $idx","server":"s$idx.example.com","port":443,"uuid":"11111111-1111-1111-1111-11111111111$idx"}""")
            }
            append("]}")
        }
        val (envelope, frames) = ir.sayeban.vpn.tools.CryptoSync.buildEncryptedQrFrames(largeJson, "Sayeban!QR2026", chunkSize = 140)
        assertTrue(frames.isNotEmpty())
        assertTrue(frames.all { it.startsWith(ir.sayeban.vpn.tools.CryptoSync.QR_FRAME_PREFIX) && it.length < 220 })
        val parsed = frames.reversed().mapNotNull { ir.sayeban.vpn.tools.CryptoSync.parseQrFrame(it) }
        assertEquals(frames.size, parsed.size)
        val reassembled = ir.sayeban.vpn.tools.CryptoSync.reassembleQrFrames(parsed)
        assertEquals(envelope, reassembled)
        val decoded = ir.sayeban.vpn.tools.CryptoSync.decodeEncryptedQrPayload(reassembled!!, "Sayeban!QR2026")
        assertEquals(largeJson, decoded)
    }

    @Test
    fun scenarioPresets_andNodePingHistoryDefaultsAreValid() {
        val presets = ir.sayeban.vpn.model.SAYEBAN_SCENARIO_PRESETS
        assertEquals(5, presets.size)
        assertTrue(presets.any { it.id == "iran_banks" && it.applyIranBanksBypass })
        assertTrue(presets.all { it.dnsServer.isNotBlank() && it.labelFa.isNotBlank() && it.labelEn.isNotBlank() })
        val node = NodeItem(
            name = "Sample",
            protocol = ProtocolType.VLESS,
            server = "example.com",
            port = 443,
            pingHistory = listOf(120, 95, 110, 88)
        )
        assertEquals(4, node.pingHistory.size)
    }

    @Test
    fun anyTlsAndBlockQuic_buildConfigAndStabilityRanking() {
        val anyNode = NodeItem(
            name = "AnyTLS Edge",
            protocol = ProtocolType.ANYTLS,
            server = "edge.example.com",
            port = 443,
            password = "secret",
            tls = true,
            sni = "cdn.example.com",
            paddingScheme = "stop=8;0=30-30",
            pingMs = 110,
            pingHistory = listOf(108, 112, 110, 109)
        )
        val spikyNode = anyNode.copy(
            name = "Spiky",
            pingMs = 90,
            pingHistory = listOf(90, -1, 480, 95)
        )
        val stableScore = ir.sayeban.vpn.model.computeStabilityScore(anyNode)
        val spikyScore = ir.sayeban.vpn.model.computeStabilityScore(spikyNode)
        assertTrue(stableScore < spikyScore)

        val settings = SayebanSettings(blockQuic = true, fragmentEnabled = true)
        val json = SingBoxConfigBuilder.build(anyNode, settings)
        assertTrue(json.contains("\"type\": \"anytls\""))
        assertTrue(json.contains("\"padding_scheme\""))
        assertTrue(json.contains("\"network\": \"udp\""))
        assertTrue(json.contains("\"port\": 443"))
    }

    @Test
    fun antiDpiV43_portHoppingUtlsRotationAndUdp53Block() {
        val hyNode = NodeItem(
            id = "hy-hop-1",
            name = "Hy2 Hop",
            protocol = ProtocolType.HYSTERIA2,
            server = "hy.example.com",
            port = 443,
            password = "secret",
            tls = true,
            sni = "hy.example.com",
            hopPorts = "20000-20100,30000",
            hopInterval = "45s"
        )
        val settings = SayebanSettings(
            utlsRotation = true,
            blockDnsLeakUdp53 = true
        )
        val json = SingBoxConfigBuilder.build(hyNode, settings)
        assertTrue(json.contains("\"server_ports\""))
        assertTrue(json.contains("20000:20100"))
        assertTrue(json.contains("30000:30000"))
        assertTrue(json.contains("\"hop_interval\": \"45s\""))
        assertTrue(json.contains("\"utls\""))
        assertTrue(json.contains("\"port\": 53"))
    }
}
