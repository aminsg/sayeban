package ir.sayeban.vpn

import android.Manifest
import android.app.Activity
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.ui.HomeScreen
import ir.sayeban.vpn.ui.MainViewModel
import ir.sayeban.vpn.ui.NodesScreen
import ir.sayeban.vpn.ui.SettingsScreen
import ir.sayeban.vpn.ui.SubscriptionsScreen
import ir.sayeban.vpn.ui.navIcon
import ir.sayeban.vpn.ui.theme.SayebanTheme
import ir.sayeban.vpn.vpn.SayebanVpnService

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
            val toast by viewModel.toast.collectAsState()
            val busyTesting by viewModel.busyTesting.collectAsState()
            val busySubs by viewModel.busySubs.collectAsState()
            val installedApps by viewModel.installedApps.collectAsState()

            val fa = settings.language == "fa"
            val layoutDir = if (fa) LayoutDirection.Rtl else LayoutDirection.Ltr
            val snackbarHost = remember { SnackbarHostState() }
            val clipboard = LocalClipboardManager.current
            var currentTab by remember { mutableIntStateOf(0) }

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

            val toggleConnect: () -> Unit = {
                if (tunnel.phase == TunnelPhase.CONNECTED || tunnel.phase == TunnelPhase.CONNECTING) {
                    SayebanVpnService.stop(this@MainActivity)
                } else {
                    val selected = viewModel.selectedNode()
                    if (selected == null) {
                        currentTab = 1
                    } else {
                        val prep = VpnService.prepare(this@MainActivity)
                        if (prep != null) {
                            vpnPermLauncher.launch(prep)
                        } else {
                            SayebanVpnService.start(this@MainActivity, selected.id)
                        }
                    }
                }
            }

            val tabLabels = if (fa) {
                listOf("اتصال", "سرورها", "اشتراک‌ها", "تنظیمات")
            } else {
                listOf("Home", "Servers", "Subs", "Settings")
            }

            CompositionLocalProvider(LocalLayoutDirection provides layoutDir) {
                SayebanTheme(darkTheme = settings.darkTheme) {
                    Scaffold(
                        containerColor = MaterialTheme.colorScheme.background,
                        snackbarHost = { SnackbarHost(snackbarHost) },
                        topBar = {
                            CenterAlignedTopAppBar(
                                title = {
                                    Text(
                                        text = if (fa) "سایه‌بان" else "Sayeban",
                                        fontWeight = FontWeight.Bold
                                    )
                                },
                                colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
                                    containerColor = MaterialTheme.colorScheme.background
                                )
                            )
                        },
                        bottomBar = {
                            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                                tabLabels.forEachIndexed { idx, label ->
                                    NavigationBarItem(
                                        selected = currentTab == idx,
                                        onClick = { currentTab = idx },
                                        icon = { Icon(navIcon(idx), contentDescription = label) },
                                        label = { Text(label, maxLines = 1) }
                                    )
                                }
                            }
                        }
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            when (currentTab) {
                                0 -> HomeScreen(
                                    tunnel = tunnel,
                                    selectedNode = viewModel.selectedNode(),
                                    nodeCount = nodes.size,
                                    fa = fa,
                                    onToggleConnect = toggleConnect,
                                    onPingSelected = { viewModel.pingSelected() },
                                    onImportClipboard = {
                                        val txt = clipboard.getText()?.text.orEmpty()
                                        viewModel.importFromText(txt)
                                    },
                                    onGoNodes = { currentTab = 1 },
                                    onGoSubs = { currentTab = 2 }
                                )
                                1 -> NodesScreen(
                                    nodes = nodes,
                                    selectedNodeId = settings.selectedNodeId,
                                    busyTesting = busyTesting,
                                    fa = fa,
                                    onSelect = { viewModel.selectNode(it) },
                                    onDelete = { viewModel.deleteNode(it) },
                                    onPingAll = { viewModel.pingAll() },
                                    onImportText = { viewModel.importFromText(it) }
                                )
                                2 -> SubscriptionsScreen(
                                    subscriptions = subscriptions,
                                    busySubs = busySubs,
                                    fa = fa,
                                    onAdd = { n, u -> viewModel.addSubscription(n, u) },
                                    onRefresh = { viewModel.refreshSubscription(it) },
                                    onRefreshAll = { viewModel.refreshAllSubscriptions() },
                                    onDelete = { viewModel.removeSubscription(it) }
                                )
                                else -> SettingsScreen(
                                    settings = settings,
                                    tunnel = tunnel,
                                    installedApps = installedApps,
                                    fa = fa,
                                    onLanguage = { viewModel.setLanguage(it) },
                                    onDarkTheme = { viewModel.setDarkTheme(it) },
                                    onRoutingMode = { viewModel.setRoutingMode(it) },
                                    onDnsServer = { viewModel.setDnsServer(it) },
                                    onIpv6 = { viewModel.setIpv6(it) },
                                    onAutoBoot = { viewModel.setAutoConnectOnBoot(it) },
                                    onSplitMode = { viewModel.setSplitTunnelMode(it) },
                                    onToggleSplitApp = { viewModel.toggleSplitApp(it) },
                                    onLoadApps = { viewModel.loadInstalledApps() },
                                    onExportJson = { viewModel.exportSelectedConfigJson() }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
