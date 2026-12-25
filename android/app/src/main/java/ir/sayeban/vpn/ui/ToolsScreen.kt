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
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material.icons.rounded.VpnKey
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.tools.CoreBinaryStatus
import ir.sayeban.vpn.tools.DpiAndStegoTools
import ir.sayeban.vpn.tools.DpiProfileReport
import ir.sayeban.vpn.tools.EndpointScanResult
import ir.sayeban.vpn.tools.ExtraCoresManager
import ir.sayeban.vpn.tools.FirefoxCoreStatus
import ir.sayeban.vpn.tools.FirefoxLocation
import ir.sayeban.vpn.tools.HarvestResult
import ir.sayeban.vpn.tools.RiseupResult
import ir.sayeban.vpn.tools.CloudPanelDeployRequest
import ir.sayeban.vpn.tools.SayebanCloudPanel
import ir.sayeban.vpn.tools.SayebanCloudPanelBundle
import ir.sayeban.vpn.tools.ServerlessBundle
import ir.sayeban.vpn.tools.SidecarStatus
import ir.sayeban.vpn.tools.SidecarTools
import ir.sayeban.vpn.tools.VpnGateRelay
import ir.sayeban.vpn.tools.WarpAccount
import ir.sayeban.vpn.tools.WarpTools
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
import ir.sayeban.vpn.ui.theme.TealAccent
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.TextButton
import ir.sayeban.vpn.tools.QrCodeDialog
import ir.sayeban.vpn.tools.RiseupGateway
import ir.sayeban.vpn.tools.SayebanFragmentConfig
import org.json.JSONArray
import org.json.JSONObject

