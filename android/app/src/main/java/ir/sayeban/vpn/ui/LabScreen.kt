package ir.sayeban.vpn.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.CloudDownload
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.automirrored.rounded.Rule
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Radar
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.model.DailyUsageStat
import ir.sayeban.vpn.model.EngineCore
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.tools.AceAutoPilotReport
import ir.sayeban.vpn.tools.AiServiceCheckResult
import ir.sayeban.vpn.tools.CidrSweepItem
import ir.sayeban.vpn.tools.ConfigLabTools
import ir.sayeban.vpn.tools.LeakAndQuicReport
import ir.sayeban.vpn.tools.RuleConflictItem
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
import ir.sayeban.vpn.ui.theme.TealAccent
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.Healing
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Send
import ir.sayeban.vpn.tools.CanaryRadarReport
import ir.sayeban.vpn.tools.CdnFrontScanItem
import ir.sayeban.vpn.tools.DesktopScanners
import ir.sayeban.vpn.tools.DnsResolverScanItem
import ir.sayeban.vpn.tools.RealitySniScanItem
import ir.sayeban.vpn.tools.RescueTestReport
import ir.sayeban.vpn.tools.TlsSanReport
import java.util.Locale

@Composable
fun LabScreen(
    fa: Boolean,
    settings: SayebanSettings,
    selectedNode: NodeItem?,
    busyKey: String?,
    aceReport: AceAutoPilotReport?,
    aiChecks: List<AiServiceCheckResult>,
    leakReport: LeakAndQuicReport?,
    cidrResults: List<CidrSweepItem>,
    ruleConflicts: List<RuleConflictItem>,
    usageStats: List<DailyUsageStat>,
    lastGistId: String,
    onRunAce: () -> Unit,
    onSelectAndConnect: (String) -> Unit,
    onEnableFragment: () -> Unit,
    onRunAi403: (useLocalProxy: Boolean) -> Unit,
    onRunLeakAudit: (domain: String, useLocalProxy: Boolean) -> Unit,
    onSweepCidr: (cidr: String, port: Int, sni: String) -> Unit,
    onLintRules: () -> Unit,
    onAutoFixRules: () -> Unit,
    onSetActiveCore: (EngineCore) -> Unit,
    onExportSingBoxJson: (NodeItem) -> String,
    onImportNapsternet: (raw: String, password: String) -> Unit,
    onExportEncryptedSync: (passphrase: String) -> String?,
    onImportEncryptedSync: (envelope: String, passphrase: String) -> Unit,
    onPushWebDav: (url: String, user: String, pass: String, passphrase: String) -> Unit,
    onPullWebDav: (url: String, user: String, pass: String, passphrase: String) -> Unit,
    onPushGist: (token: String, gistId: String, passphrase: String) -> Unit,
    onPullGist: (token: String, gistId: String, passphrase: String) -> Unit,
    onClearUsage: () -> Unit,
    onExportNpvtAll: () -> String,
    onExportNpvsAll: (password: String) -> Result<String>,
    dnsScanResults: List<DnsResolverScanItem> = emptyList(),
    realitySniResults: List<RealitySniScanItem> = emptyList(),
    tlsSanReport: TlsSanReport? = null,
    cdnFrontResults: List<CdnFrontScanItem> = emptyList(),
    canaryReport: CanaryRadarReport? = null,
    rescueReport: RescueTestReport? = null,
    telegramFoundUris: List<String> = emptyList(),
    onScanDns: (testDomain: String) -> Unit = {},
    onScanRealitySni: (targetHost: String, port: Int) -> Unit = { _, _ -> },
    onApplySni: (String) -> Unit = {},
    onInspectTlsSan: (host: String, port: Int) -> Unit = { _, _ -> },
    onScanCdnFront: (hostHeader: String) -> Unit = {},
    onRunCanary: () -> Unit = {},
    onSendSpa: (host: String, port: Int, secret: String, tag: String) -> Unit = { _, _, _, _ -> },
    onRunRescue: () -> Unit = {},
    onImportSlipNet: (String) -> Unit = {},
    onFetchTelegram: (botToken: String) -> Unit = {},
    onExportNpvsFile: (content: String) -> Unit = {},
    onImportNpvsFile: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    var subTab by remember { mutableIntStateOf(0) }
    val subTabs = if (fa) {
        listOf("ACE / تست", "اسکنرها", "چندموتوره", "Napsternet / VPS", "همگام‌سازی / مصرف")
    } else {
        listOf("ACE / Probe", "Scanners", "Multi-Core", "Napsternet / VPS", "Sync / Usage")
    }
    val style = LocalSayebanStyle.current

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            subTabs.forEachIndexed { idx, label ->
                FilterChip(
                    selected = subTab == idx,
                    onClick = { subTab = idx },
                    label = { Text(label, fontSize = 12.sp, fontWeight = FontWeight.Medium) }
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(style.sectionGap)
        ) {
            when (subTab) {
                0 -> AceDiagnosticsTab(
                    fa = fa,
                    busyKey = busyKey,
                    aceReport = aceReport,
                    aiChecks = aiChecks,
                    leakReport = leakReport,
                    cidrResults = cidrResults,
                    ruleConflicts = ruleConflicts,
                    onRunAce = onRunAce,
                    onSelectAndConnect = onSelectAndConnect,
                    onEnableFragment = onEnableFragment,
                    onRunAi403 = onRunAi403,
                    onRunLeakAudit = onRunLeakAudit,
                    onSweepCidr = onSweepCidr,
                    onLintRules = onLintRules,
                    onAutoFixRules = onAutoFixRules,
                    onNotify = onNotify
                )
                1 -> ScannersTab(
                    fa = fa,
                    busyKey = busyKey,
                    dnsScanResults = dnsScanResults,
                    realitySniResults = realitySniResults,
                    tlsSanReport = tlsSanReport,
                    cdnFrontResults = cdnFrontResults,
                    canaryReport = canaryReport,
                    rescueReport = rescueReport,
                    telegramFoundUris = telegramFoundUris,
                    onScanDns = onScanDns,
                    onScanRealitySni = onScanRealitySni,
                    onApplySni = onApplySni,
                    onInspectTlsSan = onInspectTlsSan,
                    onScanCdnFront = onScanCdnFront,
                    onRunCanary = onRunCanary,
                    onSendSpa = onSendSpa,
                    onRunRescue = onRunRescue,
                    onImportSlipNet = onImportSlipNet,
                    onFetchTelegram = onFetchTelegram,
                    onNotify = onNotify
                )
                2 -> MultiCoreExportTab(
                    fa = fa,
                    settings = settings,
                    selectedNode = selectedNode,
                    onSetActiveCore = onSetActiveCore,
                    onExportSingBoxJson = onExportSingBoxJson,
                    onNotify = onNotify
                )
                3 -> NapsternetAndVpsTab(
                    fa = fa,
                    onImportNapsternet = onImportNapsternet,
                    onExportNpvtAll = onExportNpvtAll,
                    onExportNpvsAll = onExportNpvsAll,
                    onExportNpvsFile = onExportNpvsFile,
                    onImportNpvsFile = onImportNpvsFile,
                    onNotify = onNotify
                )
                else -> SyncAndUsageTab(
                    fa = fa,
                    busyKey = busyKey,
                    usageStats = usageStats,
                    lastGistId = lastGistId,
                    onExportEncryptedSync = onExportEncryptedSync,
                    onImportEncryptedSync = onImportEncryptedSync,
                    onPushWebDav = onPushWebDav,
                    onPullWebDav = onPullWebDav,
                    onPushGist = onPushGist,
                    onPullGist = onPullGist,
                    onClearUsage = onClearUsage,
                    onNotify = onNotify
                )
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun AceDiagnosticsTab(
    fa: Boolean,
    busyKey: String?,
    aceReport: AceAutoPilotReport?,
    aiChecks: List<AiServiceCheckResult>,
    leakReport: LeakAndQuicReport?,
    cidrResults: List<CidrSweepItem>,
    ruleConflicts: List<RuleConflictItem>,
    onRunAce: () -> Unit,
    onSelectAndConnect: (String) -> Unit,
    onEnableFragment: () -> Unit,
    onRunAi403: (Boolean) -> Unit,
    onRunLeakAudit: (String, Boolean) -> Unit,
    onSweepCidr: (String, Int, String) -> Unit,
    onLintRules: () -> Unit,
    onAutoFixRules: () -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var useProxyForChecks by remember { mutableStateOf(false) }
    var leakDomain by remember { mutableStateOf("youtube.com") }
    var cidrInput by remember { mutableStateOf("104.16.132.0/24") }
    var cidrPort by remember { mutableStateOf("443") }
    var cidrSni by remember { mutableStateOf("www.cloudflare.com") }

    LabCard(if (fa) "ACE AutoPilot (انتخاب هوشمند سرور)" else "ACE AutoPilot (Adaptive Selection)") {
        Text(
            if (fa) "تحلیل نوع شبکه، مسمومیت DNS، تداخل SNI و UDP/QUIC همراه با امتیازدهی EWMA/Beta روی سرورها"
            else "Fingerprints network, DNS poisoning, SNI interference & QUIC with persistent EWMA/Beta scoring",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Button(
            onClick = onRunAce,
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "ace") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اجرای ACE AutoPilot" else "Run ACE AutoPilot")
        }
        if (aceReport != null) {
            Text(
                if (fa) aceReport.summaryFa else aceReport.summaryEn,
                style = MaterialTheme.typography.bodySmall,
                color = if (aceReport.winnerNode != null) GreenOk else AmberWarn,
                fontWeight = FontWeight.Medium
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LabPill(aceReport.networkKind, CyanAccent)
                LabPill(if (aceReport.dnsPoisoned) (if (fa) "DNS مسموم" else "DNS Poison") else "DNS OK", if (aceReport.dnsPoisoned) RedErr else GreenOk)
                LabPill(if (aceReport.quicBlocked) "QUIC Blocked" else "QUIC OK", if (aceReport.quicBlocked) AmberWarn else GreenOk)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (aceReport.winnerNode != null) {
                    Button(
                        onClick = { onSelectAndConnect(aceReport.winnerNode.id) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(if (fa) "اتصال به بهترین" else "Connect Best", fontSize = 12.sp)
                    }
                }
                if (aceReport.sniInterference) {
                    OutlinedButton(onClick = onEnableFragment, modifier = Modifier.weight(1f)) {
                        Text(if (fa) "فعال‌سازی Fragment" else "Enable Fragment", fontSize = 11.sp)
                    }
                }
            }
        }
    }

    LabCard(if (fa) "تست تحریم هوش مصنوعی (403 / Geo)" else "AI 403 / Geo-Restriction Checker") {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(if (fa) "عبور تست از پروکسی محلی VPN" else "Test via local VPN proxy", style = MaterialTheme.typography.bodySmall)
            Switch(checked = useProxyForChecks, onCheckedChange = { useProxyForChecks = it })
        }
        OutlinedButton(
            onClick = { onRunAi403(useProxyForChecks) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "ai403") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Security, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "بررسی Google / Gemini / ChatGPT / Claude / YT" else "Check AI & YouTube Access")
        }
        aiChecks.forEach { r ->
            val col = when (r.status) {
                "ok" -> GreenOk
                "blocked_403", "error" -> RedErr
                else -> AmberWarn
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(r.name, fontWeight = FontWeight.Medium, fontSize = 13.sp)
                Text("${r.detail} · ${r.latencyMs}ms", color = col, fontFamily = FontFamily.Monospace, fontSize = 11.sp)
            }
        }
    }

    LabCard(if (fa) "آدیت نشت DNS / IPv6 و QUIC" else "DNS / IPv6 / QUIC Leak Audit") {
        OutlinedTextField(
            value = leakDomain,
            onValueChange = { leakDomain = it },
            label = { Text(if (fa) "دامنه تست DNS" else "DNS Probe Domain") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedButton(
            onClick = { onRunLeakAudit(leakDomain.ifBlank { "youtube.com" }, useProxyForChecks) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "leak") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اجرای آدیت نشت و QUIC" else "Run Leak & QUIC Audit")
        }
        if (leakReport != null) {
            Text(if (fa) leakReport.summaryFa else leakReport.summaryEn, style = MaterialTheme.typography.bodySmall, color = if (leakReport.dnsPoisonSuspected) AmberWarn else GreenOk)
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            Text("IPv4: ${leakReport.exitIpv4.ifBlank { "—" }}   IPv6: ${leakReport.exitIpv6.ifBlank { "—" }}", fontFamily = FontFamily.Monospace, fontSize = 11.sp)
            Text("OS DNS: ${leakReport.osDnsIp.ifBlank { "—" }}   DoH: ${leakReport.dohDnsIp.ifBlank { "—" }}", fontFamily = FontFamily.Monospace, fontSize = 11.sp)
            Text("TCP/443: ${leakReport.tcp443Ms?.let { "${it}ms" } ?: "fail"}   UDP/443 QUIC: ${leakReport.udp443Ms?.let { "${it}ms" } ?: "blocked"}", fontFamily = FontFamily.Monospace, fontSize = 11.sp)
        }
    }

    LabCard(if (fa) "اسکنر رنج CIDR (IP تمیز)" else "CIDR Clean IP Sweep") {
        OutlinedTextField(
            value = cidrInput,
            onValueChange = { cidrInput = it },
            label = { Text("CIDR / IPs") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(cidrSni, { cidrSni = it }, label = { Text("SNI") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(cidrPort, { cidrPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(84.dp))
        }
        OutlinedButton(
            onClick = { onSweepCidr(cidrInput, cidrPort.toIntOrNull() ?: 443, cidrSni) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "cidr") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Radar, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "شروع اسکن TLS روی CIDR" else "Sweep CIDR (TCP + TLS)")
        }
        cidrResults.take(10).forEach { item ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        clipboard.setText(AnnotatedString(item.ip))
                        onNotify(if (fa) "کپی شد: ${item.ip}" else "Copied ${item.ip}")
                    }
                    .padding(vertical = 3.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(item.ip, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                Text(
                    if (item.ok) "TCP ${item.tcpMs ?: "-"}ms · TLS ${item.tlsMs ?: "-"}ms" else "Timeout",
                    color = if (item.ok) GreenOk else RedErr,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp
                )
            }
        }
    }

    LabCard(if (fa) "بررسی و رفع خودکار تداخل قوانین" else "Rule Conflict Linter & Auto-Fix") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = onLintRules, modifier = Modifier.weight(1f)) {
                Icon(Icons.AutoMirrored.Rounded.Rule, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "بررسی تداخل" else "Lint Rules", fontSize = 12.sp)
            }
            Button(onClick = onAutoFixRules, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "رفع خودکار" else "Auto-Fix", fontSize = 12.sp)
            }
        }
        if (ruleConflicts.isEmpty()) {
            Text(if (fa) "برای اسکن دامنه‌های مستقیم/پروکسی/بلاک دکمه بررسی را بزنید." else "Tap Lint Rules to check custom direct/proxy/block domains.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            ruleConflicts.take(12).forEach { c ->
                Text("• ${c.domain} — ${if (fa) c.detailFa else c.detailEn}", color = AmberWarn, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun MultiCoreExportTab(
    fa: Boolean,
    settings: SayebanSettings,
    selectedNode: NodeItem?,
    onSetActiveCore: (EngineCore) -> Unit,
    onExportSingBoxJson: (NodeItem) -> String,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var format by remember { mutableStateOf("xray") }

    LabCard(if (fa) "انتخاب هسته فعال برنامه" else "Active Engine Core Preference") {
        Text(
            if (fa) "تونل VPN سیستمی اندروید همیشه روی libbox (sing-box) اجرا می‌شود. هسته‌های Xray/Mihomo/Hysteria2/GoST در تب ابزارها > هسته‌ها قابل دانلود و اجرای محلی هستند."
            else "System VPN TUN uses libbox (sing-box). Extra cores (Xray/Mihomo/Hysteria2/GoST) can be downloaded & launched from Tools > Cores.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            EngineCore.entries.forEach { core ->
                FilterChip(
                    selected = settings.activeCore == core,
                    onClick = { onSetActiveCore(core) },
                    label = { Text(core.label, fontSize = 11.sp) }
                )
            }
        }
    }

    LabCard(if (fa) "خروجی چندموتوره کانفیگ سرور انتخابی" else "Multi-Core Config Exporter") {
        if (selectedNode == null) {
            Text(if (fa) "ابتدا یک سرور در تب سرورها انتخاب کنید." else "Select a server first.", color = AmberWarn, style = MaterialTheme.typography.bodySmall)
        } else {
            Text("${selectedNode.name} (${selectedNode.protocol.label})", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    "singbox" to "sing-box JSON",
                    "xray" to "Xray JSON",
                    "mihomo" to "Mihomo YAML",
                    "hysteria2" to "Hy2 YAML",
                    "gost" to "GoST CLI"
                ).forEach { (id, lbl) ->
                    FilterChip(selected = format == id, onClick = { format = id }, label = { Text(lbl, fontSize = 11.sp) })
                }
            }
            val exported = remember(selectedNode.id, format, settings.mixedPort, settings.routingMode) {
                when (format) {
                    "singbox" -> onExportSingBoxJson(selectedNode)
                    "xray" -> ConfigLabTools.exportXrayJson(selectedNode, settings)
                    "mihomo" -> ConfigLabTools.exportMihomoYaml(selectedNode, settings)
                    "hysteria2" -> ConfigLabTools.exportHysteria2Yaml(selectedNode, settings.mixedPort)
                    else -> "gost " + ConfigLabTools.exportGostArgs(selectedNode, settings.mixedPort).joinToString(" ")
                }
            }
            OutlinedTextField(
                value = exported,
                onValueChange = {},
                readOnly = true,
                modifier = Modifier.fillMaxWidth().height(190.dp),
                textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace, fontSize = 11.sp)
            )
            Button(
                onClick = {
                    clipboard.setText(AnnotatedString(exported))
                    onNotify(if (fa) "کانفیگ $format کپی شد" else "Copied $format config")
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "کپی کانفیگ" else "Copy Config")
            }
        }
    }
}

@Composable
private fun NapsternetAndVpsTab(
    fa: Boolean,
    onImportNapsternet: (String, String) -> Unit,
    onExportNpvtAll: () -> String,
    onExportNpvsAll: (String) -> Result<String>,
    onExportNpvsFile: (String) -> Unit = {},
    onImportNpvsFile: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var npvInput by remember { mutableStateOf("") }
    var npvPass by remember { mutableStateOf("") }
    var npvOutput by remember { mutableStateOf("") }

    var vpsMode by remember { mutableStateOf("vless_reality") }
    var vpsPort by remember { mutableStateOf("443") }
    var vpsSni by remember { mutableStateOf("www.microsoft.com") }
    var vpsRemoteIp by remember { mutableStateOf("") }
    var vpsScript by remember { mutableStateOf("") }

    LabCard(if (fa) "ورود / خروج NapsternetV (.npv / .npvt / .npvs)" else "NapsternetV (.npv / .npvt / .npvs AES-GCM)") {
        OutlinedTextField(
            value = npvInput,
            onValueChange = { npvInput = it },
            label = { Text(if (fa) "محتوای فایل یا کد Base64 / NPVS1:" else "Paste .npv/.npvt/.npvs content") },
            modifier = Modifier.fillMaxWidth().height(95.dp)
        )
        OutlinedTextField(
            value = npvPass,
            onValueChange = { npvPass = it },
            label = { Text(if (fa) "رمز عبور .npvs (اختیاری)" else ".npvs Password (optional)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = {
                val c = clipboard.getText()?.text.orEmpty()
                if (c.isNotBlank()) npvInput = c
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "چسباندن" else "Paste", fontSize = 12.sp)
            }
            Button(onClick = { onImportNapsternet(npvInput, npvPass) }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "ایمپورت" else "Import", fontSize = 12.sp)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = {
                npvOutput = onExportNpvtAll()
                clipboard.setText(AnnotatedString(npvOutput))
                onNotify(if (fa) "خروجی .npvt کپی شد" else ".npvt exported & copied")
            }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "خروجی .npvt" else "Export .npvt", fontSize = 11.sp)
            }
            OutlinedButton(onClick = {
                onExportNpvsAll(npvPass)
                    .onSuccess {
                        npvOutput = it
                        clipboard.setText(AnnotatedString(it))
                        onNotify(if (fa) "خروجی رمزنگاری‌شده .npvs کپی شد" else "Encrypted .npvs copied")
                    }
                    .onFailure { onNotify(it.message ?: "Error") }
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(".npvs", fontSize = 11.sp)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = onImportNpvsFile, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.FileOpen, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "باز کردن فایل" else "Open File", fontSize = 11.sp)
            }
            OutlinedButton(onClick = {
                val content = npvOutput.ifBlank { onExportNpvsAll(npvPass).getOrElse { onNotify(it.message ?: "Error"); "" } }
                if (content.isNotBlank()) {
                    npvOutput = content
                    onExportNpvsFile(content)
                }
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "ذخیره فایل .npvs" else "Save .npvs", fontSize = 11.sp)
            }
        }
        if (npvOutput.isNotBlank()) {
            OutlinedTextField(npvOutput, {}, readOnly = true, modifier = Modifier.fillMaxWidth().height(72.dp), textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace, fontSize = 10.sp))
        }
    }

    LabCard(if (fa) "اسکریپت راه‌اندازی VPS و رله ایران ↔ خارج" else "1-Click VPS & Iran ↔ Foreign Relay Scripts") {
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf(
                "vless_reality" to "VLESS Reality",
                "hysteria2" to "Hysteria2",
                "gost_relay" to "GoST Relay",
                "iptables_nat" to "iptables NAT",
                "singbox_relay" to "sing-box Relay"
            ).forEach { (id, lbl) ->
                FilterChip(selected = vpsMode == id, onClick = { vpsMode = id }, label = { Text(lbl, fontSize = 11.sp) })
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(vpsSni, { vpsSni = it }, label = { Text("SNI / Domain") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(vpsPort, { vpsPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(84.dp))
        }
        if (vpsMode.contains("relay") || vpsMode == "iptables_nat") {
            OutlinedTextField(vpsRemoteIp, { vpsRemoteIp = it }, label = { Text(if (fa) "IP سرور خارج" else "Foreign Server IP") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
        Button(
            onClick = { vpsScript = ConfigLabTools.generateVpsScript(vpsMode, vpsPort.toIntOrNull() ?: 443, vpsSni, vpsRemoteIp) },
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(Icons.Rounded.Terminal, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "تولید اسکریپت Bash" else "Generate Bash Script")
        }
        if (vpsScript.isNotBlank()) {
            OutlinedTextField(
                vpsScript, {}, readOnly = true,
                modifier = Modifier.fillMaxWidth().height(170.dp),
                textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace, fontSize = 10.sp)
            )
            OutlinedButton(onClick = {
                clipboard.setText(AnnotatedString(vpsScript))
                onNotify(if (fa) "اسکریپت VPS کپی شد" else "VPS script copied")
            }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "کپی اسکریپت" else "Copy Script")
            }
        }
    }
}

@Composable
private fun SyncAndUsageTab(
    fa: Boolean,
    busyKey: String?,
    usageStats: List<DailyUsageStat>,
    lastGistId: String,
    onExportEncryptedSync: (String) -> String?,
    onImportEncryptedSync: (String, String) -> Unit,
    onPushWebDav: (String, String, String, String) -> Unit,
    onPullWebDav: (String, String, String, String) -> Unit,
    onPushGist: (String, String, String) -> Unit,
    onPullGist: (String, String, String) -> Unit,
    onClearUsage: () -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var passphrase by remember { mutableStateOf("") }
    var envelopeText by remember { mutableStateOf("") }

    var webdavUrl by remember { mutableStateOf("") }
    var webdavUser by remember { mutableStateOf("") }
    var webdavPass by remember { mutableStateOf("") }

    var gistToken by remember { mutableStateOf("") }
    var gistId by remember(lastGistId) { mutableStateOf(lastGistId) }

    LabCard(if (fa) "همگام‌سازی رمزنگاری‌شده E2E (AES-GCM)" else "E2E Encrypted Cloud Sync (AES-GCM)") {
        OutlinedTextField(
            value = passphrase,
            onValueChange = { passphrase = it },
            label = { Text(if (fa) "رمز همگام‌سازی (حداقل ۴ کاراکتر)" else "Sync Passphrase (min 4 chars)") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = {
                val env = onExportEncryptedSync(passphrase)
                if (env != null) {
                    envelopeText = env
                    clipboard.setText(AnnotatedString(env))
                    onNotify(if (fa) "بسته رمزنگاری‌شده کپی شد" else "Encrypted envelope copied")
                }
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "ساخت بسته" else "Encrypt", fontSize = 12.sp)
            }
            OutlinedButton(onClick = {
                val src = envelopeText.ifBlank { clipboard.getText()?.text.orEmpty() }
                onImportEncryptedSync(src, passphrase)
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Code, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "بازیابی بسته" else "Decrypt", fontSize = 12.sp)
            }
        }
        OutlinedTextField(
            value = envelopeText,
            onValueChange = { envelopeText = it },
            label = { Text("SAYEBAN_E2E_V1:...") },
            modifier = Modifier.fillMaxWidth().height(72.dp),
            textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace, fontSize = 10.sp)
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
        Text("WebDAV", fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = CyanAccent)
        OutlinedTextField(webdavUrl, { webdavUrl = it }, label = { Text("https://.../sayeban-sync.txt") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(webdavUser, { webdavUser = it }, label = { Text("User") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(webdavPass, { webdavPass = it }, label = { Text("Pass") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = { onPushWebDav(webdavUrl, webdavUser, webdavPass, passphrase) }, enabled = busyKey == null, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "آپلود" else "Push", fontSize = 12.sp)
            }
            OutlinedButton(onClick = { onPullWebDav(webdavUrl, webdavUser, webdavPass, passphrase) }, enabled = busyKey == null, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.CloudDownload, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "دریافت" else "Pull", fontSize = 12.sp)
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
        Text("Private GitHub Gist", fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = TealAccent)
        OutlinedTextField(gistToken, { gistToken = it }, label = { Text("GitHub Token (gist scope)") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(gistId, { gistId = it }, label = { Text(if (fa) "شناسه Gist (خالی = ساخت جدید)" else "Gist ID (empty = create new)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = { onPushGist(gistToken, gistId, passphrase) }, enabled = busyKey == null, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "آپلود Gist" else "Push Gist", fontSize = 12.sp)
            }
            OutlinedButton(onClick = { onPullGist(gistToken, gistId, passphrase) }, enabled = busyKey == null, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.CloudDownload, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "دریافت Gist" else "Pull Gist", fontSize = 12.sp)
            }
        }
    }

    val totalRx = usageStats.sumOf { it.rxBytes }
    val totalTx = usageStats.sumOf { it.txBytes }
    val totalSec = usageStats.sumOf { it.durationSec }

    LabCard(if (fa) "آمار مصرف روزانه" else "Daily Usage Statistics") {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(if (fa) "مجموع دانلود: ${formatUsageBytes(totalRx)}" else "Total DL: ${formatUsageBytes(totalRx)}", fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = GreenOk)
            Text(if (fa) "آپلود: ${formatUsageBytes(totalTx)}" else "UL: ${formatUsageBytes(totalTx)}", fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = CyanAccent)
        }
        Text(
            if (fa) "زمان کل اتصال: ${formatUsageDuration(totalSec)}" else "Total Connected: ${formatUsageDuration(totalSec)}",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        if (usageStats.isEmpty()) {
            Text(if (fa) "هنوز نشست اتصالی ثبت نشده است." else "No completed VPN sessions recorded yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            usageStats.take(14).forEach { day ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(day.dayKey, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                        if (day.lastNodeName.isNotBlank()) {
                            Text(day.lastNodeName, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    Text(
                        "↓${formatUsageBytes(day.rxBytes)} ↑${formatUsageBytes(day.txBytes)} · ${formatUsageDuration(day.durationSec)}",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp,
                        color = TealAccent
                    )
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.18f))
            }
            OutlinedButton(onClick = onClearUsage, modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(vertical = 8.dp)) {
                Icon(Icons.Rounded.DeleteSweep, contentDescription = null, modifier = Modifier.size(16.dp), tint = RedErr)
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "پاک کردن آمار مصرف" else "Clear Usage History", color = RedErr, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun LabCard(title: String, content: @Composable () -> Unit) {
    val style = LocalSayebanStyle.current
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(style.cornerRadius),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
        border = if (style.borderWidth > 0.dp) {
            BorderStroke(style.borderWidth, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
        } else null
    ) {
        Column(modifier = Modifier.padding(style.cardPadding), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary, fontSize = 13.sp)
            content()
        }
    }
}

@Composable
private fun LabPill(text: String, color: Color) {
    Surface(shape = RoundedCornerShape(8.dp), color = color.copy(alpha = 0.14f)) {
        Text(text, color = color, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
    }
}

private fun formatUsageBytes(bytes: Long): String {
    val gb = bytes / (1024.0 * 1024.0 * 1024.0)
    return if (gb >= 1.0) String.format(Locale.US, "%.2fGB", gb)
    else String.format(Locale.US, "%.1fMB", bytes / (1024.0 * 1024.0))
}

private fun formatUsageDuration(totalSec: Long): String {
    val h = totalSec / 3600
    val m = (totalSec % 3600) / 60
    val s = totalSec % 60
    return if (h > 0) String.format(Locale.US, "%02d:%02d:%02d", h, m, s)
    else String.format(Locale.US, "%02d:%02d", m, s)
}

@Composable
private fun ScannersTab(
    fa: Boolean,
    busyKey: String?,
    dnsScanResults: List<DnsResolverScanItem>,
    realitySniResults: List<RealitySniScanItem>,
    tlsSanReport: TlsSanReport?,
    cdnFrontResults: List<CdnFrontScanItem>,
    canaryReport: CanaryRadarReport?,
    rescueReport: RescueTestReport?,
    telegramFoundUris: List<String>,
    onScanDns: (String) -> Unit,
    onScanRealitySni: (String, Int) -> Unit,
    onApplySni: (String) -> Unit,
    onInspectTlsSan: (String, Int) -> Unit,
    onScanCdnFront: (String) -> Unit,
    onRunCanary: () -> Unit,
    onSendSpa: (String, Int, String, String) -> Unit,
    onRunRescue: () -> Unit,
    onImportSlipNet: (String) -> Unit,
    onFetchTelegram: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var dnsDomain by remember { mutableStateOf("youtube.com") }
    var sniHost by remember { mutableStateOf("") }
    var sniPort by remember { mutableStateOf("443") }
    var sanHost by remember { mutableStateOf("www.microsoft.com") }
    var sanPort by remember { mutableStateOf("443") }
    var frontHost by remember { mutableStateOf("www.cloudflare.com") }
    var spaHost by remember { mutableStateOf("") }
    var spaPort by remember { mutableStateOf("62201") }
    var spaSecret by remember { mutableStateOf("") }
    var spaTag by remember { mutableStateOf("OPEN") }
    var slipUri by remember { mutableStateOf("") }
    var slipDomain by remember { mutableStateOf("") }
    var slipResolver by remember { mutableStateOf("1.1.1.1:53") }
    var tgToken by remember { mutableStateOf("") }

    // 1. Rescue Test
    LabCard(if (fa) "تست نجات جامع شبکه (Rescue Test)" else "Comprehensive Rescue Test") {
        Button(onClick = onRunRescue, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "rescue") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.Healing, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "شروع عیب‌یابی خودکار" else "Run Rescue Diagnosis")
        }
        if (rescueReport != null) {
            rescueReport.steps.forEach { s ->
                Text("• $s", fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
            Text(
                if (fa) rescueReport.recommendedActionFa else rescueReport.recommendedActionEn,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = if (!rescueReport.dnsPoisoned && rescueReport.directIpOk && !rescueReport.sniBlocked) GreenOk else AmberWarn
            )
        }
    }

    // 2. Canary Radar
    LabCard(if (fa) "رادار قناری (تشخیص تغییر فیلترینگ)" else "Canary Radar (Censorship Shift Detector)") {
        OutlinedButton(onClick = onRunCanary, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "canary") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Radar, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اجرای اسکن قناری" else "Run Canary Check")
        }
        if (canaryReport != null) {
            Text(if (fa) canaryReport.summaryFa else canaryReport.summaryEn, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                LabPill("TCP:443", if (canaryReport.tcp443Ok) GreenOk else RedErr)
                LabPill("UDP/53", if (canaryReport.quicUdpOk) GreenOk else RedErr)
                LabPill("DoH", if (canaryReport.dohOk) GreenOk else RedErr)
                LabPill("TLS SNI", if (canaryReport.tlsSniOk) GreenOk else RedErr)
            }
            canaryReport.shiftedItems.forEach { sh ->
                Text("⚠ $sh", fontSize = 11.sp, color = AmberWarn, fontFamily = FontFamily.Monospace)
            }
        }
    }

    // 3. UDP DNS Resolver Scanner
    LabCard(if (fa) "اسکنر Resolverهای DNS (تشخیص مسمومیت)" else "DNS Resolver Scanner (Poisoning Check)") {
        OutlinedTextField(dnsDomain, { dnsDomain = it }, label = { Text(if (fa) "دامنه تست" else "Probe Domain") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedButton(onClick = { onScanDns(dnsDomain) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "dns_scan") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اسکن DNSها" else "Scan Resolvers")
        }
        dnsScanResults.forEach { item ->
            val col = when {
                item.poisoned -> RedErr
                item.ok -> GreenOk
                else -> AmberWarn
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        clipboard.setText(AnnotatedString(item.resolver))
                        onNotify(if (fa) "کپی شد: ${item.resolver}" else "Copied ${item.resolver}")
                    }
                    .padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("${item.label} (${item.resolver})", fontSize = 11.sp)
                Text(
                    when {
                        item.poisoned -> "Poison (${item.resolvedIp})"
                        item.ok -> "${item.latencyMs ?: "-"}ms · ${item.resolvedIp}"
                        else -> "Fail"
                    },
                    color = col,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }

    // 4. Reality SNI Scanner
    LabCard(if (fa) "اسکنر SNI مناسب Reality (ALPN h2)" else "Reality SNI Scanner (ALPN h2)") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(sniHost, { sniHost = it }, label = { Text(if (fa) "IP/هاست (اختیاری)" else "Target Host (opt)") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(sniPort, { sniPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(80.dp))
        }
        OutlinedButton(onClick = { onScanRealitySni(sniHost, sniPort.toIntOrNull() ?: 443) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "sni_scan") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Security, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اسکن کاندیداهای SNI" else "Scan SNI Candidates")
        }
        realitySniResults.forEach { item ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(item.sni, fontSize = 11.sp, fontFamily = FontFamily.Monospace, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        if (item.ok) "${item.alpn} · ${item.tlsVersion} · ${item.latencyMs ?: "-"}ms" else item.error,
                        fontSize = 10.sp,
                        color = if (item.ok) GreenOk else RedErr,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (item.ok) {
                    OutlinedButton(onClick = { onApplySni(item.sni) }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                        Text(if (fa) "اعمال" else "Apply", fontSize = 10.sp)
                    }
                }
            }
        }
    }

    // 5. TLS Cert SAN Inspector
    LabCard(if (fa) "بررسی گواهی TLS و دامنه‌های همسایه (SAN)" else "TLS Cert SAN / Neighbor SNI Inspector") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(sanHost, { sanHost = it }, label = { Text("Host") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(sanPort, { sanPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(80.dp))
        }
        OutlinedButton(onClick = { onInspectTlsSan(sanHost, sanPort.toIntOrNull() ?: 443) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "tls_san") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "استخراج SANها" else "Inspect SANs")
        }
        if (tlsSanReport != null) {
            if (!tlsSanReport.ok) {
                Text(tlsSanReport.error, color = RedErr, fontSize = 11.sp)
            } else {
                Text("ALPN: ${tlsSanReport.alpn.ifBlank { "—" }} · ${tlsSanReport.sans.size} SANs", fontSize = 11.sp, color = GreenOk, fontWeight = FontWeight.Medium)
                Text(
                    tlsSanReport.sans.take(24).joinToString(", "),
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }

    // 6. CDN Domain Fronting Edge Scanner
    LabCard(if (fa) "اسکنر لبه CDN (Domain Fronting)" else "CDN Fronting Edge Scanner") {
        OutlinedTextField(frontHost, { frontHost = it }, label = { Text("Host Header") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedButton(onClick = { onScanCdnFront(frontHost) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "cdn_front") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اسکن Edgeهای CDN" else "Scan CDN Edges")
        }
        cdnFrontResults.forEach { item ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        clipboard.setText(AnnotatedString(item.edgeHost))
                        onNotify(if (fa) "کپی شد: ${item.edgeHost}" else "Copied ${item.edgeHost}")
                    }
                    .padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("${item.provider} (${item.edgeHost})", fontSize = 11.sp)
                Text(
                    if (item.ok) "${item.latencyMs ?: "-"}ms · HTTP ${item.httpCode}" else "Fail",
                    color = if (item.ok) GreenOk else RedErr,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }

    // 7. SPA Knock Sender
    LabCard(if (fa) "ارسال بسته SPA Knock (HMAC-SHA256)" else "SPA Knock Sender (HMAC-SHA256)") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(spaHost, { spaHost = it }, label = { Text("Host / IP") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(spaPort, { spaPort = it.filter(Char::isDigit) }, label = { Text("UDP Port") }, singleLine = true, modifier = Modifier.width(96.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(spaSecret, { spaSecret = it }, label = { Text(if (fa) "کلید مخفی" else "Secret") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(spaTag, { spaTag = it }, label = { Text("Tag") }, singleLine = true, modifier = Modifier.width(96.dp))
        }
        Button(onClick = { onSendSpa(spaHost, spaPort.toIntOrNull() ?: 62201, spaSecret, spaTag) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "ارسال پکت SPA" else "Send SPA Packet")
        }
    }

    // 8. SlipNet URI Import / Export
    LabCard(if (fa) "ورود و ساخت لینک SlipNet (slipnet://)" else "SlipNet URI Import / Export (slipnet://)") {
        OutlinedTextField(slipUri, { slipUri = it }, label = { Text("slipnet://...") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = {
                val c = clipboard.getText()?.text.orEmpty()
                if (c.isNotBlank()) slipUri = c
            }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "چسباندن" else "Paste", fontSize = 11.sp)
            }
            Button(onClick = { onImportSlipNet(slipUri) }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "ایمپورت" else "Import", fontSize = 11.sp)
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(slipDomain, { slipDomain = it }, label = { Text("Domain") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(slipResolver, { slipResolver = it }, label = { Text("Resolver") }, singleLine = true, modifier = Modifier.weight(1f))
        }
        OutlinedButton(onClick = {
            if (slipDomain.isBlank()) {
                onNotify(if (fa) "دامنه را وارد کنید" else "Enter a domain")
            } else {
                val out = DesktopScanners.exportSlipNetUri(slipDomain, slipResolver)
                slipUri = out
                clipboard.setText(AnnotatedString(out))
                onNotify(if (fa) "لینک SlipNet کپی شد" else "SlipNet URI copied")
            }
        }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "ساخت و کپی slipnet://" else "Build & Copy slipnet://")
        }
    }

    // 9. Telegram Bot Drop Fetcher
    LabCard(if (fa) "دریافت کانفیگ از ربات تلگرام (Bot Drops)" else "Telegram Bot Drop Fetcher") {
        OutlinedTextField(tgToken, { tgToken = it }, label = { Text("Bot Token (123456:ABC...)") }, visualTransformation = PasswordVisualTransformation(), singleLine = true, modifier = Modifier.fillMaxWidth())
        Button(onClick = { onFetchTelegram(tgToken) }, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "tg_drop") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.CloudDownload, contentDescription = null, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "دریافت آخرین کانفیگ‌ها" else "Fetch Latest Drops")
        }
        if (telegramFoundUris.isNotEmpty()) {
            Text(
                if (fa) "${telegramFoundUris.size} لینک پیدا و بررسی شد." else "${telegramFoundUris.size} URIs found.",
                fontSize = 11.sp,
                color = GreenOk
            )
        }
    }
}

