package ir.sayeban.vpn

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.ui.HomeScreen
import ir.sayeban.vpn.ui.LabScreen
import ir.sayeban.vpn.ui.LogsScreen
import ir.sayeban.vpn.ui.MainViewModel
import ir.sayeban.vpn.ui.NodesScreen
import ir.sayeban.vpn.ui.SettingsScreen
import ir.sayeban.vpn.ui.SubscriptionsScreen
import ir.sayeban.vpn.ui.ToolsScreen
import ir.sayeban.vpn.ui.navIcon
import ir.sayeban.vpn.ui.theme.AirAmber
import ir.sayeban.vpn.ui.theme.AirCyan
import ir.sayeban.vpn.ui.theme.AirSlateMuted
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
import ir.sayeban.vpn.tools.CryptoSync
import ir.sayeban.vpn.tools.EncryptedQrTransferDialog
import ir.sayeban.vpn.tools.QrCodeDialog
import ir.sayeban.vpn.ui.theme.SayebanTheme
import ir.sayeban.vpn.vpn.SayebanVpnService
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            val settings by viewModel.settings.collectAsState()
            val nodes by viewModel.nodes.collectAsState()
            val subscriptions by viewModel.subscriptions.collectAsState()
            val tunnel by viewModel.tunnelState.collectAsState()
            val logs by viewModel.logs.collectAsState()
            val toast by viewModel.toast.collectAsState()
            val busyTesting by viewModel.busyTesting.collectAsState()
            val busySubs by viewModel.busySubs.collectAsState()
            val installedApps by viewModel.installedApps.collectAsState()
            val autoBackups by viewModel.autoBackups.collectAsState()

            val toolBusy by viewModel.toolBusy.collectAsState()
            val harvestResult by viewModel.harvestResult.collectAsState()
            val vpnGateRelays by viewModel.vpnGateRelays.collectAsState()
            val riseupResult by viewModel.riseupResult.collectAsState()
            val lastWarp by viewModel.lastWarp.collectAsState()
            val warpScan by viewModel.warpScan.collectAsState()
            val cfIpScan by viewModel.cfIpScan.collectAsState()
            val dpiReport by viewModel.dpiReport.collectAsState()
            val serverlessBundle by viewModel.serverlessBundle.collectAsState()
            val cloudPanelBundle by viewModel.cloudPanelBundle.collectAsState()
            val firefoxLocations by viewModel.firefoxLocations.collectAsState()
            val firefoxStatus by viewModel.firefoxStatus.collectAsState()
            val sidecarStatuses by viewModel.sidecarStatuses.collectAsState()
            val coreStatuses by viewModel.coreStatuses.collectAsState()
            val aceReport by viewModel.aceReport.collectAsState()
            val aiChecks by viewModel.aiChecks.collectAsState()
            val leakReport by viewModel.leakReport.collectAsState()
            val cidrResults by viewModel.cidrResults.collectAsState()
            val ruleConflicts by viewModel.ruleConflicts.collectAsState()
            val lastGistId by viewModel.lastGistId.collectAsState()
            val notifications by viewModel.notifications.collectAsState()
            val usageStats by viewModel.usageStats.collectAsState()
            val coreDownloadProgress by viewModel.coreDownloadProgress.collectAsState()
            val dnsScanResults by viewModel.dnsScanResults.collectAsState()
            val realitySniResults by viewModel.realitySniResults.collectAsState()
            val tlsSanReport by viewModel.tlsSanReport.collectAsState()
            val cdnFrontResults by viewModel.cdnFrontResults.collectAsState()
            val canaryReport by viewModel.canaryReport.collectAsState()
            val rescueReport by viewModel.rescueReport.collectAsState()
            val telegramFoundUris by viewModel.telegramFoundUris.collectAsState()
            val updateCheck by viewModel.updateCheck.collectAsState()
            val speedTestBusy by viewModel.speedTestBusy.collectAsState()
            val speedTestResult by viewModel.speedTestResult.collectAsState()
            val tcpProbeResult by viewModel.tcpProbeResult.collectAsState()
            val benchmarkBusy by viewModel.benchmarkBusy.collectAsState()
            val benchmarkResults by viewModel.benchmarkResults.collectAsState()
            val currentNetworkLabel by viewModel.currentNetworkLabel.collectAsState()

            val fa = settings.language == "fa"
            val layoutDir = if (fa) LayoutDirection.Rtl else LayoutDirection.Ltr
            val snackbarHost = remember { SnackbarHostState() }
            val clipboard = LocalClipboardManager.current
            var currentTab by remember { mutableIntStateOf(0) }
            var serversSubTab by remember { mutableIntStateOf(0) } // 0 = Nodes, 1 = Subs
            var showLogs by remember { mutableStateOf(false) }
            var showNotifications by remember { mutableStateOf(false) }
            var pendingBinaryId by remember { mutableStateOf<String?>(null) }
            var pendingNpvsContent by remember { mutableStateOf<String?>(null) }
            var pendingOvpnContent by remember { mutableStateOf<String?>(null) }
            var qrDialogState by remember { mutableStateOf<Pair<String, String>?>(null) }
            var encryptedQrState by remember { mutableStateOf<Pair<String, List<String>>?>(null) }
            var scannedEncryptedEnvelope by remember { mutableStateOf<String?>(null) }

            val notifLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission()
            ) { /* optional notification permission */ }

            val vpnPermLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.StartActivityForResult()
            ) { result ->
                if (result.resultCode == Activity.RESULT_OK) {
                    viewModel.selectedNode()?.let { node ->
                        SayebanVpnService.start(this@MainActivity, node.id)
                    }
                } else {
                    viewModel.showMessage(
                        if (fa) "مجوز VPN داده نشد" else "VPN permission was denied"
                    )
                }
            }

            val binaryPickerLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.OpenDocument()
            ) { uri ->
                val targetId = pendingBinaryId
                pendingBinaryId = null
                if (uri != null && targetId != null) {
                    viewModel.importSidecarBinary(targetId, uri)
                }
            }

            val backupExportLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.CreateDocument("application/json")
            ) { uri ->
                if (uri != null) {
                    runCatching {
                        contentResolver.openOutputStream(uri)?.use { out ->
                            out.write(viewModel.exportBackupJson().toByteArray(Charsets.UTF_8))
                        }
                    }.onSuccess {
                        viewModel.showMessage(if (fa) "فایل بکاپ ذخیره شد" else "Backup file saved")
                    }.onFailure {
                        viewModel.showMessage(it.message ?: "Save failed")
                    }
                }
            }

            val backupImportLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri != null) {
                    runCatching {
                        contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                    }.onSuccess { text ->
                        if (text.isNotBlank()) viewModel.importBackupJson(text)
                    }.onFailure {
                        viewModel.showMessage(it.message ?: "Read failed")
                    }
                }
            }

            val npvsExportLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.CreateDocument("application/octet-stream")
            ) { uri ->
                val payload = pendingNpvsContent
                pendingNpvsContent = null
                if (uri != null && !payload.isNullOrBlank()) {
                    runCatching {
                        contentResolver.openOutputStream(uri)?.use { out ->
                            out.write(payload.toByteArray(Charsets.UTF_8))
                        }
                    }.onSuccess {
                        viewModel.showMessage(if (fa) "فایل .npvs ذخیره شد" else ".npvs file saved")
                    }.onFailure {
                        viewModel.showMessage(it.message ?: "Save failed")
                    }
                }
            }

            val npvsImportLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri != null) {
                    runCatching {
                        contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                    }.onSuccess { text ->
                        if (text.isNotBlank()) viewModel.importNapsternet(text, "")
                    }.onFailure {
                        viewModel.showMessage(it.message ?: "Read failed")
                    }
                }
            }

            val ovpnExportLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.CreateDocument("application/x-openvpn-profile")
            ) { uri ->
                val payload = pendingOvpnContent
                pendingOvpnContent = null
                if (uri != null && !payload.isNullOrBlank()) {
                    runCatching {
                        contentResolver.openOutputStream(uri)?.use { out ->
                            out.write(payload.toByteArray(Charsets.UTF_8))
                        }
                    }.onSuccess {
                        viewModel.showMessage(if (fa) "فایل .ovpn ذخیره شد" else ".ovpn file saved")
                    }.onFailure {
                        viewModel.showMessage(it.message ?: "Save failed")
                    }
                }
            }

            val saveOvpnFile: (String, String) -> Unit = { filename, content ->
                pendingOvpnContent = content
                val safe = filename.trim().ifBlank { "sayeban-vpn.ovpn" }
                ovpnExportLauncher.launch(if (safe.endsWith(".ovpn", true)) safe else "$safe.ovpn")
            }

            val qrScanLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.StartActivityForResult()
            ) { result ->
                if (result.resultCode == Activity.RESULT_OK) {
                    val scanned = result.data?.getStringExtra("SCAN_RESULT").orEmpty().trim()
                    if (scanned.isNotBlank()) {
                        when {
                            scanned.startsWith(CryptoSync.QR_FRAME_PREFIX) -> {
                                val done = viewModel.handleScannedQrFrame(scanned)
                                if (done != null) scannedEncryptedEnvelope = done
                            }
                            scanned.contains("\"sayeban-e2e-v1\"") -> {
                                scannedEncryptedEnvelope = scanned
                            }
                            else -> viewModel.importFromText(scanned)
                        }
                    }
                }
            }

            val launchQrScanner: () -> Unit = {
                val intent = Intent("com.google.zxing.client.android.SCAN").apply {
                    putExtra("SCAN_MODE", "QR_CODE_MODE")
                }
                try {
                    qrScanLauncher.launch(intent)
                } catch (_: Exception) {
                    viewModel.showMessage(
                        if (fa) "اپلیکیشن اسکنر QR (مثل ZXing) نصب نیست؛ از کلیپ‌بورد ایمپورت کنید."
                        else "No QR scanner app found; paste the link from clipboard."
                    )
                }
            }

            val openVpnSettings: () -> Unit = {
                runCatching {
                    startActivity(Intent(Settings.ACTION_VPN_SETTINGS))
                }.onFailure {
                    viewModel.showMessage(if (fa) "باز کردن تنظیمات VPN سیستم ممکن نشد" else "Unable to open system VPN settings")
                }
            }

            LaunchedEffect(Unit) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }

            LaunchedEffect(toast) {
                val msg = toast ?: return@LaunchedEffect
                snackbarHost.showSnackbar(msg)
                viewModel.clearToast()
            }

            val connectToNode: (String) -> Unit = { nodeId ->
                val prep = VpnService.prepare(this@MainActivity)
                if (prep != null) {
                    viewModel.selectNode(nodeId)
                    vpnPermLauncher.launch(prep)
                } else {
                    viewModel.selectNode(nodeId)
                    SayebanVpnService.start(this@MainActivity, nodeId)
                }
            }

            val toggleConnect: () -> Unit = {
                if (tunnel.phase == TunnelPhase.CONNECTED || tunnel.phase == TunnelPhase.CONNECTING) {
                    SayebanVpnService.stop(this@MainActivity)
                } else {
                    val selected = viewModel.selectedNode()
                    if (selected == null) {
                        viewModel.showMessage(
                            if (fa) "ابتدا یک سرور، ابزار رایگان یا اشتراک اضافه کنید" else "Add a server, free config, or subscription first"
                        )
                        currentTab = 3
                    } else {
                        connectToNode(selected.id)
                    }
                }
            }

            val fastestPingMs = remember(nodes) {
                nodes.mapNotNull { it.pingMs }.filter { it > 0 }.minOrNull()
            }

            val tabLabels = if (fa) {
                listOf("اتصال", "سرورها", "آزمایشگاه", "ابزارها", "تنظیمات")
            } else {
                listOf("Home", "Servers", "Lab", "Tools", "Settings")
            }

            CompositionLocalProvider(LocalLayoutDirection provides layoutDir) {
                SayebanTheme(
                    darkTheme = settings.darkTheme,
                    themeId = settings.themeId,
                    customAccentHex = settings.customAccentHex,
                    cardStyle = settings.cardStyle,
                    cornerStyle = settings.cornerStyle,
                    density = settings.density
                ) {
                    val visualStyle = LocalSayebanStyle.current
                    Scaffold(
                        containerColor = MaterialTheme.colorScheme.background,
                        snackbarHost = { SnackbarHost(snackbarHost) },
                        topBar = {
                            CenterAlignedTopAppBar(
                                title = {
                                    Text(
                                        text = if (showLogs) {
                                            if (fa) "گزارش زنده" else "Live Logs"
                                        } else {
                                            if (fa) "سایه‌بان" else "Sayeban"
                                        },
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 0.2.sp
                                    )
                                },
                                actions = {
                                    Surface(
                                        modifier = Modifier
                                            .padding(end = 6.dp)
                                            .size(38.dp),
                                        shape = CircleShape,
                                        color = if (notifications.isNotEmpty()) {
                                            AirCyan.copy(alpha = 0.16f)
                                        } else {
                                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (visualStyle.isLight) 0.72f else 0.5f)
                                        },
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    ) {
                                        IconButton(onClick = { showNotifications = true }) {
                                            Icon(
                                                imageVector = Icons.Rounded.Notifications,
                                                contentDescription = if (fa) "اعلان‌ها" else "Notifications",
                                                modifier = Modifier.size(19.dp),
                                                tint = if (notifications.isNotEmpty()) AirCyan else AirSlateMuted
                                            )
                                        }
                                    }
                                    Surface(
                                        modifier = Modifier
                                            .padding(end = 10.dp)
                                            .size(38.dp),
                                        shape = CircleShape,
                                        color = if (!showLogs && tunnel.phase == TunnelPhase.ERROR) {
                                            RedErr.copy(alpha = 0.14f)
                                        } else {
                                            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (visualStyle.isLight) 0.72f else 0.5f)
                                        },
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    ) {
                                        IconButton(onClick = { showLogs = !showLogs }) {
                                            Icon(
                                                imageVector = if (showLogs) Icons.Rounded.Close else Icons.Rounded.Terminal,
                                                contentDescription = if (fa) "گزارش‌ها" else "Logs",
                                                modifier = Modifier.size(19.dp),
                                                tint = if (!showLogs && tunnel.phase == TunnelPhase.ERROR) {
                                                    RedErr
                                                } else {
                                                    MaterialTheme.colorScheme.onSurface
                                                }
                                            )
                                        }
                                    }
                                },
                                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                                    containerColor = MaterialTheme.colorScheme.background
                                )
                            )
                        },
                        bottomBar = {
                            if (!showLogs) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Surface(
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(26.dp),
                                        color = MaterialTheme.colorScheme.surface,
                                        tonalElevation = 4.dp,
                                        shadowElevation = if (visualStyle.isLight) 6.dp else 0.dp,
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))
                                    ) {
                                        NavigationBar(
                                            containerColor = Color.Transparent,
                                            tonalElevation = 0.dp
                                        ) {
                                            tabLabels.forEachIndexed { idx, label ->
                                                val selected = currentTab == idx
                                                NavigationBarItem(
                                                    selected = selected,
                                                    onClick = { currentTab = idx },
                                                    icon = {
                                                        Icon(
                                                            navIcon(idx),
                                                            contentDescription = label,
                                                            modifier = Modifier.size(22.dp)
                                                        )
                                                    },
                                                    label = {
                                                        Text(
                                                            label,
                                                            maxLines = 1,
                                                            fontSize = 11.sp,
                                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
                                                        )
                                                    },
                                                    colors = NavigationBarItemDefaults.colors(
                                                        selectedIconColor = if (visualStyle.isAirTheme) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.primary,
                                                        selectedTextColor = if (visualStyle.isAirTheme) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.primary,
                                                        unselectedIconColor = AirSlateMuted,
                                                        unselectedTextColor = AirSlateMuted,
                                                        indicatorColor = if (visualStyle.isAirTheme) AirAmber.copy(alpha = 0.22f) else MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)
                                                    )
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            if (showLogs) {
                                LogsScreen(
                                    logs = logs,
                                    fa = fa,
                                    onClear = { viewModel.clearLogs() },
                                    onBuildSafeDiagnostics = { viewModel.buildSafeDiagnosticReport() },
                                    onNotify = { viewModel.showMessage(it) }
                                )
                            } else {
                                when (currentTab) {
                                    0 -> HomeScreen(
                                        tunnel = tunnel,
                                        selectedNode = viewModel.selectedNode(),
                                        nodeCount = nodes.size,
                                        subCount = subscriptions.size,
                                        fastestPingMs = fastestPingMs,
                                        routingMode = settings.routingMode,
                                        busyTesting = busyTesting,
                                        speedTestBusy = speedTestBusy,
                                        speedTestResult = speedTestResult,
                                        tcpProbeResult = tcpProbeResult,
                                        benchmarkBusy = benchmarkBusy,
                                        benchmarkResults = benchmarkResults,
                                        fa = fa,
                                        onToggleConnect = toggleConnect,
                                        onPingSelected = { viewModel.pingSelected() },
                                        onHttpPing = { viewModel.httpPingSelected() },
                                        onRunSpeedTest = { viewModel.runSpeedTest(useTunnelIfConnected = true) },
                                        onRunTopBenchmark = { viewModel.benchmarkTopNodes(5) },
                                        onSelectFastest = { viewModel.selectFastestServer() },
                                        onImportClipboard = {
                                            val txt = clipboard.getText()?.text.orEmpty()
                                            viewModel.importFromText(txt)
                                        },
                                        onGoNodes = {
                                            serversSubTab = 0
                                            currentTab = 1
                                        },
                                        onGoSubs = {
                                            serversSubTab = 1
                                            currentTab = 1
                                        },
                                        onGoLogs = { showLogs = true },
                                        onApplyScenarioPreset = { viewModel.applyScenarioPreset(it) },
                                        fakeIpEnabled = settings.fakeIpEnabled,
                                        fragmentEnabled = settings.fragmentEnabled,
                                        blockQuic = settings.blockQuic,
                                        geoRulesEnabled = settings.geoRulesEnabled,
                                        srsCachedLabel = if (fa) "قوانین .srs" else ".srs Cache",
                                        onToggleFakeIp = {
                                            viewModel.setFakeIpEnabled(!settings.fakeIpEnabled)
                                            viewModel.showMessage(if (fa) "وضعیت FakeIP تغییر کرد" else "FakeIP toggled")
                                        },
                                        onToggleFragment = {
                                            viewModel.setFragmentEnabled(!settings.fragmentEnabled)
                                            viewModel.showMessage(if (fa) "وضعیت Fragment تغییر کرد" else "Fragment toggled")
                                        },
                                        onToggleBlockQuic = {
                                            viewModel.setBlockQuic(!settings.blockQuic)
                                            viewModel.showMessage(if (fa) "فیلتر QUIC تغییر کرد" else "QUIC block toggled")
                                        },
                                        onRefreshSrs = { viewModel.refreshSrsRules(force = true) },
                                        onNotify = { viewModel.showMessage(it) }
                                    )
                                    1 -> Column {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 16.dp, vertical = 4.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            FilterChip(
                                                selected = serversSubTab == 0,
                                                onClick = { serversSubTab = 0 },
                                                label = { Text(if (fa) "سرورها (${nodes.size})" else "Servers (${nodes.size})") }
                                            )
                                            FilterChip(
                                                selected = serversSubTab == 1,
                                                onClick = { serversSubTab = 1 },
                                                label = { Text(if (fa) "اشتراک‌ها (${subscriptions.size})" else "Subscriptions (${subscriptions.size})") }
                                            )
                                        }
                                        if (serversSubTab == 0) {
                                            NodesScreen(
                                                nodes = nodes,
                                                selectedNodeId = settings.selectedNodeId,
                                                favoriteNodeIds = settings.favoriteNodeIds,
                                                busyTesting = busyTesting,
                                                benchmarkBusy = benchmarkBusy,
                                                fa = fa,
                                                onSelect = { viewModel.selectNode(it) },
                                                onToggleFavorite = { viewModel.toggleFavoriteNode(it) },
                                                onSelectAndConnect = { id ->
                                                    connectToNode(id)
                                                    currentTab = 0
                                                },
                                                onRename = { id, name -> viewModel.renameNode(id, name) },
                                                onUpsertNode = { viewModel.upsertNode(it) },
                                                onDelete = { viewModel.deleteNode(it) },
                                                onRemoveDead = { viewModel.removeDeadNodes() },
                                                onSelectFastest = { viewModel.selectFastestServer() },
                                                onRunTopBenchmark = { viewModel.benchmarkTopNodes(5) },
                                                onPingAll = { viewModel.pingAll() },
                                                onImportText = { viewModel.importFromText(it) },
                                                onExportNodeJson = { viewModel.exportNodeConfigJson(it) },
                                                onShowQr = { title, payload -> qrDialogState = title to payload },
                                                onScanQr = launchQrScanner,
                                                onTrimTop = { viewModel.trimTopNodes(it) },
                                                onSaveOvpnFile = saveOvpnFile,
                                                onShareText = { title, payload -> viewModel.shareText(title, payload) },
                                                onNotify = { viewModel.showMessage(it) }
                                            )
                                        } else {
                                            SubscriptionsScreen(
                                                subscriptions = subscriptions,
                                                busySubs = busySubs,
                                                fa = fa,
                                                onAdd = { n, u -> viewModel.addSubscription(n, u) },
                                                onUpdate = { id, n, u -> viewModel.updateSubscription(id, n, u) },
                                                onRefresh = { viewModel.refreshSubscription(it) },
                                                onRefreshAll = { viewModel.refreshAllSubscriptions() },
                                                onDelete = { viewModel.removeSubscription(it) },
                                                onShowQr = { title, payload -> qrDialogState = title to payload },
                                                onNotify = { viewModel.showMessage(it) }
                                            )
                                        }
                                    }
                                    2 -> LabScreen(
                                        fa = fa,
                                        settings = settings,
                                        selectedNode = viewModel.selectedNode(),
                                        busyKey = toolBusy,
                                        aceReport = aceReport,
                                        aiChecks = aiChecks,
                                        leakReport = leakReport,
                                        cidrResults = cidrResults,
                                        ruleConflicts = ruleConflicts,
                                        usageStats = usageStats,
                                        lastGistId = lastGistId,
                                        onRunAce = { viewModel.runAceAutoPilot() },
                                        onSelectAndConnect = { id ->
                                            connectToNode(id)
                                            currentTab = 0
                                        },
                                        onEnableFragment = {
                                            viewModel.setFragmentEnabled(true)
                                            viewModel.showMessage(if (fa) "TLS Fragment فعال شد" else "TLS Fragment enabled")
                                        },
                                        onRunAi403 = { viewModel.runAi403Check(it) },
                                        onRunLeakAudit = { dom, useProxy -> viewModel.runLeakAudit(dom, useProxy) },
                                        onSweepCidr = { cidr, port, sni -> viewModel.sweepCidr(cidr, port, sni) },
                                        onLintRules = { viewModel.lintRules() },
                                        onAutoFixRules = { viewModel.autoFixRules() },
                                        onSetActiveCore = { viewModel.setActiveCore(it) },
                                        onExportSingBoxJson = { viewModel.exportNodeConfigJson(it) },
                                        onImportNapsternet = { raw, pwd -> viewModel.importNapsternet(raw, pwd) },
                                        onExportEncryptedSync = { viewModel.exportCloudSyncEnvelope(it) },
                                        onImportEncryptedSync = { env, pwd -> viewModel.importCloudSyncEnvelope(env, pwd) },
                                        onPushWebDav = { u, usr, pw, pp -> viewModel.pushWebDavSync(u, usr, pw, pp) },
                                        onPullWebDav = { u, usr, pw, pp -> viewModel.pullWebDavSync(u, usr, pw, pp) },
                                        onPushGist = { tok, gid, pp -> viewModel.pushGistSync(tok, gid, pp) },
                                        onPullGist = { tok, gid, pp -> viewModel.pullGistSync(tok, gid, pp) },
                                        onClearUsage = { viewModel.clearUsageStats() },
                                        onExportNpvtAll = { viewModel.exportNpvtAll() },
                                        onExportNpvsAll = { viewModel.exportNpvsAll(it) },
                                        dnsScanResults = dnsScanResults,
                                        realitySniResults = realitySniResults,
                                        tlsSanReport = tlsSanReport,
                                        cdnFrontResults = cdnFrontResults,
                                        canaryReport = canaryReport,
                                        rescueReport = rescueReport,
                                        telegramFoundUris = telegramFoundUris,
                                        onScanDns = { viewModel.scanDnsResolvers(it) },
                                        onScanRealitySni = { h, p -> viewModel.scanRealitySnis(h, p) },
                                        onApplySni = { viewModel.applySniToSelectedNode(it) },
                                        onInspectTlsSan = { h, p -> viewModel.inspectTlsSans(h, p) },
                                        onScanCdnFront = { viewModel.scanCdnFronting(it) },
                                        onRunCanary = { viewModel.runCanaryRadar() },
                                        onSendSpa = { h, p, sec, tag -> viewModel.sendSpaKnock(h, p, sec, tag) },
                                        onRunRescue = { viewModel.runRescueTest() },
                                        onImportSlipNet = { viewModel.importSlipNetUri(it) },
                                        onFetchTelegram = { viewModel.fetchTelegramDrops(it) },
                                        onExportNpvsFile = { content ->
                                            pendingNpvsContent = content
                                            npvsExportLauncher.launch("sayeban-configs.npvs")
                                        },
                                        onImportNpvsFile = { npvsImportLauncher.launch(arrayOf("*/*")) },
                                        onNotify = { viewModel.showMessage(it) }
                                    )
                                    3 -> ToolsScreen(
                                        fa = fa,
                                        busyKey = toolBusy,
                                        harvestResult = harvestResult,
                                        vpnGateRelays = vpnGateRelays,
                                        riseupResult = riseupResult,
                                        lastWarp = lastWarp,
                                        warpScan = warpScan,
                                        cfIpScan = cfIpScan,
                                        dpiReport = dpiReport,
                                        serverlessBundle = serverlessBundle,
                                        firefoxLocations = firefoxLocations,
                                        firefoxStatus = firefoxStatus,
                                        sidecarStatuses = sidecarStatuses,
                                        coreStatuses = coreStatuses,
                                        onHarvestFree = { lim, skip -> viewModel.harvestFreeConfigs(lim, skip) },
                                        onHarvestProxies = { type, lim, skip -> viewModel.harvestFreeProxies(type, lim, skip) },
                                        onFetchVpnGate = { viewModel.fetchVpnGate() },
                                        onFetchRiseup = { viewModel.fetchRiseup() },
                                        onRegisterWarp = { lic, ep, port -> viewModel.registerWarp(lic, ep, port) },
                                        onScanWarp = { viewModel.scanWarpEndpoints() },
                                        onScanCfIps = { port, custom -> viewModel.scanCleanCloudflareIps(port, custom) },
                                        onImportWgText = { viewModel.importFromText(it) },
                                        onGenerateServerless = { p, h, u, ip, path, add ->
                                            viewModel.generateServerless(p, h, u, ip, path, add)
                                        },
                                        cloudPanelBundle = cloudPanelBundle,
                                        onGenerateCloudPanel = { name, host, ips, pip, theme, vless, trojan, cover, ports, imp, fp, alpn, frag, egress, fh ->
                                            viewModel.generateCloudPanel(name, host, ips, pip, theme, vless, trojan, cover, ports, imp, fp, alpn, frag, egress, fh)
                                        },
                                        onVerifyCloudPanel = { acc, tok -> viewModel.verifyCloudPanel(acc, tok) },
                                        onDeployCloudPanel = { req -> viewModel.deployCloudPanel(req) },
                                        onProbeCloudPanelHealth = { url -> viewModel.probeCloudPanelHealth(url) },
                                        onPushCloudPanelKv = { url, tok, json -> viewModel.pushCloudPanelLiveKv(url, tok, json) },
                                        onProbeDpi = { h, p, s -> viewModel.runDpiProbe(h, p, s) },
                                        onEnableFragment = {
                                            viewModel.setFragmentEnabled(true)
                                            viewModel.showMessage(if (fa) "TLS Fragment فعال شد" else "TLS Fragment enabled")
                                        },
                                        onRefreshSidecars = { t, d, s, n, a, f ->
                                            viewModel.refreshAllSidecars(t, d, s, n, a, f)
                                        },
                                        onPickBinary = { id ->
                                            pendingBinaryId = id
                                            binaryPickerLauncher.launch(arrayOf("*/*"))
                                        },
                                        onStartTor = { sp, cp, br, ex -> viewModel.startTor(sp, cp, br, ex) },
                                        onTorNewIdentity = { cp -> viewModel.torNewIdentity(cp) },
                                        onStartDnstt = { d, pk, r, doh, p -> viewModel.startDnstt(d, pk, r, doh, p) },
                                        onStartSlipstream = { d, r, p -> viewModel.startSlipstream(d, r, p) },
                                        onStartNaive = { u, p -> viewModel.startNaive(u, p) },
                                        onStartAether = { tr, sc, p, nz, tor -> viewModel.startAether(tr, sc, p, nz, tor) },
                                        onStopSidecar = { viewModel.stopSidecar(it) },
                                        onAddLocalSocks = { n, p -> viewModel.addLocalSocksBridgeNode(n, p) },
                                        onAddLocalSocksHost = { n, p, h -> viewModel.addLocalSocksBridgeNode(n, p, h) },
                                        onAddVpnGateRelay = { viewModel.addVpnGateRelay(it) },
                                        onAddAllVpnGate = { viewModel.addAllVpnGateRelays(5) },
                                        onAddRiseupGateway = { viewModel.addRiseupGateway(it) },
                                        onAddAllRiseup = { viewModel.addAllRiseupGateways(8) },
                                        onSaveOvpnFile = saveOvpnFile,
                                        onRefreshFirefox = { dp, tok -> viewModel.refreshFirefox(dp, tok) },
                                        onRefreshFirefoxHost = { dp, tok, h -> viewModel.refreshFirefox(dp, tok, h) },
                                        onFirefoxPower = { dp, on, tok -> viewModel.firefoxPower(dp, on, tok) },
                                        onFirefoxPowerHost = { dp, on, tok, h -> viewModel.firefoxPower(dp, on, tok, h) },
                                        onFirefoxLocation = { dp, code, tok -> viewModel.firefoxSelectLocation(dp, code, tok) },
                                        onFirefoxLocationHost = { dp, code, tok, h -> viewModel.firefoxSelectLocation(dp, code, tok, h) },
                                        onFirefoxDeleteAccount = { dp, id, tok -> viewModel.firefoxDeleteAccount(dp, id, tok) },
                                        onFirefoxDeleteAccountHost = { dp, id, tok, h -> viewModel.firefoxDeleteAccount(dp, id, tok, h) },
                                        onRefreshCores = { viewModel.refreshExtraCores() },
                                        onDownloadCore = { viewModel.downloadExtraCore(it) },
                                        onStartCore = { id, country -> viewModel.startExtraCore(id, country) },
                                        onStopCore = { viewModel.stopExtraCore(it) },
                                        onDeleteCore = { viewModel.deleteExtraCore(it) },
                                        onExportCoreConfig = { viewModel.exportExtraCoreConfig(it) },
                                        onLaunchTermux = { id, port -> viewModel.launchTermuxWithScript(id, port) },
                                        coreDownloadProgress = coreDownloadProgress,
                                        onProbePsiphon = { viewModel.probePsiphonTunnel(it) },
                                        onOpenPsiphonApp = {
                                            if (!viewModel.openOfficialPsiphonApp()) {
                                                viewModel.showMessage(if (fa) "اپلیکیشن رسمی سایفون روی گوشی نصب نیست" else "Official Psiphon app is not installed")
                                            }
                                        },
                                        onNotify = { viewModel.showMessage(it) }
                                    )
                                    else -> SettingsScreen(
                                        settings = settings,
                                        tunnel = tunnel,
                                        installedApps = installedApps,
                                        fa = fa,
                                        onLanguage = { viewModel.setLanguage(it) },
                                        onDarkTheme = { viewModel.setDarkTheme(it) },
                                        onThemePreset = { viewModel.setThemePreset(it) },
                                        onRandomTheme = { viewModel.randomizeTheme() },
                                        onCustomAccentHex = { viewModel.setCustomAccentHex(it) },
                                        onCardStyle = { viewModel.setCardStyle(it) },
                                        onCornerStyle = { viewModel.setCornerStyle(it) },
                                        onDensity = { viewModel.setDensity(it) },
                                        onActiveCore = { viewModel.setActiveCore(it) },
                                        onRoutingMode = { viewModel.setRoutingMode(it) },
                                        onDnsServer = { viewModel.setDnsServer(it) },
                                        onDomesticDns = { viewModel.setDomesticDns(it) },
                                        onBootstrapDns = { viewModel.setBootstrapDns(it) },
                                        onSplitDns = { viewModel.setSplitDns(it) },
                                        onIpv6 = { viewModel.setIpv6(it) },
                                        onMtu = { viewModel.setMtu(it) },
                                        onLocalProxyEnabled = { viewModel.setLocalProxyEnabled(it) },
                                        onMixedPort = { viewModel.setMixedPort(it) },
                                        onFragmentEnabled = { viewModel.setFragmentEnabled(it) },
                                        onAutoBoot = { viewModel.setAutoConnectOnBoot(it) },
                                        onCustomDirectDomains = { viewModel.setCustomDirectDomains(it) },
                                        onCustomProxyDomains = { viewModel.setCustomProxyDomains(it) },
                                        onCustomBlockDomains = { viewModel.setCustomBlockDomains(it) },
                                        onSplitMode = { viewModel.setSplitTunnelMode(it) },
                                        onToggleSplitApp = { viewModel.toggleSplitApp(it) },
                                        onSelectAllUserApps = { viewModel.selectAllUserApps() },
                                        onClearSplitApps = { viewModel.clearSplitApps() },
                                        onLoadApps = { viewModel.loadInstalledApps() },
                                        onExportJson = { viewModel.exportSelectedConfigJson() },
                                        onExportBackupJson = { viewModel.exportBackupJson() },
                                        onImportBackupJson = { viewModel.importBackupJson(it) },
                                        onAutoFailover = { viewModel.setAutoFailoverEnabled(it) },
                                        onAutoSwitchOperatorProfile = { viewModel.setAutoSwitchOperatorProfile(it) },
                                        currentNetworkLabel = currentNetworkLabel,
                                        onSubAutoRefreshHours = { viewModel.setSubAutoRefreshHours(it) },
                                        onDailyQuotaMb = { viewModel.setDailyQuotaMb(it) },
                                        onMonthlyQuotaMb = { viewModel.setMonthlyQuotaMb(it) },
                                        onQuotaAutoDisconnect = { viewModel.setQuotaAutoDisconnect(it) },
                                        onSaveOperatorProfile = { viewModel.saveOperatorProfileForCurrentNetwork() },
                                        onApplyOperatorProfile = { viewModel.applyOperatorProfile(it) },
                                        onDeleteOperatorProfile = { viewModel.deleteOperatorProfile(it) },
                                        onOpenVpnSettings = openVpnSettings,
                                        onExportBackupFile = { backupExportLauncher.launch("sayeban-backup.json") },
                                        onImportBackupFile = { backupImportLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
                                        onCheckUpdates = { viewModel.checkForUpdates() },
                                        onGeoRulesEnabled = { viewModel.setGeoRulesEnabled(it) },
                                        onFakeIpEnabled = { viewModel.setFakeIpEnabled(it) },
                                        srsCacheSummary = viewModel.srsCacheSummary(),
                                        onRefreshSrsRules = { viewModel.refreshSrsRules(force = true) },
                                        onSelectIranBanksPreset = { viewModel.selectIranBanksAndLocalPreset() },
                                        onExportEncryptedSync = { pass -> viewModel.exportEncryptedSync(pass) },
                                        onImportEncryptedSync = { payload, pass -> viewModel.importEncryptedSync(payload, pass) },
                                        onExportEncryptedQrFrames = { pass -> viewModel.exportEncryptedQrFrames(pass) },
                                        onShowEncryptedQr = { env, frames -> encryptedQrState = env to frames },
                                        onScanEncryptedQr = launchQrScanner,
                                        onApplyScenarioPreset = { viewModel.applyScenarioPreset(it) },
                                        onBlockQuic = { viewModel.setBlockQuic(it) },
                                        autoBackups = autoBackups,
                                        onCreateAutoBackup = { viewModel.createAutoBackupSnapshot("manual") },
                                        onRestoreAutoBackup = { viewModel.restoreAutoBackupSnapshot(it) },
                                        onDeleteAutoBackup = { viewModel.deleteAutoBackupSnapshot(it) },
                                        onNotify = { viewModel.showMessage(it) }
                                    )
                                }
                            }
                        }
                    }

                    if (showNotifications) {
                        val fmt = remember { SimpleDateFormat("MM-dd HH:mm", Locale.US) }
                        AlertDialog(
                            onDismissRequest = { showNotifications = false },
                            title = { Text(if (fa) "تاریخچه اعلان‌ها" else "Notification History") },
                            text = {
                                if (notifications.isEmpty()) {
                                    Text(
                                        if (fa) "اعلانی ثبت نشده است." else "No notifications recorded yet.",
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                } else {
                                    Column(
                                        modifier = Modifier
                                            .heightIn(max = 360.dp)
                                            .verticalScroll(rememberScrollState()),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        notifications.take(40).forEach { n ->
                                            val col = when (n.level) {
                                                "ok" -> GreenOk
                                                "error" -> RedErr
                                                "warn" -> AmberWarn
                                                else -> CyanAccent
                                            }
                                            Column {
                                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                    Text(n.title, fontWeight = FontWeight.SemiBold, color = col, fontSize = 13.sp)
                                                    Text(fmt.format(Date(n.timestampMs)), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                                if (n.body.isNotBlank()) {
                                                    Text(n.body, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                }
                                                HorizontalDivider(modifier = Modifier.padding(top = 6.dp), color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                                            }
                                        }
                                    }
                                }
                            },
                            confirmButton = {
                                TextButton(onClick = { showNotifications = false }) {
                                    Text(if (fa) "بستن" else "Close")
                                }
                            },
                            dismissButton = if (notifications.isNotEmpty()) {
                                {
                                    TextButton(onClick = { viewModel.clearNotifications() }) {
                                        Text(if (fa) "پاک کردن همه" else "Clear All", color = RedErr)
                                    }
                                }
                            } else null
                        )
                    }

                    qrDialogState?.let { (qrTitle, qrPayload) ->
                        QrCodeDialog(
                            title = qrTitle,
                            payload = qrPayload,
                            fa = fa,
                            onCopy = {
                                clipboard.setText(AnnotatedString(qrPayload))
                                viewModel.showMessage(if (fa) "لینک کپی شد" else "Link copied")
                            },
                            onDismiss = { qrDialogState = null }
                        )
                    }

                    encryptedQrState?.let { (envelope, frames) ->
                        EncryptedQrTransferDialog(
                            title = if (fa) "انتقال رمزنگاری‌شده با QR" else "Encrypted QR Transfer",
                            frames = frames,
                            fa = fa,
                            onCopyEnvelope = {
                                clipboard.setText(AnnotatedString(envelope))
                                viewModel.showMessage(if (fa) "پشتیبان رمزنگاری‌شده کپی شد" else "Encrypted backup copied")
                            },
                            onDismiss = { encryptedQrState = null }
                        )
                    }

                    scannedEncryptedEnvelope?.let { envelope ->
                        var pass by remember(envelope) { mutableStateOf("") }
                        var errMsg by remember(envelope) { mutableStateOf("") }
                        AlertDialog(
                            onDismissRequest = { scannedEncryptedEnvelope = null },
                            title = { Text(if (fa) "رمزگشایی پشتیبان QR" else "Decrypt QR Backup") },
                            text = {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text(
                                        if (fa) "بسته رمزنگاری‌شده دریافت شد. گذرواژه را برای بازیابی وارد کنید."
                                        else "Encrypted profile received. Enter passphrase to restore.",
                                        fontSize = 12.sp
                                    )
                                    OutlinedTextField(
                                        value = pass,
                                        onValueChange = { pass = it },
                                        singleLine = true,
                                        visualTransformation = PasswordVisualTransformation(),
                                        label = { Text(if (fa) "گذرواژه" else "Passphrase") },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    if (errMsg.isNotBlank()) {
                                        Text(errMsg, fontSize = 11.sp, color = RedErr)
                                    }
                                }
                            },
                            confirmButton = {
                                Button(
                                    enabled = pass.length >= 6,
                                    onClick = {
                                        viewModel.importEncryptedSync(envelope, pass)
                                            .onSuccess {
                                                viewModel.showMessage(if (fa) "پروفایل با موفقیت از QR بازیابی شد" else "Profile restored from QR")
                                                scannedEncryptedEnvelope = null
                                            }
                                            .onFailure {
                                                errMsg = it.message ?: if (fa) "گذرواژه نادرست است" else "Decryption failed"
                                            }
                                    }
                                ) {
                                    Text(if (fa) "بازیابی" else "Restore")
                                }
                            },
                            dismissButton = {
                                TextButton(onClick = {
                                    viewModel.resetQrFrameCollector()
                                    scannedEncryptedEnvelope = null
                                }) {
                                    Text(if (fa) "لغو" else "Cancel")
                                }
                            }
                        )
                    }

                    updateCheck?.let { rel ->
                        AlertDialog(
                            onDismissRequest = { viewModel.clearUpdateCheck() },
                            title = {
                                Text(
                                    if (rel.hasUpdate) {
                                        if (fa) "نسخه جدید موجود است: ${rel.latestVersion}" else "Update Available: ${rel.latestVersion}"
                                    } else {
                                        if (fa) "نسخه شما به‌روز است" else "You Are Up To Date"
                                    }
                                )
                            },
                            text = {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text(
                                        if (fa) "نسخه فعلی: ${rel.currentVersion} · آخرین انتشار: ${rel.latestVersion}"
                                        else "Current: ${rel.currentVersion} · Latest: ${rel.latestVersion}",
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    if (rel.releaseNotes.isNotBlank()) {
                                        Text(rel.releaseNotes.take(400), fontSize = 12.sp)
                                    }
                                    if (rel.error.isNotBlank()) {
                                        Text(rel.error, fontSize = 12.sp, color = RedErr)
                                    }
                                }
                            },
                            confirmButton = {
                                if (rel.hasUpdate && rel.htmlUrl.isNotBlank()) {
                                    TextButton(onClick = {
                                        runCatching {
                                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(rel.htmlUrl)))
                                        }
                                        viewModel.clearUpdateCheck()
                                    }) {
                                        Text(if (fa) "باز کردن GitHub" else "Open Release")
                                    }
                                } else {
                                    TextButton(onClick = { viewModel.clearUpdateCheck() }) {
                                        Text(if (fa) "تأیید" else "OK")
                                    }
                                }
                            },
                            dismissButton = if (rel.hasUpdate) {
                                {
                                    TextButton(onClick = { viewModel.clearUpdateCheck() }) {
                                        Text(if (fa) "بعداً" else "Later")
                                    }
                                }
                            } else null
                        )
                    }
                }
            }
        }
    }
}