@Composable
fun ToolsScreen(
    fa: Boolean,
    busyKey: String?,
    harvestResult: HarvestResult?,
    vpnGateRelays: List<VpnGateRelay>,
    riseupResult: RiseupResult?,
    lastWarp: WarpAccount?,
    warpScan: List<EndpointScanResult>,
    cfIpScan: List<EndpointScanResult>,
    dpiReport: DpiProfileReport?,
    serverlessBundle: ServerlessBundle?,
    firefoxLocations: List<FirefoxLocation>,
    firefoxStatus: FirefoxCoreStatus,
    sidecarStatuses: Map<String, SidecarStatus>,
    coreStatuses: List<CoreBinaryStatus>,
    onHarvestFree: (limit: Int, skipProbe: Boolean) -> Unit,
    onHarvestProxies: (type: String, limit: Int, skipProbe: Boolean) -> Unit,
    onFetchVpnGate: () -> Unit,
    onFetchRiseup: () -> Unit,
    onRegisterWarp: (license: String, endpoint: String, port: Int) -> Unit,
    onScanWarp: () -> Unit,
    onScanCfIps: (port: Int, custom: String) -> Unit,
    onImportWgText: (String) -> Unit,
    onGenerateServerless: (provider: String, host: String, uuid: String, cleanIp: String, wsPath: String, addNode: Boolean) -> Unit,
    cloudPanelBundle: SayebanCloudPanelBundle? = null,
    onGenerateCloudPanel: ((workerName: String, workerHost: String, cleanIps: String, proxyIp: String, themeId: String, vless: Boolean, trojan: Boolean, cover: Boolean, ports: List<Int>, importNodes: Boolean, utlsFp: String, alpn: String, fragment: SayebanFragmentConfig, egressLabel: String, fragmentHint: Boolean) -> Unit)? = null,
    onVerifyCloudPanel: ((accountId: String, apiToken: String) -> Unit)? = null,
    onDeployCloudPanel: ((CloudPanelDeployRequest) -> Unit)? = null,
    onProbeCloudPanelHealth: ((String) -> Unit)? = null,
    onPushCloudPanelKv: ((String, String, JSONObject) -> Unit)? = null,
    onProbeDpi: (host: String, port: Int, sni: String) -> Unit,
    onEnableFragment: () -> Unit,
    onRefreshSidecars: (torPort: Int, dnsttPort: Int, slipPort: Int, naivePort: Int, aetherPort: Int, ffProxyPort: Int) -> Unit,
    onPickBinary: (sidecarId: String) -> Unit,
    onStartTor: (socksPort: Int, controlPort: Int, bridges: String, exitCountry: String) -> Unit,
    onTorNewIdentity: (controlPort: Int) -> Unit,
    onStartDnstt: (domain: String, pubkey: String, resolver: String, dohUrl: String, listenPort: Int) -> Unit,
    onStartSlipstream: (domain: String, resolver: String, listenPort: Int) -> Unit,
    onStartNaive: (proxyUrl: String, listenPort: Int) -> Unit,
    onStartAether: (transport: String, scanMode: String, port: Int, noize: Boolean, torInside: Boolean) -> Unit,
    onStopSidecar: (String) -> Unit,
    onAddLocalSocks: (name: String, port: Int) -> Unit,
    onAddLocalSocksHost: (name: String, port: Int, host: String) -> Unit = { n, p, _ -> onAddLocalSocks(n, p) },
    onAddVpnGateRelay: (VpnGateRelay) -> Unit = {},
    onAddAllVpnGate: () -> Unit = {},
    onAddRiseupGateway: (RiseupGateway) -> Unit = {},
    onAddAllRiseup: () -> Unit = {},
    onSaveOvpnFile: (filename: String, content: String) -> Unit = { _, _ -> },
    onRefreshFirefox: (dashboardPort: Int, token: String) -> Unit,
    onRefreshFirefoxHost: (dashboardPort: Int, token: String, host: String) -> Unit = { p, t, _ -> onRefreshFirefox(p, t) },
    onFirefoxPower: (dashboardPort: Int, on: Boolean, token: String) -> Unit,
    onFirefoxPowerHost: (dashboardPort: Int, on: Boolean, token: String, host: String) -> Unit = { p, on, t, _ -> onFirefoxPower(p, on, t) },
    onFirefoxLocation: (dashboardPort: Int, code: String, token: String) -> Unit,
    onFirefoxLocationHost: (dashboardPort: Int, code: String, token: String, host: String) -> Unit = { p, c, t, _ -> onFirefoxLocation(p, c, t) },
    onFirefoxDeleteAccount: (dashboardPort: Int, id: String, token: String) -> Unit,
    onFirefoxDeleteAccountHost: (dashboardPort: Int, id: String, token: String, host: String) -> Unit = { p, id, t, _ -> onFirefoxDeleteAccount(p, id, t) },
    onRefreshCores: () -> Unit,
    onDownloadCore: (String) -> Unit,
    onStartCore: (id: String, psiphonCountry: String) -> Unit,
    onStopCore: (String) -> Unit,
    onDeleteCore: (String) -> Unit = {},
    onExportCoreConfig: (String) -> String = { "" },
    onLaunchTermux: (id: String, port: Int) -> Unit = { _, _ -> },
    coreDownloadProgress: Pair<Float, String>? = null,
    onProbePsiphon: (Int) -> Unit = {},
    onOpenPsiphonApp: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    var subTab by remember { mutableIntStateOf(0) }
    val subTabs = if (fa) {
        listOf("رایگان", "WARP / WG", "Tor / DNS", "هسته‌ها", "فایرفاکس", "پیشرفته")
    } else {
        listOf("Free", "WARP / WG", "Tor / DNS", "Cores", "Firefox", "Advanced")
    }

    LaunchedEffect(Unit) {
        onRefreshSidecars(9050, 1088, 1089, 1090, 1819, 10810)
        onRefreshCores()
    }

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
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            when (subTab) {
                0 -> FreeToolsTab(
                    fa = fa,
                    busyKey = busyKey,
                    harvestResult = harvestResult,
                    vpnGateRelays = vpnGateRelays,
                    riseupResult = riseupResult,
                    onHarvestFree = onHarvestFree,
                    onHarvestProxies = onHarvestProxies,
                    onFetchVpnGate = onFetchVpnGate,
                    onFetchRiseup = onFetchRiseup,
                    onAddVpnGateRelay = onAddVpnGateRelay,
                    onAddAllVpnGate = onAddAllVpnGate,
                    onAddRiseupGateway = onAddRiseupGateway,
                    onAddAllRiseup = onAddAllRiseup,
                    onSaveOvpnFile = onSaveOvpnFile,
                    onNotify = onNotify
                )
                1 -> WarpToolsTab(
                    fa = fa,
                    busyKey = busyKey,
                    lastWarp = lastWarp,
                    warpScan = warpScan,
                    cfIpScan = cfIpScan,
                    onRegisterWarp = onRegisterWarp,
                    onScanWarp = onScanWarp,
                    onScanCfIps = onScanCfIps,
                    onImportWgText = onImportWgText,
                    onNotify = onNotify
                )
                2 -> SidecarToolsTab(
                    fa = fa,
                    sidecarStatuses = sidecarStatuses,
                    onRefreshSidecars = onRefreshSidecars,
                    onPickBinary = onPickBinary,
                    onStartTor = onStartTor,
                    onTorNewIdentity = onTorNewIdentity,
                    onStartDnstt = onStartDnstt,
                    onStartSlipstream = onStartSlipstream,
                    onStartNaive = onStartNaive,
                    onStartAether = onStartAether,
                    onStopSidecar = onStopSidecar,
                    onAddLocalSocks = onAddLocalSocks
                )
                3 -> ExtraCoresTab(
                    fa = fa,
                    busyKey = busyKey,
                    coreStatuses = coreStatuses,
                    coreDownloadProgress = coreDownloadProgress,
                    onRefresh = onRefreshCores,
                    onDownload = onDownloadCore,
                    onPickBinary = onPickBinary,
                    onStart = onStartCore,
                    onStop = onStopCore,
                    onDelete = onDeleteCore,
                    onExportConfig = onExportCoreConfig,
                    onLaunchTermux = onLaunchTermux,
                    onProbePsiphon = onProbePsiphon,
                    onOpenPsiphonApp = onOpenPsiphonApp,
                    onAddBridge = onAddLocalSocks,
                    onNotify = onNotify
                )
                4 -> FirefoxVpnTab(
                    fa = fa,
                    busyKey = busyKey,
                    locations = firefoxLocations,
                    status = firefoxStatus,
                    sidecar = sidecarStatuses["firefox"],
                    onPickBinary = { onPickBinary("firefox") },
                    onRefresh = onRefreshFirefoxHost,
                    onPower = onFirefoxPowerHost,
                    onSelectLocation = onFirefoxLocationHost,
                    onDeleteAccount = onFirefoxDeleteAccountHost,
                    onAddLocalSocks = onAddLocalSocksHost,
                    onNotify = onNotify
                )
                else -> AdvancedToolsTab(
                    fa = fa,
                    busyKey = busyKey,
                    dpiReport = dpiReport,
                    cfIpScan = cfIpScan,
                    serverlessBundle = serverlessBundle,
                    cloudPanelBundle = cloudPanelBundle,
                    onGenerateServerless = onGenerateServerless,
                    onGenerateCloudPanel = onGenerateCloudPanel,
                    onVerifyCloudPanel = onVerifyCloudPanel,
                    onDeployCloudPanel = onDeployCloudPanel,
                    onProbeCloudPanelHealth = onProbeCloudPanelHealth,
                    onPushCloudPanelKv = onPushCloudPanelKv,
                    onProbeDpi = onProbeDpi,
                    onEnableFragment = onEnableFragment,
                    onNotify = onNotify
                )
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun FreeToolsTab(
    fa: Boolean,
    busyKey: String?,
    harvestResult: HarvestResult?,
    vpnGateRelays: List<VpnGateRelay>,
    riseupResult: RiseupResult?,
    onHarvestFree: (Int, Boolean) -> Unit,
    onHarvestProxies: (String, Int, Boolean) -> Unit,
    onFetchVpnGate: () -> Unit,
    onFetchRiseup: () -> Unit,
    onAddVpnGateRelay: (VpnGateRelay) -> Unit,
    onAddAllVpnGate: () -> Unit,
    onAddRiseupGateway: (RiseupGateway) -> Unit,
    onAddAllRiseup: () -> Unit,
    onSaveOvpnFile: (String, String) -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var skipProbe by remember { mutableStateOf(false) }
    var proxyType by remember { mutableStateOf("all") }

    ToolCard(if (fa) "کانفیگ‌های رایگان خودکار (V2Ray / GitHub)" else "Auto Free Configs (GitHub Pools)") {
        Text(
            text = if (fa) {
                "جمع‌آوری و تست TCP واقعی از مخازن Barry-Far، Ebrasha، Epodonios، Mahdibland، Yebekhe و MahsaNG"
            } else {
                "Fetches & TCP-probes live pools from Barry-Far, Ebrasha, Epodonios, Mahdibland, Yebekhe & MahsaNG"
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(if (fa) "افزودن بدون تست TCP (فالبک)" else "Skip TCP check (fallback)", style = MaterialTheme.typography.bodySmall)
            Switch(checked = skipProbe, onCheckedChange = { skipProbe = it })
        }
        Button(
            onClick = { onHarvestFree(12, skipProbe) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "free") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "دریافت ۱۲ سرور رایگان سالم" else "Harvest 12 Free Servers")
        }
        if (harvestResult != null) {
            Text(
                text = if (fa) {
                    "منابع فعال: ${harvestResult.okFeeds}/${harvestResult.totalFeeds} · بررسی‌شده: ${harvestResult.parsedTotal} · سالم: ${harvestResult.reachableCount}"
                } else {
                    "Feeds OK: ${harvestResult.okFeeds}/${harvestResult.totalFeeds} · Parsed: ${harvestResult.parsedTotal} · Online: ${harvestResult.reachableCount}"
                },
                style = MaterialTheme.typography.bodySmall,
                color = if (harvestResult.nodes.isNotEmpty()) GreenOk else AmberWarn
            )
        }
    }

    ToolCard(if (fa) "پروکسی‌های رایگان SOCKS5 / HTTP" else "Free SOCKS5 / HTTP Proxies") {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("all" to "All", "socks5" to "SOCKS5", "http" to "HTTP").forEach { (k, lbl) ->
                FilterChip(selected = proxyType == k, onClick = { proxyType = k }, label = { Text(lbl, fontSize = 11.sp) })
            }
        }
        OutlinedButton(
            onClick = { onHarvestProxies(proxyType, 10, skipProbe) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "proxies") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Public, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "دریافت پروکسی رایگان" else "Fetch Free Proxies")
        }
    }

    ToolCard(if (fa) "VPNGate (رله‌های داوطلبانه OpenVPN)" else "VPNGate (Volunteer OpenVPN Relays)") {
        Text(
            if (fa) "می‌توانید رله‌ها را مستقیم به لیست سرورها اضافه کنید یا فایل .ovpn را ذخیره و در OpenVPN Connect باز کنید."
            else "Add any relay directly to Servers, or save/copy its .ovpn file for OpenVPN Connect.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = onFetchVpnGate,
                enabled = busyKey == null,
                modifier = Modifier.weight(1f)
            ) {
                if (busyKey == "vpngate") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                else Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(5.dp))
                Text(if (fa) "دریافت زنده" else "Fetch Live", fontSize = 12.sp)
            }
            if (vpnGateRelays.isNotEmpty()) {
                Button(
                    onClick = onAddAllVpnGate,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "افزودن ۵ برتر" else "Add Top 5", fontSize = 12.sp)
                }
            }
        }
        vpnGateRelays.take(10).forEach { relay ->
            Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${relay.countryShort} · ${relay.ip}:${relay.port}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, fontFamily = FontFamily.Monospace)
                        Text(
                            "${relay.proto.uppercase()} · ${relay.speedMbps} Mbps" + (relay.tcpMs?.let { " · ${it}ms" } ?: ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = if (relay.tcpOk == true) GreenOk else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    StatusPill(
                        text = if (relay.tcpOk == true) "TCP ✓" else relay.proto.uppercase(),
                        color = if (relay.tcpOk == true) GreenOk else CyanAccent
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { onAddVpnGateRelay(relay) },
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(if (fa) "افزودن به لیست" else "Add", fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            onSaveOvpnFile("vpngate-${relay.countryShort.lowercase()}-${relay.port}.ovpn", relay.ovpnConfig)
                        },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(if (fa) "ذخیره" else "Save", fontSize = 11.sp)
                    }
                    TextButton(onClick = {
                        clipboard.setText(AnnotatedString(relay.ovpnConfig))
                        onNotify(if (fa) "فایل .ovpn کپی شد" else ".ovpn copied")
                    }) {
                        Text(".ovpn", fontSize = 11.sp)
                    }
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
        }
    }

    ToolCard(if (fa) "RiseupVPN (دروازه‌های رسمی)" else "RiseupVPN (Official Gateways)") {
        Text(
            if (fa) "گواهی ناشناس رسمی و CA به صورت خودکار دریافت و فایل .ovpn آماده ساخته می‌شود."
            else "Fetches official anonymous cert & CA automatically to generate ready-to-use .ovpn profiles.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = onFetchRiseup,
                enabled = busyKey == null,
                modifier = Modifier.weight(1f)
            ) {
                if (busyKey == "riseup") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                else Icon(Icons.Rounded.Security, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(5.dp))
                Text(if (fa) "دریافت دروازه‌ها" else "Fetch Gateways", fontSize = 12.sp)
            }
            if (riseupResult != null && riseupResult.gateways.isNotEmpty()) {
                Button(
                    onClick = onAddAllRiseup,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "افزودن همه" else "Add All", fontSize = 12.sp)
                }
            }
        }
        if (riseupResult != null) {
            if (riseupResult.error.isNotBlank()) {
                Text(riseupResult.error, color = RedErr, style = MaterialTheme.typography.bodySmall)
            } else {
                riseupResult.gateways.take(10).forEach { g ->
                    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    "${g.location}${if (g.countryCode.isNotBlank()) " (${g.countryCode})" else ""}",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 13.sp
                                )
                                Text(
                                    "${g.ip} · ${g.proto.uppercase()}:${g.portNum} · ${g.protocols}",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            StatusPill(
                                text = if (g.ovpnConfig.isNotBlank()) ".ovpn ✓" else "Info",
                                color = if (g.ovpnConfig.isNotBlank()) GreenOk else AmberWarn
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = { onAddRiseupGateway(g) },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp)
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                Spacer(Modifier.width(3.dp))
                                Text(if (fa) "افزودن به لیست" else "Add", fontSize = 11.sp)
                            }
                            if (g.ovpnConfig.isNotBlank()) {
                                OutlinedButton(
                                    onClick = {
                                        onSaveOvpnFile("riseup-${g.countryCode.lowercase().ifBlank { "gw" }}-${g.portNum}.ovpn", g.ovpnConfig)
                                    },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp)
                                ) {
                                    Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(3.dp))
                                    Text(if (fa) "ذخیره" else "Save", fontSize = 11.sp)
                                }
                                TextButton(onClick = {
                                    clipboard.setText(AnnotatedString(g.ovpnConfig))
                                    onNotify(if (fa) "فایل .ovpn رایزآپ کپی شد" else "Riseup .ovpn copied")
                                }) {
                                    Text(".ovpn", fontSize = 11.sp)
                                }
                            }
                        }
                    }
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                }
            }
        }
    }
}

