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
        assertTrue(UpdateChecker.compareSemver("v4.0.0", "3.10.0") > 0)
        assertEquals(0, UpdateChecker.compareSemver("v4.0.0", "4.0.0"))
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
            splitDns = SplitDnsConfig(
                enabled = true,
                workDomains = "corp.local"
            )
        )
        val json = SingBoxConfigBuilder.build(node, settings, listOf(node))
        assertTrue(json.contains("\"example.com\""))
        assertTrue(json.contains("ads.example.com"))
        assertTrue(json.contains("corp.local"))
        assertTrue(json.contains("\"dns-ai\""))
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
    fun sayebanCloudPanel_generatesBrandedBundleAndThemes() {
        val bundle = ir.sayeban.vpn.tools.SayebanCloudPanel.generateBundle(
            workerName = "my-edge",
            workerHost = "edge.example.com",
            cleanIps = listOf("104.16.132.229"),
            proxyIp = "proxy.example.net",
            themeId = "crimson-ops",
            enableVless = true,
            enableTrojan = true,
            ports = listOf(443, 8443)
        )
        assertTrue(bundle.script.contains("Sayeban Cloud Panel"))
        assertTrue(!bundle.script.lowercase().contains("zeus"))
        assertTrue(bundle.vlessLink.startsWith("vless://"))
        assertTrue(bundle.trojanLink.startsWith("trojan://"))
        assertEquals(ProtocolType.VLESS, bundle.vlessNode?.protocol)
        assertEquals(ProtocolType.TROJAN, bundle.trojanNode?.protocol)
        val (ct, body) = ir.sayeban.vpn.tools.SayebanCloudPanel.buildMultipartWorkerBody(bundle.script, "kv-123")
        assertTrue(ct.startsWith("multipart/form-data; boundary="))
        assertTrue(String(body, Charsets.UTF_8).contains("SAYEBAN_KV"))
        assertEquals(28, ir.sayeban.vpn.ui.theme.SAYEBAN_THEME_PRESETS.size)
    }
}