@Composable
private fun WarpToolsTab(
    fa: Boolean,
    busyKey: String?,
    lastWarp: WarpAccount?,
    warpScan: List<EndpointScanResult>,
    cfIpScan: List<EndpointScanResult>,
    onRegisterWarp: (String, String, Int) -> Unit,
    onScanWarp: () -> Unit,
    onScanCfIps: (Int, String) -> Unit,
    onImportWgText: (String) -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var license by remember { mutableStateOf("") }
    var endpoint by remember { mutableStateOf(WarpTools.CF_DEFAULT_ENDPOINT) }
    var portStr by remember { mutableStateOf("2408") }
    var customIps by remember { mutableStateOf("") }
    var wgInput by remember { mutableStateOf("") }

    ToolCard(if (fa) "Cloudflare WARP / WireGuard رایگان" else "Cloudflare WARP / Free WireGuard") {
        Text(
            if (fa) "تولید کلید بومی X25519 و ثبت‌نام مستقیم در API رسمی Cloudflare WARP"
            else "Generates native X25519 keys & registers directly with Cloudflare WARP API",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = endpoint,
                onValueChange = { endpoint = it },
                label = { Text("Endpoint") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = portStr,
                onValueChange = { portStr = it.filter(Char::isDigit) },
                label = { Text("Port") },
                singleLine = true,
                modifier = Modifier.width(88.dp)
            )
        }
        OutlinedTextField(
            value = license,
            onValueChange = { license = it },
            label = { Text(if (fa) "کلید WARP+ (اختیاری)" else "WARP+ License (Optional)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Button(
            onClick = { onRegisterWarp(license, endpoint, portStr.toIntOrNull() ?: 2408) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "warp") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.VpnKey, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "ثبت‌نام WARP و افزودن به سرورها" else "Register WARP & Add Server")
        }
        if (lastWarp != null) {
            Text(
                "${lastWarp.addressV4} · ${lastWarp.endpoint}:${lastWarp.port} · reserved=${lastWarp.reserved}",
                style = MaterialTheme.typography.bodySmall,
                fontFamily = FontFamily.Monospace,
                color = GreenOk
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        clipboard.setText(AnnotatedString(lastWarp.toShareLink()))
                        onNotify(if (fa) "لینک wireguard:// کپی شد" else "Share link copied")
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("wireguard://", fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = {
                        clipboard.setText(AnnotatedString(lastWarp.toAmneziaWgConfig()))
                        onNotify(if (fa) "کانفیگ AmneziaWG کپی شد" else "AmneziaWG .conf copied")
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("AmneziaWG", fontSize = 11.sp)
                }
            }
        }
    }

    ToolCard(if (fa) "اسکنر Endpoint های WARP" else "WARP Endpoint Scanner") {
        OutlinedButton(onClick = onScanWarp, enabled = busyKey == null, modifier = Modifier.fillMaxWidth()) {
            if (busyKey == "warpscan") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اسکن ۱۲ آدرس WARP" else "Scan 12 WARP Endpoints")
        }
        warpScan.take(6).forEach { ep ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        endpoint = ep.host
                        portStr = ep.port.toString()
                        onNotify(if (fa) "اعمال شد: ${ep.host}:${ep.port}" else "Selected ${ep.host}:${ep.port}")
                    }
                    .padding(vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("${ep.host}:${ep.port}", fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                Text(
                    ep.ms?.let { "${it}ms" } ?: "Timeout",
                    color = if (ep.ok) GreenOk else RedErr,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp
                )
            }
        }
    }

    ToolCard(if (fa) "اسکنر IP تمیز کلودفلیر" else "Cloudflare Clean IP Scanner") {
        OutlinedTextField(
            value = customIps,
            onValueChange = { customIps = it },
            label = { Text(if (fa) "IP های اضافه (اختیاری)" else "Extra IPs (optional)") },
            placeholder = { Text("104.16.132.229, ...") },
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedButton(
            onClick = { onScanCfIps(443, customIps) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "cfscan") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Rounded.Cloud, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "اسکن IP تمیز پورت 443" else "Scan Clean IPs (:443)")
        }
        cfIpScan.take(6).forEach { ep ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        clipboard.setText(AnnotatedString(ep.host))
                        onNotify(if (fa) "کپی شد: ${ep.host}" else "Copied ${ep.host}")
                    }
                    .padding(vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(ep.host, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                Text(ep.ms?.let { "${it}ms" } ?: "Timeout", color = if (ep.ok) GreenOk else RedErr, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
            }
        }
    }

    ToolCard(if (fa) "ایمپورت فایل WireGuard (.conf) / ProtonVPN" else "Import WireGuard (.conf) / ProtonVPN") {
        OutlinedTextField(
            value = wgInput,
            onValueChange = { wgInput = it },
            modifier = Modifier.fillMaxWidth().height(110.dp),
            placeholder = { Text("[Interface]\nPrivateKey = ...\n[Peer]\nPublicKey = ...") }
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = {
                val clip = clipboard.getText()?.text.orEmpty()
                if (clip.isNotBlank()) wgInput = clip
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "چسباندن" else "Paste", fontSize = 12.sp)
            }
            Button(onClick = {
                onImportWgText(wgInput)
                wgInput = ""
            }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "افزودن" else "Import", fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun SidecarToolsTab(
    fa: Boolean,
    sidecarStatuses: Map<String, SidecarStatus>,
    onRefreshSidecars: (Int, Int, Int, Int, Int, Int) -> Unit,
    onPickBinary: (String) -> Unit,
    onStartTor: (Int, Int, String, String) -> Unit,
    onTorNewIdentity: (Int) -> Unit,
    onStartDnstt: (String, String, String, String, Int) -> Unit,
    onStartSlipstream: (String, String, Int) -> Unit,
    onStartNaive: (String, Int) -> Unit,
    onStartAether: (String, String, Int, Boolean, Boolean) -> Unit,
    onStopSidecar: (String) -> Unit,
    onAddLocalSocks: (String, Int) -> Unit
) {
    // Tor state
    var torPort by remember { mutableStateOf("9050") }
    var torCtrl by remember { mutableStateOf("9051") }
    var torExit by remember { mutableStateOf("") }
    var torBridges by remember { mutableStateOf(SidecarTools.TOR_BRIDGE_PRESETS.first().second) }

    // DNSTT / NoizDNS state
    var dnsttDomain by remember { mutableStateOf("") }
    var dnsttPubkey by remember { mutableStateOf("") }
    var dnsttResolver by remember { mutableStateOf("1.1.1.1:53") }
    var dnsttDoh by remember { mutableStateOf("") }
    var dnsttPort by remember { mutableStateOf("1088") }

    // Slipstream state
    var slipDomain by remember { mutableStateOf("") }
    var slipResolver by remember { mutableStateOf("1.1.1.1:53") }
    var slipPort by remember { mutableStateOf("1089") }

    // NaiveProxy state
    var naiveUrl by remember { mutableStateOf("") }
    var naivePort by remember { mutableStateOf("1090") }

    // Aether state
    var aetherTransport by remember { mutableStateOf("masque") }
    var aetherScan by remember { mutableStateOf("balanced") }
    var aetherPort by remember { mutableStateOf("1819") }
    var aetherNoize by remember { mutableStateOf(false) }
    var aetherTor by remember { mutableStateOf(false) }

    fun refreshNow() {
        onRefreshSidecars(
            torPort.toIntOrNull() ?: 9050,
            dnsttPort.toIntOrNull() ?: 1088,
            slipPort.toIntOrNull() ?: 1089,
            naivePort.toIntOrNull() ?: 1090,
            aetherPort.toIntOrNull() ?: 1819,
            10810
        )
    }

    OutlinedButton(onClick = { refreshNow() }, modifier = Modifier.fillMaxWidth()) {
        Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text(if (fa) "بررسی مجدد پورت‌ها و باینری‌ها" else "Re-check Ports & Binaries")
    }

    // Tor Card
    ToolCard(if (fa) "Tor (باینری داخلی یا Orbot 9050)" else "Tor (Local Binary or Orbot 9050)") {
        StatusChipRow(sidecarStatuses["tor"], fa)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(torPort, { torPort = it.filter(Char::isDigit) }, label = { Text("SOCKS") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(torCtrl, { torCtrl = it.filter(Char::isDigit) }, label = { Text("Control") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(torExit, { torExit = it.take(2) }, label = { Text("Exit") }, placeholder = { Text("DE") }, singleLine = true, modifier = Modifier.width(74.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            SidecarTools.TOR_BRIDGE_PRESETS.forEach { (name, line) ->
                FilterChip(selected = torBridges.contains(line.take(16)), onClick = { torBridges = line }, label = { Text(name, fontSize = 11.sp) })
            }
        }
        OutlinedTextField(torBridges, { torBridges = it }, label = { Text(if (fa) "پل‌ها (Bridges)" else "Bridges") }, modifier = Modifier.fillMaxWidth().height(72.dp))
        SidecarActionRow(
            fa = fa,
            running = sidecarStatuses["tor"]?.running == true,
            onImportBin = { onPickBinary("tor") },
            onStartStop = {
                if (sidecarStatuses["tor"]?.running == true) onStopSidecar("tor")
                else onStartTor(torPort.toIntOrNull() ?: 9050, torCtrl.toIntOrNull() ?: 9051, torBridges, torExit)
            },
            onAddBridge = { onAddLocalSocks("Tor (${torPort.ifBlank { "9050" }})", torPort.toIntOrNull() ?: 9050) }
        )
        OutlinedButton(onClick = { onTorNewIdentity(torCtrl.toIntOrNull() ?: 9051) }, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "درخواست هویت جدید (NEWNYM)" else "New Tor Identity (NEWNYM)")
        }
    }

    // DNSTT / NoizDNS Card
    ToolCard(if (fa) "DNSTT / NoizDNS (تونل DNS)" else "DNSTT / NoizDNS (DNS Tunnel)") {
        StatusChipRow(sidecarStatuses["dnstt"], fa)
        OutlinedTextField(dnsttDomain, { dnsttDomain = it }, label = { Text("Domain (t.example.com)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(dnsttPubkey, { dnsttPubkey = it }, label = { Text("Pubkey (hex)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(dnsttResolver, { dnsttResolver = it }, label = { Text("Resolver") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(dnsttPort, { dnsttPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(88.dp))
        }
        OutlinedTextField(dnsttDoh, { dnsttDoh = it }, label = { Text("DoH URL (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        SidecarActionRow(
            fa = fa,
            running = sidecarStatuses["dnstt"]?.running == true,
            onImportBin = { onPickBinary("dnstt") },
            onStartStop = {
                if (sidecarStatuses["dnstt"]?.running == true) onStopSidecar("dnstt")
                else onStartDnstt(dnsttDomain, dnsttPubkey, dnsttResolver, dnsttDoh, dnsttPort.toIntOrNull() ?: 1088)
            },
            onAddBridge = { onAddLocalSocks("DNSTT (${dnsttPort.ifBlank { "1088" }})", dnsttPort.toIntOrNull() ?: 1088) }
        )
    }

    // Slipstream Card
    ToolCard(if (fa) "Slipstream (تونل QUIC/DNS)" else "Slipstream (QUIC/DNS Tunnel)") {
        StatusChipRow(sidecarStatuses["slipstream"], fa)
        OutlinedTextField(slipDomain, { slipDomain = it }, label = { Text("Domain") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(slipResolver, { slipResolver = it }, label = { Text("Resolver") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(slipPort, { slipPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(88.dp))
        }
        SidecarActionRow(
            fa = fa,
            running = sidecarStatuses["slipstream"]?.running == true,
            onImportBin = { onPickBinary("slipstream") },
            onStartStop = {
                if (sidecarStatuses["slipstream"]?.running == true) onStopSidecar("slipstream")
                else onStartSlipstream(slipDomain, slipResolver, slipPort.toIntOrNull() ?: 1089)
            },
            onAddBridge = { onAddLocalSocks("Slipstream (${slipPort.ifBlank { "1089" }})", slipPort.toIntOrNull() ?: 1089) }
        )
    }

    // NaiveProxy Card
    ToolCard(if (fa) "NaiveProxy (استتار HTTPS/Chrome)" else "NaiveProxy (HTTPS/Chrome)") {
        StatusChipRow(sidecarStatuses["naive"], fa)
        OutlinedTextField(naiveUrl, { naiveUrl = it }, label = { Text("https://user:pass@host:443") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(naivePort, { naivePort = it.filter(Char::isDigit) }, label = { Text("Local SOCKS Port") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        SidecarActionRow(
            fa = fa,
            running = sidecarStatuses["naive"]?.running == true,
            onImportBin = { onPickBinary("naive") },
            onStartStop = {
                if (sidecarStatuses["naive"]?.running == true) onStopSidecar("naive")
                else onStartNaive(naiveUrl, naivePort.toIntOrNull() ?: 1090)
            },
            onAddBridge = { onAddLocalSocks("NaiveProxy (${naivePort.ifBlank { "1090" }})", naivePort.toIntOrNull() ?: 1090) }
        )
    }

    // Aether Card
    ToolCard(if (fa) "Aether (MASQUE / WARP / Gool)" else "Aether (MASQUE / WARP / Gool)") {
        StatusChipRow(sidecarStatuses["aether"], fa)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("masque", "wg", "gool").forEach { t ->
                FilterChip(selected = aetherTransport == t, onClick = { aetherTransport = t }, label = { Text(t.uppercase(), fontSize = 11.sp) })
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
            listOf("turbo", "balanced", "thorough", "stealth", "ironclad").forEach { m ->
                FilterChip(selected = aetherScan == m, onClick = { aetherScan = m }, label = { Text(m, fontSize = 11.sp) })
            }
        }
        OutlinedTextField(aetherPort, { aetherPort = it.filter(Char::isDigit) }, label = { Text("Bind Port") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Noize", style = MaterialTheme.typography.bodySmall)
            Switch(aetherNoize, { aetherNoize = it })
            Text("Tor Inside", style = MaterialTheme.typography.bodySmall)
            Switch(aetherTor, { aetherTor = it })
        }
        SidecarActionRow(
            fa = fa,
            running = sidecarStatuses["aether"]?.running == true,
            onImportBin = { onPickBinary("aether") },
            onStartStop = {
                if (sidecarStatuses["aether"]?.running == true) onStopSidecar("aether")
                else onStartAether(aetherTransport, aetherScan, aetherPort.toIntOrNull() ?: 1819, aetherNoize, aetherTor)
            },
            onAddBridge = { onAddLocalSocks("Aether (${aetherPort.ifBlank { "1819" }})", aetherPort.toIntOrNull() ?: 1819) }
        )
    }
}

@Composable
private fun FirefoxVpnTab(
    fa: Boolean,
    busyKey: String?,
    locations: List<FirefoxLocation>,
    status: FirefoxCoreStatus,
    sidecar: SidecarStatus?,
    onPickBinary: () -> Unit,
    onRefresh: (Int, String, String) -> Unit,
    onPower: (Int, Boolean, String, String) -> Unit,
    onSelectLocation: (Int, String, String, String) -> Unit,
    onDeleteAccount: (Int, String, String, String) -> Unit,
    onAddLocalSocks: (String, Int, String) -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var coreHost by remember { mutableStateOf("127.0.0.1") }
    var dashPort by remember { mutableStateOf("10820") }
    var proxyPort by remember { mutableStateOf("10810") }
    var token by remember { mutableStateOf("") }

    val safeDash = dashPort.toIntOrNull() ?: 10820
    val safeProxy = proxyPort.toIntOrNull() ?: 10810
    val cleanHost = coreHost.trim().ifBlank { "127.0.0.1" }
    val isolatedUri = "socks5://$cleanHost:$safeProxy"

    ToolCard(if (fa) "راهنمای سریع: Firefox VPN دقیقاً چطور کار می‌کند؟" else "Quick Guide: How Firefox VPN Works") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
            Icon(Icons.Rounded.Info, contentDescription = null, tint = CyanAccent, modifier = Modifier.size(18.dp))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    if (fa) "این بخش کنترل‌کننده هسته جانبی arman-vpn-core است و روی یک پورت SOCKS5 مجزا (بدون تغییر پروکسی اصلی شما) کار می‌کند."
                    else "This controls the external arman-vpn-core bridge on an isolated SOCKS5 port without touching your main Sayeban proxy.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    if (fa) "۱. هسته arman-vpn-core را روی کامپیوتر (در سایه‌بان دسکتاپ) یا داخل Termux روی گوشی اجرا کنید."
                    else "1. Start arman-vpn-core on your PC (Sayeban Desktop) or inside Termux on this phone.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    if (fa) "۲. اگر روی گوشی است Host را 127.0.0.1 بگذارید؛ اگر روی کامپیوتر است IP شبکه محلی (مثلاً 192.168.1.5) را وارد کنید."
                    else "2. Use 127.0.0.1 if running on this phone, or your PC's Wi-Fi LAN IP (e.g. 192.168.1.5).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    if (fa) "۳. API Port (پیش‌فرض ۱۰۸۲۰) برای کنترل/انتخاب کشور و SOCKS Port (۱۰۸۱۰) برای عبور ترافیک است. روی «Sync» بزنید و سپس «افزودن به سرورها»."
                    else "3. API Port (10820) controls power/locations; SOCKS Port (10810) carries traffic. Tap Sync, then Add Node.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        OutlinedButton(
            onClick = {
                clipboard.setText(AnnotatedString("# On Desktop Sayeban: open Firefox VPN modal -> Start\n# Then enter PC IP below (API :10820, SOCKS :10810)"))
                onNotify(if (fa) "راهنمای راه‌اندازی کپی شد" else "Setup hint copied")
            },
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(vertical = 6.dp)
        ) {
            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(5.dp))
            Text(if (fa) "کپی راهنمای اتصال PC ↔ موبایل" else "Copy PC ↔ Mobile Setup Hint", fontSize = 11.sp)
        }
    }

    ToolCard(if (fa) "اتصال به هسته Mozilla Firefox VPN" else "Connect to Mozilla Firefox VPN Core") {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
            StatusPill(
                text = if (status.reachable) (if (fa) "هسته آنلاین ✓" else "Core Online ✓") else (if (fa) "هسته آفلاین" else "Core Offline"),
                color = if (status.reachable) GreenOk else AmberWarn
            )
            StatusPill(
                text = if (status.connected) (if (fa) "تونل متصل" else "Tunnel ON") else (if (fa) "آماده به کار" else "Standby"),
                color = if (status.connected) TealAccent else Color(0xFF64748B)
            )
            if (status.currentLocation.isNotBlank()) {
                StatusPill(text = status.currentLocation.uppercase(), color = CyanAccent)
            }
        }
        OutlinedTextField(
            value = coreHost,
            onValueChange = { coreHost = it },
            label = { Text(if (fa) "آدرس هسته (Host IP: 127.0.0.1 یا IP کامپیوتر)" else "Core Host (127.0.0.1 or PC LAN IP)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(proxyPort, { proxyPort = it.filter(Char::isDigit) }, label = { Text("SOCKS (Traffic)") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(dashPort, { dashPort = it.filter(Char::isDigit) }, label = { Text("API (Control)") }, singleLine = true, modifier = Modifier.weight(1f))
        }
        OutlinedTextField(token, { token = it }, label = { Text("X-Local-Token (اختیاری)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = { onRefresh(safeDash, token, cleanHost) },
                enabled = busyKey == null,
                modifier = Modifier.weight(1f)
            ) {
                if (busyKey == "firefox") CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                else Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "اتصال / Sync" else "Connect / Sync", fontSize = 12.sp)
            }
            OutlinedButton(onClick = onPickBinary, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.UploadFile, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "ایمپورت باینری" else "Core Bin", fontSize = 12.sp)
            }
        }
        Text(
            text = if (fa) "پورت مجزا: $isolatedUri (بدون تداخل با پروکسی اصلی)" else "Isolated endpoint: $isolatedUri (no conflict with main proxy)",
            style = MaterialTheme.typography.bodySmall,
            color = CyanAccent
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = {
                    clipboard.setText(AnnotatedString(isolatedUri))
                    onNotify(if (fa) "کپی شد: $isolatedUri" else "Copied $isolatedUri")
                },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "کپی پورت مجزا" else "Copy Isolated", fontSize = 11.sp)
            }
            OutlinedButton(
                onClick = { onAddLocalSocks("Firefox VPN ($cleanHost)", safeProxy, cleanHost) },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "افزودن به سرورها" else "Add Node", fontSize = 11.sp)
            }
        }
        if (status.reachable) {
            Text(
                text = if (fa) "وضعیت هسته: ${status.state} ${status.version}" else "Core state: ${status.state} ${status.version}",
                color = if (status.connected) GreenOk else CyanAccent,
                style = MaterialTheme.typography.bodySmall
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(onClick = { onPower(safeDash, true, token, cleanHost) }, modifier = Modifier.weight(1f)) {
                    Text(if (fa) "روشن کردن VPN" else "Power ON")
                }
                OutlinedButton(onClick = { onPower(safeDash, false, token, cleanHost) }, modifier = Modifier.weight(1f)) {
                    Text(if (fa) "خاموش کردن" else "Power OFF")
                }
            }
            if (status.accounts.isNotEmpty()) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
                Text(if (fa) "اکانت‌های متصل:" else "Accounts:", fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                status.accounts.forEach { acc ->
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(acc.name, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${acc.email} · ${acc.status}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        IconButton(onClick = { onDeleteAccount(safeDash, acc.id, token, cleanHost) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = null, tint = RedErr, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        } else if (status.error.isNotBlank()) {
            Text(status.error, color = AmberWarn, style = MaterialTheme.typography.bodySmall)
        }
    }

    ToolCard(if (fa) "موقعیت‌های Firefox VPN (لیست زنده موزیلا)" else "Firefox VPN Locations (Mozilla Live)") {
        if (!status.reachable) {
            Text(
                if (fa) "فهرست زیر جهت مشاهده آنلاین است؛ برای تعویض کشور، ابتدا به هسته آنلاین متصل (Sync) شوید."
                else "Browse Mozilla's live catalog below. Connect (Sync) to a running core to switch locations.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            locations.forEach { loc ->
                FilterChip(
                    selected = status.currentLocation == loc.code,
                    onClick = { onSelectLocation(safeDash, loc.code, token, cleanHost) },
                    label = {
                        Text(
                            "${loc.flag} ${if (fa) loc.nameFa else loc.nameEn}" + (loc.latencyMs?.let { " ${it}ms" } ?: ""),
                            fontSize = 11.sp
                        )
                    }
                )
            }
        }
    }
}

@Composable
private fun AdvancedToolsTab(
    fa: Boolean,
    busyKey: String?,
    dpiReport: DpiProfileReport?,
    cfIpScan: List<EndpointScanResult>,
    serverlessBundle: ServerlessBundle?,
    cloudPanelBundle: SayebanCloudPanelBundle?,
    onGenerateServerless: (String, String, String, String, String, Boolean) -> Unit,
    onGenerateCloudPanel: ((String, String, String, String, String, Boolean, Boolean, Boolean, List<Int>, Boolean, String, String, SayebanFragmentConfig, String, Boolean) -> Unit)?,
    onVerifyCloudPanel: ((String, String) -> Unit)?,
    onDeployCloudPanel: ((CloudPanelDeployRequest) -> Unit)?,
    onProbeCloudPanelHealth: ((String) -> Unit)?,
    onPushCloudPanelKv: ((String, String, JSONObject) -> Unit)?,
    onProbeDpi: (String, Int, String) -> Unit,
    onEnableFragment: () -> Unit,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    var provider by remember { mutableStateOf("cloudflare") }
    var workerName by remember { mutableStateOf("sayeban-cloud-edge") }
    var workerHost by remember { mutableStateOf("") }
    var cleanIp by remember { mutableStateOf("") }
    var proxyIp by remember { mutableStateOf("") }
    var wsPath by remember { mutableStateOf("") }
    var selectedTheme by remember { mutableStateOf("midnight-teal") }
    var utlsFp by remember { mutableStateOf("chrome") }
    var alpn by remember { mutableStateOf("http/1.1") }
    var fragPreset by remember { mutableStateOf("balanced") }
    var egressLabel by remember { mutableStateOf("") }
    var enableVless by remember { mutableStateOf(true) }
    var enableTrojan by remember { mutableStateOf(true) }
    var enableCover by remember { mutableStateOf(true) }
    var enableKv by remember { mutableStateOf(true) }
    var fragHint by remember { mutableStateOf(true) }
    var cfAccountId by remember { mutableStateOf("") }
    var cfApiToken by remember { mutableStateOf("") }
    var qrSubUrl by remember { mutableStateOf<String?>(null) }

    // DPI state
    var dpiHost by remember { mutableStateOf("1.1.1.1") }
    var dpiPort by remember { mutableStateOf("443") }
    var dpiSni by remember { mutableStateOf("www.cloudflare.com") }

    // Stego state
    var stegoInput by remember { mutableStateOf("") }
    var stegoPass by remember { mutableStateOf("") }
    var stegoOutput by remember { mutableStateOf("") }

    ToolCard(if (fa) "پنل ابری حرفه‌ای سایه‌بان v4.2 (Cloudflare)" else "Sayeban Cloud Panel Pro v4.2 (Cloudflare)") {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("cloudflare" to (if (fa) "سایه‌بان CF" else "Sayeban CF"), "deno" to "Deno", "huggingface" to "HF Space").forEach { (id, lbl) ->
                FilterChip(selected = provider == id, onClick = { provider = id }, label = { Text(lbl, fontSize = 11.sp) })
            }
        }
        if (provider == "cloudflare") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(workerName, { workerName = it.lowercase() }, label = { Text(if (fa) "نام Worker" else "Worker Name") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(workerHost, { workerHost = it }, label = { Text(if (fa) "دامنه اختصاصی" else "Custom Domain") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(cleanIp, { cleanIp = it }, label = { Text(if (fa) "IPهای تمیز" else "Clean IPs") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(proxyIp, { proxyIp = it }, label = { Text(if (fa) "استخر ProxyIP" else "ProxyIP Pool") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            if (cfIpScan.any { it.ok }) {
                OutlinedButton(
                    onClick = {
                        cleanIp = cfIpScan.filter { it.ok }.sortedBy { it.ms ?: Int.MAX_VALUE }.take(8).joinToString(", ") { it.host }
                        onNotify(if (fa) "IPهای تمیز اسکن‌شده وارد شد" else "Scanned clean IPs imported")
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(if (fa) "استفاده از IPهای تمیز اسکن‌شده" else "Use Scanned Clean IPs", fontSize = 11.sp)
                }
            }
            OutlinedTextField(egressLabel, { egressLabel = it }, label = { Text(if (fa) "برچسب خروجی (اختیاری)" else "Egress Label (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Text(if (fa) "تم پنل (${SayebanCloudPanel.THEME_PALETTES.size} تم):" else "Panel Theme (${SayebanCloudPanel.THEME_PALETTES.size}):", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SayebanCloudPanel.THEME_PALETTES.keys.forEach { tid ->
                    FilterChip(selected = selectedTheme == tid, onClick = { selectedTheme = tid }, label = { Text(tid, fontSize = 10.sp) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                SayebanCloudPanel.UTLS_FINGERPRINTS.forEach { fp ->
                    FilterChip(selected = utlsFp == fp, onClick = { utlsFp = fp }, label = { Text("uTLS:$fp", fontSize = 10.sp) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                SayebanCloudPanel.ALPN_OPTIONS.forEach { a ->
                    FilterChip(selected = alpn == a, onClick = { alpn = a }, label = { Text(a, fontSize = 10.sp) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                SayebanCloudPanel.FRAGMENT_PRESETS.keys.forEach { p ->
                    FilterChip(selected = fragPreset == p, onClick = { fragPreset = p }, label = { Text("Frag:$p", fontSize = 10.sp) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                FilterChip(selected = enableVless, onClick = { enableVless = !enableVless }, label = { Text("VLESS-WS", fontSize = 10.sp) })
                FilterChip(selected = enableTrojan, onClick = { enableTrojan = !enableTrojan }, label = { Text("Trojan-WS", fontSize = 10.sp) })
                FilterChip(selected = enableCover, onClick = { enableCover = !enableCover }, label = { Text(if (fa) "استتار" else "Cover", fontSize = 10.sp) })
                FilterChip(selected = fragHint, onClick = { fragHint = !fragHint }, label = { Text("Fragment", fontSize = 10.sp) })
                FilterChip(selected = enableKv, onClick = { enableKv = !enableKv }, label = { Text("KV", fontSize = 10.sp) })
            }
            OutlinedTextField(cfAccountId, { cfAccountId = it.trim() }, label = { Text("Cloudflare Account ID") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(cfApiToken, { cfApiToken = it.trim() }, label = { Text("Cloudflare API Token") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            val curFrag = SayebanCloudPanel.FRAGMENT_PRESETS[fragPreset] ?: SayebanFragmentConfig()
            val cleanList = cleanIp.split(',', '\n', ' ', ';').map { it.trim() }.filter { it.isNotEmpty() }
            val proxyList = proxyIp.split(',', '\n', ' ', ';').map { it.trim() }.filter { it.isNotEmpty() }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = { onVerifyCloudPanel?.invoke(cfAccountId, cfApiToken) },
                    enabled = busyKey == null && cfAccountId.isNotBlank() && cfApiToken.isNotBlank(),
                    modifier = Modifier.weight(1f)
                ) { Text(if (fa) "تایید توکن" else "Verify", fontSize = 11.sp) }
                Button(
                    onClick = {
                        onDeployCloudPanel?.invoke(
                            CloudPanelDeployRequest(
                                accountId = cfAccountId,
                                apiToken = cfApiToken,
                                workerName = workerName,
                                workerHost = workerHost,
                                cleanIps = cleanList,
                                proxyIp = proxyList.firstOrNull().orEmpty(),
                                proxyIps = proxyList,
                                themeId = selectedTheme,
                                utlsFp = utlsFp,
                                alpn = alpn,
                                fragment = curFrag,
                                egressLabel = egressLabel,
                                enableVless = enableVless,
                                enableTrojan = enableTrojan,
                                enableCoverPage = enableCover,
                                enableKv = enableKv,
                                fragmentHint = fragHint,
                                defaultLang = if (fa) "fa" else "en"
                            )
                        )
                    },
                    enabled = busyKey == null && cfAccountId.isNotBlank() && cfApiToken.isNotBlank(),
                    modifier = Modifier.weight(1f)
                ) {
                    if (busyKey == "cloud-deploy") CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                    else Text(if (fa) "استقرار تک‌کلیک" else "1-Click Deploy", fontSize = 11.sp)
                }
            }
            OutlinedButton(
                onClick = {
                    onGenerateCloudPanel?.invoke(
                        workerName, workerHost, cleanIp, proxyIp, selectedTheme,
                        enableVless, enableTrojan, enableCover, listOf(443, 2053, 8443), true,
                        utlsFp, alpn, curFrag, egressLabel, fragHint
                    )
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "تولید اسکریپت آفلاین سایه‌بان v4.2" else "Generate Pro v4.2 Script Offline")
            }
            if (cloudPanelBundle != null) {
                if (cloudPanelBundle.deployed) {
                    Text(
                        if (fa) "مستقر شد! پنل: ${cloudPanelBundle.panelUrl}" else "Deployed! Panel: ${cloudPanelBundle.panelUrl}",
                        color = GreenOk,
                        style = MaterialTheme.typography.bodySmall
                    )
                } else if (cloudPanelBundle.error.isNotBlank()) {
                    Text(cloudPanelBundle.error, color = AmberWarn, style = MaterialTheme.typography.bodySmall)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
                    OutlinedButton(onClick = { onProbeCloudPanelHealth?.invoke(cloudPanelBundle.healthUrl) }, enabled = busyKey == null && cloudPanelBundle.healthUrl.isNotBlank()) {
                        Text(if (fa) "تست /health" else "Test /health", fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            val j = JSONObject().apply {
                                put("cleanIps", JSONArray(cleanList))
                                put("proxyIps", JSONArray(proxyList))
                                put("utlsFp", utlsFp)
                                put("alpn", alpn)
                                put("egressLabel", egressLabel)
                                put("fragmentHint", fragHint)
                                put("fragment", JSONObject().apply {
                                    put("packets", curFrag.packets)
                                    put("length", curFrag.length)
                                    put("interval", curFrag.interval)
                                })
                                put("coverPage", enableCover)
                            }
                            onPushCloudPanelKv?.invoke(cloudPanelBundle.panelUrl, cloudPanelBundle.adminToken, j)
                        },
                        enabled = busyKey == null && cloudPanelBundle.panelUrl.isNotBlank()
                    ) {
                        Text(if (fa) "ارسال زنده KV" else "Push KV", fontSize = 11.sp)
                    }
                    OutlinedButton(onClick = { qrSubUrl = cloudPanelBundle.subscriptionUrl }) {
                        Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("QR", fontSize = 11.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
                    listOf(
                        "JS" to cloudPanelBundle.script,
                        "URI" to cloudPanelBundle.subscriptionUrl,
                        "Base64" to cloudPanelBundle.subBase64Url,
                        "sing-box" to cloudPanelBundle.subSingboxUrl,
                        "Clash" to cloudPanelBundle.subClashUrl,
                        "Fragment" to cloudPanelBundle.subFragmentUrl,
                        "WARP" to cloudPanelBundle.subWireguardUrl
                    ).forEach { (lbl, value) ->
                        if (value.isNotBlank()) {
                            OutlinedButton(onClick = {
                                clipboard.setText(AnnotatedString(value))
                                onNotify(if (fa) "$lbl کپی شد" else "$lbl copied")
                            }) { Text(lbl, fontSize = 10.sp) }
                        }
                    }
                }
            }
            if (!qrSubUrl.isNullOrBlank()) {
                QrCodeDialog(
                    title = if (fa) "کد QR لینک اشتراک" else "Subscription QR Code",
                    content = qrSubUrl.orEmpty(),
                    fa = fa,
                    onCopy = {
                        clipboard.setText(AnnotatedString(qrSubUrl.orEmpty()))
                        onNotify(if (fa) "لینک کپی شد" else "Link copied")
                    },
                    onDismiss = { qrSubUrl = null }
                )
            }
        } else {
            OutlinedTextField(workerHost, { workerHost = it }, label = { Text(if (fa) "دامنه Space" else "Space Domain") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(cleanIp, { cleanIp = it }, label = { Text("Clean IP") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(wsPath, { wsPath = it }, label = { Text("WS Path") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            Button(
                onClick = { onGenerateServerless(provider, workerHost, "", cleanIp, wsPath, workerHost.isNotBlank()) },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "تولید اسکریپت و افزودن سرور" else "Generate Script & Add Node")
            }
            if (serverlessBundle != null) {
                (if (fa) serverlessBundle.stepsFa else serverlessBundle.stepsEn).forEach {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                OutlinedButton(
                    onClick = {
                        clipboard.setText(AnnotatedString(serverlessBundle.script))
                        onNotify(if (fa) "کد اسکریپت کپی شد" else "Script copied")
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (fa) "کپی کد Deploy" else "Copy Deploy Script")
                }
            }
        }
    }

    ToolCard(if (fa) "تحلیل DPI و تست Fragment" else "DPI Probe & Fragment Auto-Tuner") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(dpiHost, { dpiHost = it }, label = { Text("Host") }, singleLine = true, modifier = Modifier.weight(1f))
            OutlinedTextField(dpiPort, { dpiPort = it.filter(Char::isDigit) }, label = { Text("Port") }, singleLine = true, modifier = Modifier.width(84.dp))
        }
        OutlinedTextField(dpiSni, { dpiSni = it }, label = { Text("SNI") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Button(
            onClick = { onProbeDpi(dpiHost, dpiPort.toIntOrNull() ?: 443, dpiSni) },
            enabled = busyKey == null,
            modifier = Modifier.fillMaxWidth()
        ) {
            if (busyKey == "dpi") CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            else Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "شروع اسکن TLS / DPI" else "Run TLS / DPI Probe")
        }
        if (dpiReport != null) {
            Text(
                "${if (fa) "نتیجه:" else "Result:"} ${dpiReport.dpiType}",
                color = if (dpiReport.baseline.ok) GreenOk else AmberWarn,
                fontWeight = FontWeight.Bold
            )
            (listOf(dpiReport.baseline) + dpiReport.strategies).forEach { st ->
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (fa) st.labelFa else st.labelEn, style = MaterialTheme.typography.bodySmall)
                    Text(
                        if (st.ok) "OK (${st.elapsedMs}ms)" else st.stage,
                        color = if (st.ok) GreenOk else RedErr,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp
                    )
                }
            }
            if (dpiReport.recommendFragment) {
                OutlinedButton(onClick = onEnableFragment, modifier = Modifier.fillMaxWidth()) {
                    Text(if (fa) "فعال‌سازی TLS Fragment در تنظیمات" else "Enable TLS Fragment in Settings")
                }
            }
        }
    }

    ToolCard(if (fa) "استگانوگرافی کانفیگ (پوشش متن / JSON)" else "Config Steganography (Cover Text / JSON)") {
        OutlinedTextField(stegoInput, { stegoInput = it }, label = { Text(if (fa) "متن کانفیگ یا متن پوششی" else "Config URI or Cover Text") }, modifier = Modifier.fillMaxWidth().height(90.dp))
        OutlinedTextField(stegoPass, { stegoPass = it }, label = { Text(if (fa) "رمز عبور (اختیاری - AES-GCM)" else "Password (optional - AES-GCM)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = {
                stegoOutput = runCatching { DpiAndStegoTools.encodeCover(stegoInput, stegoPass, "text") }.getOrElse { it.message.orEmpty() }
            }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "مخفی‌سازی" else "Encode", fontSize = 12.sp)
            }
            OutlinedButton(onClick = {
                DpiAndStegoTools.decodeCover(stegoInput, stegoPass)
                    .onSuccess { stegoOutput = it }
                    .onFailure { stegoOutput = it.message.orEmpty() }
            }, modifier = Modifier.weight(1f)) {
                Text(if (fa) "استخراج" else "Decode", fontSize = 12.sp)
            }
        }
        if (stegoOutput.isNotBlank()) {
            OutlinedTextField(stegoOutput, {}, readOnly = true, modifier = Modifier.fillMaxWidth().height(90.dp))
            OutlinedButton(onClick = {
                clipboard.setText(AnnotatedString(stegoOutput))
                onNotify(if (fa) "نتیجه کپی شد" else "Copied output")
            }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "کپی خروجی" else "Copy Output")
            }
        }
    }
}

@Composable
private fun ExtraCoresTab(
    fa: Boolean,
    busyKey: String?,
    coreStatuses: List<CoreBinaryStatus>,
    coreDownloadProgress: Pair<Float, String>? = null,
    onRefresh: () -> Unit,
    onDownload: (String) -> Unit,
    onPickBinary: (String) -> Unit,
    onStart: (String, String) -> Unit,
    onStop: (String) -> Unit,
    onDelete: (String) -> Unit = {},
    onExportConfig: (String) -> String = { "" },
    onLaunchTermux: (id: String, port: Int) -> Unit = { _, _ -> },
    onProbePsiphon: (Int) -> Unit = {},
    onOpenPsiphonApp: () -> Unit = {},
    onAddBridge: (String, Int) -> Unit,
    onNotify: (String) -> Unit = {}
) {
    val clipboard = LocalClipboardManager.current
    var psiphonCountry by remember { mutableStateOf("AUTO") }
    val abi = remember { ExtraCoresManager.deviceAbi() }

    ToolCard(if (fa) "هسته‌های اضافی و سرویس‌های جانبی (ABI: $abi)" else "Extra Cores & Sidecars (ABI: $abi)") {
        Text(
            if (fa) "هسته اصلی اتصال VPN در اندروید libbox (sing-box) است و همه پروتکل‌های VLESS، VMess، Trojan، SS، Hysteria2، TUIC و WireGuard را بدون نیاز به دانلود هسته اضافی اجرا می‌کند."
            else "System VPN on Android runs natively on libbox (sing-box), supporting VLESS, VMess, Trojan, SS, Hysteria2, TUIC & WireGuard without extra downloads.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface
        )
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = AmberWarn.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f))
            ) {
                Row(modifier = Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Info, contentDescription = null, tint = AmberWarn, modifier = Modifier.size(18.dp))
                    Text(
                        if (fa) "محدودیت امنیتی اندروید ۱۰+ (W^X): اجرای مستقیم باینری‌های دانلودشده از حافظه داخلی اپلیکیشن توسط سیستم‌عامل مسدود می‌شود (Permission denied). با دکمه «خروجی / Termux» می‌توانید هسته را در Termux اجرا و فقط به پورت محلی آن متصل شوید."
                        else "Android 10+ W^X policy blocks executing binaries downloaded into app storage (Permission denied). Use Export / Termux to run an external core and bridge its local port into Sayeban.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
        OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (fa) "بررسی وضعیت هسته‌ها" else "Refresh Core Statuses")
        }
    }

    val list = if (coreStatuses.isNotEmpty()) coreStatuses else ExtraCoresManager.CATALOG.map {
        CoreBinaryStatus(it, installed = false, sizeBytes = 0L, running = false, portOpen = false, version = "")
    }
    list.forEach { st ->
        val spec = st.spec
        val dlBusy = busyKey == "core_${spec.id}"
        ToolCard(if (fa) spec.titleFa else spec.titleEn) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                StatusPill(
                    text = if (st.installed) {
                        val mb = st.sizeBytes / (1024.0 * 1024.0)
                        "${if (fa) "نصب‌شده ✓" else "Installed ✓"} ${String.format(java.util.Locale.US, "%.1fMB", mb)}" + (if (st.version.isNotBlank()) " · ${st.version}" else "")
                    } else {
                        if (fa) "نصب نشده" else "Not installed"
                    },
                    color = if (st.installed) GreenOk else Color(0xFF64748B)
                )
                StatusPill(
                    text = if (st.running || st.portOpen) (if (fa) "فعال :${spec.defaultPort}" else "Active :${spec.defaultPort}") else (if (fa) "متوقف" else "Stopped"),
                    color = if (st.running || st.portOpen) TealAccent else AmberWarn
                )
                if (st.execRestrictedByAndroid) {
                    StatusPill(
                        text = if (fa) "محدودیت W^X" else "W^X Locked",
                        color = AmberWarn
                    )
                }
            }
            if (st.installed && st.sha256.isNotBlank()) {
                Text(
                    "SHA-256: ${st.sha256.take(16)}…",
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            if (dlBusy && coreDownloadProgress != null) {
                val (pct, label) = coreDownloadProgress
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    LinearProgressIndicator(
                        progress = { pct.coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text(
                        "${(pct.coerceIn(0f, 1f) * 100).toInt()}% · $label",
                        fontSize = 10.sp,
                        color = CyanAccent,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
            if (spec.id == "psiphon") {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ExtraCoresManager.PSIPHON_COUNTRIES.forEach { (code, lbl) ->
                        FilterChip(
                            selected = psiphonCountry == code,
                            onClick = { psiphonCountry = code },
                            label = { Text(lbl, fontSize = 11.sp) }
                        )
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                if (st.installed) {
                    OutlinedButton(
                        onClick = { onDownload(spec.id) },
                        enabled = busyKey == null,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 6.dp)
                    ) {
                        if (dlBusy) CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                        else Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = GreenOk, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(if (fa) "نصب‌شده · آپدیت" else "Installed · Update", fontSize = 11.sp, color = GreenOk)
                    }
                } else {
                    Button(
                        onClick = { onDownload(spec.id) },
                        enabled = busyKey == null,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 6.dp)
                    ) {
                        if (dlBusy) CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                        else Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(if (fa) "دانلود" else "Download", fontSize = 11.sp)
                    }
                }
                OutlinedButton(
                    onClick = { onPickBinary(spec.id) },
                    modifier = Modifier.weight(0.75f),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) {
                    Icon(Icons.Rounded.UploadFile, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(3.dp))
                    Text(if (fa) "ایمپورت" else "Import", fontSize = 11.sp)
                }
                if (st.installed && !st.fromNativeLib) {
                    IconButton(onClick = { onDelete(spec.id) }) {
                        Icon(Icons.Rounded.Delete, contentDescription = if (fa) "حذف" else "Delete", tint = RedErr, modifier = Modifier.size(18.dp))
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = { if (st.running) onStop(spec.id) else onStart(spec.id, psiphonCountry) },
                    modifier = Modifier.weight(1f),
                    colors = if (st.running) ButtonDefaults.buttonColors(containerColor = RedErr) else ButtonDefaults.buttonColors(),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) {
                    Icon(if (st.running) Icons.Rounded.Stop else Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(3.dp))
                    Text(if (st.running) (if (fa) "توقف" else "Stop") else (if (fa) "اجرا" else "Start"), fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = { onLaunchTermux(spec.id, spec.defaultPort) },
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) {
                    Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(3.dp))
                    Text("Termux", fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = {
                        val cfg = onExportConfig(spec.id).ifBlank { ExtraCoresManager.buildFullTermuxSetupScript(spec.id, spec.defaultPort) }
                        clipboard.setText(AnnotatedString(cfg))
                        onNotify(if (fa) "اسکریپت / کانفیگ ${spec.id} کپی شد" else "Copied ${spec.id} script / config")
                    },
                    modifier = Modifier.weight(0.9f),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(3.dp))
                    Text(if (fa) "کپی" else "Cfg", fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = { onAddBridge("${spec.binName} (:${spec.defaultPort})", if (spec.id == "i2pd") 4447 else spec.defaultPort) },
                    modifier = Modifier.weight(0.85f),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(2.dp))
                    Text(if (fa) "پل" else "Add", fontSize = 11.sp)
                }
            }
            if (spec.id == "psiphon") {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { onProbePsiphon(spec.defaultPort) },
                        enabled = busyKey == null,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 4.dp)
                    ) {
                        Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(if (fa) "تست تونل" else "Test Tunnel", fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = onOpenPsiphonApp,
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 4.dp)
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(3.dp))
                        Text(if (fa) "اپ رسمی سایفون" else "Official App", fontSize = 11.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolCard(title: String, content: @Composable () -> Unit) {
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
private fun StatusChipRow(status: SidecarStatus?, fa: Boolean) {
    val binOk = status?.binaryInstalled == true
    val portOk = status?.portOpen == true
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        StatusPill(
            text = if (binOk) (if (fa) "باینری نصب" else "Binary OK") else (if (fa) "بدون باینری" else "No Binary"),
            color = if (binOk) GreenOk else Color(0xFF64748B)
        )
        StatusPill(
            text = if (portOk) (if (fa) "پورت باز :${status?.port}" else "Port Open :${status?.port}") else (if (fa) "پورت بسته" else "Port Closed"),
            color = if (portOk) TealAccent else AmberWarn
        )
    }
}

@Composable
private fun StatusPill(text: String, color: Color) {
    Surface(shape = RoundedCornerShape(8.dp), color = color.copy(alpha = 0.14f)) {
        Text(text, color = color, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
    }
}

@Composable
private fun SidecarActionRow(
    fa: Boolean,
    running: Boolean,
    onImportBin: () -> Unit,
    onStartStop: () -> Unit,
    onAddBridge: () -> Unit
) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
        OutlinedButton(onClick = onImportBin, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.Rounded.UploadFile, contentDescription = null, modifier = Modifier.size(15.dp))
            Spacer(Modifier.width(3.dp))
            Text(if (fa) "باینری" else "Bin", fontSize = 11.sp)
        }
        Button(
            onClick = onStartStop,
            modifier = Modifier.weight(1f),
            colors = if (running) ButtonDefaults.buttonColors(containerColor = RedErr) else ButtonDefaults.buttonColors(),
            contentPadding = PaddingValues(horizontal = 4.dp)
        ) {
            Icon(if (running) Icons.Rounded.Stop else Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(15.dp))
            Spacer(Modifier.width(3.dp))
            Text(if (running) (if (fa) "توقف" else "Stop") else (if (fa) "اجرا" else "Start"), fontSize = 11.sp)
        }
        OutlinedButton(onClick = onAddBridge, modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(15.dp))
            Spacer(Modifier.width(3.dp))
            Text(if (fa) "افزودن" else "Add", fontSize = 11.sp)
        }
    }
}
