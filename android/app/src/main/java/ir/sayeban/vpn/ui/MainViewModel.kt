package ir.sayeban.vpn.ui

import android.app.Application
import android.content.pm.ApplicationInfo
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.config.SingBoxConfigBuilder
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.data.SubscriptionFetcher
import ir.sayeban.vpn.model.DailyUsageStat
import ir.sayeban.vpn.model.EngineCore
import ir.sayeban.vpn.model.InstalledAppInfo
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.NotificationEntry
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitDnsConfig
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.model.TunnelState
import ir.sayeban.vpn.parser.UriParser
import ir.sayeban.vpn.tools.AceAndDiagnostics
import ir.sayeban.vpn.tools.AceAutoPilotReport
import ir.sayeban.vpn.tools.AiServiceCheckResult
import ir.sayeban.vpn.tools.CidrSweepItem
import ir.sayeban.vpn.tools.ConfigLabTools
import ir.sayeban.vpn.tools.CoreBinaryStatus
import ir.sayeban.vpn.tools.DpiAndStegoTools
import ir.sayeban.vpn.tools.DpiProfileReport
import ir.sayeban.vpn.tools.EndpointScanResult
import ir.sayeban.vpn.tools.ExtraCoresManager
import ir.sayeban.vpn.tools.FirefoxCoreStatus
import ir.sayeban.vpn.tools.FirefoxLocation
import ir.sayeban.vpn.tools.FreeConfigHarvester
import ir.sayeban.vpn.tools.HarvestResult
import ir.sayeban.vpn.tools.LeakAndQuicReport
import ir.sayeban.vpn.tools.RiseupResult
import ir.sayeban.vpn.tools.RuleConflictItem
import ir.sayeban.vpn.tools.ServerlessBundle
import ir.sayeban.vpn.tools.SidecarStatus
import ir.sayeban.vpn.tools.SidecarTools
import ir.sayeban.vpn.tools.SyncAndStats
import ir.sayeban.vpn.tools.VpnGateRelay
import ir.sayeban.vpn.tools.WarpAccount
import ir.sayeban.vpn.tools.WarpTools
import ir.sayeban.vpn.ui.theme.SAYEBAN_THEME_PRESETS
import ir.sayeban.vpn.vpn.SayebanVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val appCtx get() = getApplication<Application>()
    private val store = (application as SayebanApp).store

    val nodes: StateFlow<List<NodeItem>> = store.nodes
    val subscriptions: StateFlow<List<SubscriptionItem>> = store.subscriptions
    val settings: StateFlow<SayebanSettings> = store.settings
    val tunnelState: StateFlow<TunnelState> = SayebanVpnService.state
    val logs: StateFlow<List<String>> = SayebanVpnService.logs

    private val _toast = MutableStateFlow<String?>(null)
    val toast: StateFlow<String?> = _toast.asStateFlow()

    private val _busyTesting = MutableStateFlow(false)
    val busyTesting: StateFlow<Boolean> = _busyTesting.asStateFlow()

    private val _busySubs = MutableStateFlow(false)
    val busySubs: StateFlow<Boolean> = _busySubs.asStateFlow()

    private val _installedApps = MutableStateFlow<List<InstalledAppInfo>>(emptyList())
    val installedApps: StateFlow<List<InstalledAppInfo>> = _installedApps.asStateFlow()

    // --- Desktop-parity Tools State ---
    private val _toolBusy = MutableStateFlow<String?>(null)
    val toolBusy: StateFlow<String?> = _toolBusy.asStateFlow()

    private val _harvestResult = MutableStateFlow<HarvestResult?>(null)
    val harvestResult: StateFlow<HarvestResult?> = _harvestResult.asStateFlow()

    private val _vpnGateRelays = MutableStateFlow<List<VpnGateRelay>>(emptyList())
    val vpnGateRelays: StateFlow<List<VpnGateRelay>> = _vpnGateRelays.asStateFlow()

    private val _riseupResult = MutableStateFlow<RiseupResult?>(null)
    val riseupResult: StateFlow<RiseupResult?> = _riseupResult.asStateFlow()

    private val _lastWarp = MutableStateFlow<WarpAccount?>(null)
    val lastWarp: StateFlow<WarpAccount?> = _lastWarp.asStateFlow()

    private val _warpScan = MutableStateFlow<List<EndpointScanResult>>(emptyList())
    val warpScan: StateFlow<List<EndpointScanResult>> = _warpScan.asStateFlow()

    private val _cfIpScan = MutableStateFlow<List<EndpointScanResult>>(emptyList())
    val cfIpScan: StateFlow<List<EndpointScanResult>> = _cfIpScan.asStateFlow()

    private val _dpiReport = MutableStateFlow<DpiProfileReport?>(null)
    val dpiReport: StateFlow<DpiProfileReport?> = _dpiReport.asStateFlow()

    private val _serverlessBundle = MutableStateFlow<ServerlessBundle?>(null)
    val serverlessBundle: StateFlow<ServerlessBundle?> = _serverlessBundle.asStateFlow()

    private val _firefoxLocations = MutableStateFlow<List<FirefoxLocation>>(SidecarTools.BUILTIN_FIREFOX_LOCATIONS)
    val firefoxLocations: StateFlow<List<FirefoxLocation>> = _firefoxLocations.asStateFlow()

    private val _firefoxStatus = MutableStateFlow(FirefoxCoreStatus(reachable = false))
    val firefoxStatus: StateFlow<FirefoxCoreStatus> = _firefoxStatus.asStateFlow()

    private val _sidecarStatuses = MutableStateFlow<Map<String, SidecarStatus>>(emptyMap())
    val sidecarStatuses: StateFlow<Map<String, SidecarStatus>> = _sidecarStatuses.asStateFlow()

    // --- Lab / Extra Cores / Sync / Stats State ---
    private val _coreStatuses = MutableStateFlow<List<CoreBinaryStatus>>(emptyList())
    val coreStatuses: StateFlow<List<CoreBinaryStatus>> = _coreStatuses.asStateFlow()

    private val _aceReport = MutableStateFlow<AceAutoPilotReport?>(null)
    val aceReport: StateFlow<AceAutoPilotReport?> = _aceReport.asStateFlow()

    private val _aiChecks = MutableStateFlow<List<AiServiceCheckResult>>(emptyList())
    val aiChecks: StateFlow<List<AiServiceCheckResult>> = _aiChecks.asStateFlow()

    private val _leakReport = MutableStateFlow<LeakAndQuicReport?>(null)
    val leakReport: StateFlow<LeakAndQuicReport?> = _leakReport.asStateFlow()

    private val _cidrResults = MutableStateFlow<List<CidrSweepItem>>(emptyList())
    val cidrResults: StateFlow<List<CidrSweepItem>> = _cidrResults.asStateFlow()

    private val _ruleConflicts = MutableStateFlow<List<RuleConflictItem>>(emptyList())
    val ruleConflicts: StateFlow<List<RuleConflictItem>> = _ruleConflicts.asStateFlow()

    private val _lastGistId = MutableStateFlow("")
    val lastGistId: StateFlow<String> = _lastGistId.asStateFlow()

    val notifications: StateFlow<List<NotificationEntry>> = SyncAndStats.notifications
    val usageStats: StateFlow<List<DailyUsageStat>> = SyncAndStats.usageStats

    init {
        SyncAndStats.ensureLoaded(appCtx)
        refreshExtraCores()
    }

    private fun isFa(): Boolean = settings.value.language == "fa"

    fun showMessage(msg: String) {
        _toast.value = msg
    }

    fun clearToast() {
        _toast.value = null
    }

    fun clearLogs() {
        SayebanVpnService.clearLogs()
        _toast.value = if (isFa()) "گزارش‌ها پاک شد" else "Logs cleared"
    }

    fun selectNode(id: String) {
        store.updateSettings { it.copy(selectedNodeId = id) }
    }

    fun renameNode(id: String, newName: String) {
        if (store.renameNode(id, newName)) {
            _toast.value = if (isFa()) "نام سرور ذخیره شد" else "Server renamed"
        }
    }

    fun upsertNode(node: NodeItem) {
        store.upsertNode(node)
        _toast.value = if (isFa()) "تنظیمات سرور ذخیره شد" else "Server saved"
    }

    fun deleteNode(id: String) {
        store.removeNode(id)
        _toast.value = if (isFa()) "سرور حذف شد" else "Server removed"
    }

    fun removeDeadNodes() {
        val removed = store.removeDeadNodes()
        _toast.value = if (removed > 0) {
            if (isFa()) "$removed سرور ناموفق حذف شد" else "Removed $removed unreachable server(s)"
        } else {
            if (isFa()) "سرور ناموفقی برای حذف وجود ندارد" else "No unreachable servers to remove"
        }
    }

    fun selectFastestServer() {
        val list = nodes.value
        if (list.isEmpty()) {
            _toast.value = if (isFa()) "ابتدا یک سرور یا اشتراک اضافه کنید" else "Add a server or subscription first"
            return
        }
        val bestTested = list.filter { it.pingMs != null && it.pingMs > 0 }.minByOrNull { it.pingMs!! }
        if (bestTested != null) {
            store.updateSettings { it.copy(selectedNodeId = bestTested.id) }
            _toast.value = if (isFa()) {
                "سریع‌ترین سرور انتخاب شد: ${bestTested.name} (${bestTested.pingMs}ms)"
            } else {
                "Selected fastest: ${bestTested.name} (${bestTested.pingMs}ms)"
            }
            return
        }
        if (_busyTesting.value) return
        _busyTesting.value = true
        viewModelScope.launch {
            LatencyTester.testAll(list) { id, ms ->
                store.updateNodePing(id, ms ?: -1)
            }
            store.sortNodesByPing()
            _busyTesting.value = false
            val winner = store.nodes.value.firstOrNull { it.pingMs != null && it.pingMs > 0 }
            if (winner != null) {
                store.updateSettings { it.copy(selectedNodeId = winner.id) }
                _toast.value = if (isFa()) {
                    "بهترین سرور: ${winner.name} (${winner.pingMs}ms)"
                } else {
                    "Best server: ${winner.name} (${winner.pingMs}ms)"
                }
            } else {
                _toast.value = if (isFa()) "هیچ سروری پاسخ نداد" else "No servers responded"
            }
        }
    }

    fun importFromText(raw: String): Int {
        if (raw.isBlank()) {
            _toast.value = if (isFa()) "کلیپ‌بورد یا متن ورودی خالی است" else "Clipboard or input is empty"
            return 0
        }
        val parsed = UriParser.parseBatch(raw)
        if (parsed.isEmpty()) {
            _toast.value = if (isFa()) "هیچ کانفیگ معتبری شناسایی نشد" else "No valid configs found"
            return 0
        }
        val added = store.addNodes(parsed)
        _toast.value = if (isFa()) {
            "$added سرور اضافه شد"
        } else {
            "Imported $added server(s)"
        }
        return added
    }

    fun pingAll() {
        if (_busyTesting.value) return
        val list = nodes.value
        if (list.isEmpty()) return
        _busyTesting.value = true
        viewModelScope.launch {
            LatencyTester.testAll(list) { id, ms ->
                store.updateNodePing(id, ms ?: -1)
            }
            store.sortNodesByPing()
            _busyTesting.value = false
            val aliveCount = store.nodes.value.count { it.pingMs != null && it.pingMs > 0 }
            _toast.value = if (isFa()) {
                "تست پینگ تمام شد ($aliveCount سرور سالم)"
            } else {
                "Ping test complete ($aliveCount online)"
            }
        }
    }

    fun pingSelected() {
        val node = store.selectedNode() ?: return
        viewModelScope.launch {
            val ms = LatencyTester.tcpPing(node.server, node.port)
            store.updateNodePing(node.id, ms ?: -1)
            store.persistNow()
            _toast.value = if (ms != null) {
                if (isFa()) "پینگ ${node.name}: ${ms}ms" else "${node.name}: ${ms}ms"
            } else {
                if (isFa()) "سرور پاسخ نداد (Timeout)" else "Server timed out"
            }
        }
    }

    fun addSubscription(name: String, url: String) {
        val cleanUrl = url.trim()
        if (cleanUrl.isEmpty()) return
        val sub = SubscriptionItem(
            name = name.trim().ifBlank { "Subscription" },
            url = cleanUrl
        )
        store.upsertSubscription(sub)
        refreshSubscription(sub)
    }

    fun updateSubscription(id: String, name: String, url: String) {
        val updated = store.updateSubscription(id, name, url) ?: return
        refreshSubscription(updated)
    }

    fun refreshSubscription(sub: SubscriptionItem) {
        if (_busySubs.value) return
        _busySubs.value = true
        viewModelScope.launch {
            val result = SubscriptionFetcher.fetch(sub)
            store.upsertSubscription(result.updatedSub)
            if (result.error == null && result.nodes.isNotEmpty()) {
                store.addNodes(result.nodes, replaceSubId = sub.id)
                _toast.value = if (isFa()) {
                    "${result.nodes.size} سرور از «${sub.name}» دریافت شد"
                } else {
                    "Loaded ${result.nodes.size} nodes from ${sub.name}"
                }
            } else {
                _toast.value = if (isFa()) {
                    "خطای دریافت اشتراک: ${result.error ?: "خالی"}"
                } else {
                    "Subscription error: ${result.error ?: "Empty"}"
                }
            }
            _busySubs.value = false
        }
    }

    fun refreshAllSubscriptions() {
        val all = subscriptions.value
        if (all.isEmpty() || _busySubs.value) return
        _busySubs.value = true
        viewModelScope.launch {
            var total = 0
            for (sub in all) {
                val res = SubscriptionFetcher.fetch(sub)
                store.upsertSubscription(res.updatedSub)
                if (res.error == null && res.nodes.isNotEmpty()) {
                    store.addNodes(res.nodes, replaceSubId = sub.id)
                    total += res.nodes.size
                }
            }
            _busySubs.value = false
            _toast.value = if (isFa()) {
                "به‌روزرسانی کامل شد ($total سرور)"
            } else {
                "Updated all subscriptions ($total nodes)"
            }
        }
    }

    fun removeSubscription(id: String) {
        store.removeSubscription(id, deleteNodes = true)
        _toast.value = if (isFa()) "اشتراک حذف شد" else "Subscription removed"
    }

    // --- Tools Actions ---

    fun harvestFreeConfigs(limit: Int, skipProbe: Boolean) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "free"
        viewModelScope.launch {
            val keys = nodes.value.map { "${it.protocol.name}:${it.server}:${it.port}:${it.uuid}:${it.password}" }.toSet()
            val res = FreeConfigHarvester.harvestFreeConfigs(keys, limit = limit, allowUnprobedFallback = skipProbe)
            _harvestResult.value = res
            val added = if (res.nodes.isNotEmpty()) store.addNodes(res.nodes) else 0
            _toolBusy.value = null
            _toast.value = if (added > 0) {
                if (isFa()) "$added سرور رایگان اضافه شد" else "Added $added free server(s)"
            } else {
                if (isFa()) res.hintFa else res.hintEn
            }
        }
    }

    fun harvestFreeProxies(typeFilter: String, limit: Int, skipProbe: Boolean) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "proxies"
        viewModelScope.launch {
            val res = FreeConfigHarvester.harvestFreeProxies(typeFilter, limit, skipProbe)
            _harvestResult.value = res
            val added = if (res.nodes.isNotEmpty()) store.addNodes(res.nodes) else 0
            _toolBusy.value = null
            _toast.value = if (added > 0) {
                if (isFa()) "$added پروکسی رایگان اضافه شد" else "Added $added free proxy node(s)"
            } else {
                if (isFa()) res.hintFa else res.hintEn
            }
        }
    }

    fun fetchVpnGate() {
        if (_toolBusy.value != null) return
        _toolBusy.value = "vpngate"
        viewModelScope.launch {
            val res = FreeConfigHarvester.fetchVpnGateRelays(limit = 12)
            _toolBusy.value = null
            res.onSuccess {
                _vpnGateRelays.value = it
                _toast.value = if (isFa()) "${it.size} سرور VPNGate دریافت شد" else "Loaded ${it.size} VPNGate relays"
            }.onFailure {
                _toast.value = it.message ?: "VPNGate error"
            }
        }
    }

    fun fetchRiseup() {
        if (_toolBusy.value != null) return
        _toolBusy.value = "riseup"
        viewModelScope.launch {
            val res = FreeConfigHarvester.fetchRiseupGateways()
            _riseupResult.value = res
            _toolBusy.value = null
            _toast.value = if (res.gateways.isNotEmpty()) {
                if (isFa()) "${res.gateways.size} دروازه RiseupVPN دریافت شد" else "Loaded ${res.gateways.size} Riseup gateways"
            } else {
                res.error.ifBlank { if (isFa()) "خطای دریافت Riseup" else "Riseup fetch failed" }
            }
        }
    }

    fun registerWarp(licenseKey: String, endpoint: String, port: Int) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "warp"
        viewModelScope.launch {
            val res = WarpTools.registerWarp(licenseKey, endpoint, port)
            _toolBusy.value = null
            res.onSuccess { acc ->
                _lastWarp.value = acc
                val node = acc.toNode(if (acc.warpPlus) "Cloudflare WARP+ (${acc.endpoint})" else "Cloudflare WARP (${acc.endpoint})")
                store.addNodes(listOf(node))
                store.updateSettings { it.copy(selectedNodeId = node.id) }
                SayebanVpnService.appendLog("INFO: Registered Cloudflare WARP account ${acc.accountId} -> ${acc.endpoint}:${acc.port}")
                _toast.value = if (isFa()) "حساب WARP ساخته و به سرورها اضافه شد" else "WARP registered & added to Servers"
            }.onFailure { err ->
                SayebanVpnService.appendLog("ERROR: WARP registration failed: ${err.message}")
                _toast.value = err.message ?: "WARP error"
            }
        }
    }

    fun scanWarpEndpoints() {
        if (_toolBusy.value != null) return
        _toolBusy.value = "warpscan"
        viewModelScope.launch {
            _warpScan.value = WarpTools.scanWarpEndpoints()
            _toolBusy.value = null
            val ok = _warpScan.value.count { it.ok }
            _toast.value = if (isFa()) "اسکن WARP تمام شد ($ok در دسترس)" else "WARP scan done ($ok reachable)"
        }
    }

    fun scanCleanCloudflareIps(port: Int, customText: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "cfscan"
        viewModelScope.launch {
            val extra = customText.split(',', '\n', ' ').map { it.trim() }.filter { it.isNotEmpty() }
            _cfIpScan.value = WarpTools.scanCleanCloudflareIps(port, extra)
            _toolBusy.value = null
            val ok = _cfIpScan.value.count { it.ok }
            _toast.value = if (isFa()) "اسکن IP کلودفلیر تمام شد ($ok سالم)" else "Clean IP scan done ($ok online)"
        }
    }

    fun generateServerless(provider: String, host: String, uuid: String, cleanIp: String, wsPath: String, addNode: Boolean) {
        val bundle = WarpTools.generateServerlessBundle(provider, host, uuid, cleanIp, wsPath)
        _serverlessBundle.value = bundle
        if (addNode && bundle.node != null) {
            store.addNodes(listOf(bundle.node))
            store.updateSettings { it.copy(selectedNodeId = bundle.node.id) }
            _toast.value = if (isFa()) "اسکریپت ساخته و سرور اضافه شد" else "Script generated & node added"
        } else {
            _toast.value = if (isFa()) "اسکریپت تولید شد" else "Script generated"
        }
    }

    fun runDpiProbe(host: String, port: Int, sni: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "dpi"
        viewModelScope.launch {
            _dpiReport.value = DpiAndStegoTools.probeDpiProfile(host, port, sni)
            _toolBusy.value = null
            val rep = _dpiReport.value
            if (rep != null) {
                SayebanVpnService.appendLog("INFO: DPI probe ${rep.host}:${rep.port} (${rep.sni}) -> ${rep.dpiType}")
                _toast.value = if (isFa()) "تحلیل DPI پایان یافت: ${rep.dpiType}" else "DPI probe done: ${rep.dpiType}"
            }
        }
    }

    fun refreshAllSidecars(
        torPort: Int = 9050,
        dnsttPort: Int = 1088,
        slipPort: Int = 1089,
        naivePort: Int = 1090,
        aetherPort: Int = 1819,
        ffProxyPort: Int = 10810
    ) {
        viewModelScope.launch {
            val map = mapOf(
                "tor" to SidecarTools.probeStatus(appCtx, "tor", torPort),
                "dnstt" to SidecarTools.probeStatus(appCtx, "dnstt", dnsttPort),
                "slipstream" to SidecarTools.probeStatus(appCtx, "slipstream", slipPort),
                "naive" to SidecarTools.probeStatus(appCtx, "naive", naivePort),
                "aether" to SidecarTools.probeStatus(appCtx, "aether", aetherPort),
                "firefox" to SidecarTools.probeStatus(appCtx, "firefox", ffProxyPort)
            )
            _sidecarStatuses.value = map
        }
    }

    fun importSidecarBinary(id: String, uri: Uri) {
        viewModelScope.launch(Dispatchers.IO) {
            val extraSpec = ExtraCoresManager.CATALOG.firstOrNull { it.id == id }
            val res = if (extraSpec != null) {
                runCatching {
                    val dest = ExtraCoresManager.binaryFile(appCtx, id)
                    appCtx.contentResolver.openInputStream(uri)?.use { input ->
                        dest.outputStream().use { out -> input.copyTo(out) }
                    } ?: error("Cannot open selected file")
                    dest.setExecutable(true, true)
                    dest.absolutePath
                }
            } else {
                SidecarTools.importBinary(appCtx, id, uri)
            }
            withContext(Dispatchers.Main) {
                res.onSuccess {
                    _toast.value = if (isFa()) "باینری $id نصب شد" else "Imported $id binary"
                    refreshAllSidecars()
                    refreshExtraCores()
                }.onFailure {
                    _toast.value = it.message ?: "Import failed"
                }
            }
        }
    }

    fun startTor(socksPort: Int, controlPort: Int, bridges: String, exitCountry: String) {
        viewModelScope.launch(Dispatchers.IO) {
            val res = SidecarTools.startTor(appCtx, socksPort, controlPort, bridges, exitCountry)
            withContext(Dispatchers.Main) {
                res.onSuccess {
                    _toast.value = if (isFa()) "Tor اجرا شد (گزارش زنده را ببینید)" else "Tor started (check Logs)"
                    refreshAllSidecars(torPort = socksPort)
                }.onFailure {
                    _toast.value = it.message ?: "Tor error"
                }
            }
        }
    }

    fun torNewIdentity(controlPort: Int) {
        viewModelScope.launch {
            SidecarTools.torNewIdentity(controlPort)
                .onSuccess { _toast.value = if (isFa()) "هویت جدید Tor فعال شد" else "New Tor circuit requested" }
                .onFailure { _toast.value = it.message ?: "ControlPort error" }
        }
    }

    fun startDnstt(domain: String, pubkey: String, resolver: String, dohUrl: String, listenPort: Int) {
        viewModelScope.launch {
            SidecarTools.startDnstt(appCtx, domain, pubkey, resolver, dohUrl, listenPort)
                .onSuccess {
                    _toast.value = if (isFa()) "DNSTT/NoizDNS اجرا شد" else "DNSTT started"
                    refreshAllSidecars(dnsttPort = listenPort)
                }.onFailure { _toast.value = it.message ?: "DNSTT error" }
        }
    }

    fun startSlipstream(domain: String, resolver: String, listenPort: Int) {
        viewModelScope.launch {
            SidecarTools.startSlipstream(appCtx, domain, resolver, listenPort)
                .onSuccess {
                    _toast.value = if (isFa()) "Slipstream اجرا شد" else "Slipstream started"
                    refreshAllSidecars(slipPort = listenPort)
                }.onFailure { _toast.value = it.message ?: "Slipstream error" }
        }
    }

    fun startNaive(proxyUrl: String, listenPort: Int) {
        viewModelScope.launch {
            SidecarTools.startNaive(appCtx, proxyUrl, listenPort)
                .onSuccess {
                    _toast.value = if (isFa()) "NaiveProxy اجرا شد" else "NaiveProxy started"
                    refreshAllSidecars(naivePort = listenPort)
                }.onFailure { _toast.value = it.message ?: "NaiveProxy error" }
        }
    }

    fun startAether(transport: String, scanMode: String, port: Int, noize: Boolean, torInside: Boolean) {
        viewModelScope.launch {
            SidecarTools.startAether(appCtx, transport, scanMode, port, noize, torInside)
                .onSuccess {
                    _toast.value = if (isFa()) "Aether اجرا شد" else "Aether started"
                    refreshAllSidecars(aetherPort = port)
                }.onFailure { _toast.value = it.message ?: "Aether error" }
        }
    }

    fun stopSidecar(id: String) {
        SidecarTools.stopSidecar(id)
        _toast.value = if (isFa()) "$id متوقف شد" else "Stopped $id"
        refreshAllSidecars()
    }

    fun addLocalSocksBridgeNode(name: String, port: Int) {
        val node = SidecarTools.buildLocalSocksNode(name, port)
        store.addNodes(listOf(node))
        store.updateSettings { it.copy(selectedNodeId = node.id) }
        _toast.value = if (isFa()) "سرور محلی «$name» اضافه و انتخاب شد" else "Added local node $name"
    }

    fun refreshFirefox(dashboardPort: Int, localToken: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "firefox"
        viewModelScope.launch {
            _firefoxStatus.value = SidecarTools.fetchFirefoxCoreStatus(dashboardPort, localToken)
            _firefoxLocations.value = SidecarTools.fetchFirefoxLocations(dashboardPort, localToken)
            _toolBusy.value = null
            _toast.value = if (_firefoxStatus.value.reachable) {
                if (isFa()) "متصل به هسته محلی Firefox VPN" else "Connected to local Firefox VPN core"
            } else {
                if (isFa()) "فهرست سرورهای موزیلا بارگذاری شد (هسته محلی آفلاین)" else "Loaded Mozilla locations (local core offline)"
            }
        }
    }

    fun firefoxPower(dashboardPort: Int, on: Boolean, localToken: String) {
        viewModelScope.launch {
            SidecarTools.firefoxPower(dashboardPort, on, localToken)
                .onSuccess {
                    _toast.value = if (on) {
                        if (isFa()) "اتصال Firefox VPN فعال شد" else "Firefox VPN turned ON"
                    } else {
                        if (isFa()) "اتصال Firefox VPN قطع شد" else "Firefox VPN turned OFF"
                    }
                    refreshFirefox(dashboardPort, localToken)
                }.onFailure { _toast.value = it.message ?: "Firefox VPN error" }
        }
    }

    fun firefoxSelectLocation(dashboardPort: Int, code: String, localToken: String) {
        viewModelScope.launch {
            SidecarTools.firefoxSelectLocation(dashboardPort, code, localToken)
                .onSuccess {
                    _toast.value = if (isFa()) "موقعیت به ${code.uppercase()} تغییر کرد" else "Location set to ${code.uppercase()}"
                    refreshFirefox(dashboardPort, localToken)
                }.onFailure { _toast.value = it.message ?: "Location error" }
        }
    }

    fun firefoxDeleteAccount(dashboardPort: Int, accountId: String, localToken: String) {
        viewModelScope.launch {
            SidecarTools.firefoxDeleteAccount(dashboardPort, accountId, localToken)
                .onSuccess {
                    _toast.value = if (isFa()) "اکانت حذف شد" else "Account deleted"
                    refreshFirefox(dashboardPort, localToken)
                }.onFailure { _toast.value = it.message ?: "Delete error" }
        }
    }

    // --- Settings Actions ---

    fun setLanguage(lang: String) {
        store.updateSettings { it.copy(language = lang) }
    }

    fun setDarkTheme(dark: Boolean) {
        store.updateSettings {
            it.copy(
                darkTheme = dark,
                themeId = if (dark && it.themeId == "daylight-crisp") "midnight-teal"
                else if (!dark && it.themeId == "midnight-teal") "daylight-crisp"
                else it.themeId
            )
        }
    }

    fun setThemePreset(themeId: String) {
        val preset = SAYEBAN_THEME_PRESETS.firstOrNull { it.id == themeId } ?: return
        store.updateSettings {
            it.copy(
                themeId = preset.id,
                darkTheme = !preset.isLight,
                cardStyle = preset.defaultCardStyle,
                cornerStyle = preset.defaultCornerStyle,
                density = preset.defaultDensity
            )
        }
    }

    fun randomizeTheme() {
        val cur = settings.value.themeId
        val pool = SAYEBAN_THEME_PRESETS.filterNot { it.id == cur }
        val next = pool.random()
        setThemePreset(next.id)
        _toast.value = if (isFa()) "تم تغییر کرد: ${next.labelFa}" else "Theme: ${next.labelEn}"
    }

    fun setCustomAccentHex(hex: String) {
        store.updateSettings { it.copy(customAccentHex = hex.trim()) }
    }

    fun setCardStyle(style: String) {
        store.updateSettings { it.copy(cardStyle = style) }
    }

    fun setCornerStyle(corner: String) {
        store.updateSettings { it.copy(cornerStyle = corner) }
    }

    fun setDensity(density: String) {
        store.updateSettings { it.copy(density = density) }
    }

    fun setActiveCore(core: EngineCore) {
        store.updateSettings { it.copy(activeCore = core) }
    }

    fun setRoutingMode(mode: RoutingMode) {
        store.updateSettings { it.copy(routingMode = mode) }
    }

    fun setDnsServer(url: String) {
        store.updateSettings { it.copy(dnsServer = url.trim()) }
    }

    fun setDomesticDns(dns: String) {
        store.updateSettings { it.copy(domesticDns = dns.trim()) }
    }

    fun setBootstrapDns(dns: String) {
        store.updateSettings { it.copy(bootstrapDns = dns.trim()) }
    }

    fun setSplitDns(cfg: SplitDnsConfig) {
        store.updateSettings { it.copy(splitDns = cfg) }
    }

    fun setIpv6(enabled: Boolean) {
        store.updateSettings { it.copy(ipv6Enabled = enabled) }
    }

    fun setMtu(mtu: Int) {
        store.updateSettings { it.copy(mtu = mtu.coerceIn(1200, 1500)) }
    }

    fun setLocalProxyEnabled(enabled: Boolean) {
        store.updateSettings { it.copy(localProxyEnabled = enabled) }
    }

    fun setMixedPort(port: Int) {
        store.updateSettings { it.copy(mixedPort = port.coerceIn(1024, 65535)) }
    }

    fun setFragmentEnabled(enabled: Boolean) {
        store.updateSettings { it.copy(fragmentEnabled = enabled) }
    }

    fun setAutoConnectOnBoot(enabled: Boolean) {
        store.updateSettings { it.copy(autoConnectOnBoot = enabled) }
    }

    fun setCustomDirectDomains(text: String) {
        store.updateSettings { it.copy(customDirectDomains = text.trim()) }
    }

    fun setCustomProxyDomains(text: String) {
        store.updateSettings { it.copy(customProxyDomains = text.trim()) }
    }

    fun setCustomBlockDomains(text: String) {
        store.updateSettings { it.copy(customBlockDomains = text.trim()) }
    }

    fun setSplitTunnelMode(mode: SplitTunnelMode) {
        store.updateSettings { it.copy(splitTunnelMode = mode) }
    }

    fun toggleSplitApp(pkg: String) {
        store.updateSettings { current ->
            val next = current.splitTunnelApps.toMutableSet()
            if (!next.add(pkg)) next.remove(pkg)
            current.copy(splitTunnelApps = next)
        }
    }

    fun selectAllUserApps() {
        val userPkgs = _installedApps.value.filterNot { it.isSystem }.map { it.packageName }.toSet()
        store.setSplitTunnelApps(userPkgs)
    }

    fun clearSplitApps() {
        store.setSplitTunnelApps(emptySet())
    }

    fun loadInstalledApps() {
        if (_installedApps.value.isNotEmpty()) return
        viewModelScope.launch {
            val apps = withContext(Dispatchers.IO) {
                val pm = getApplication<Application>().packageManager
                val selfPkg = getApplication<Application>().packageName
                pm.getInstalledApplications(0)
                    .filter { it.packageName != selfPkg }
                    .map { info ->
                        InstalledAppInfo(
                            packageName = info.packageName,
                            label = pm.getApplicationLabel(info).toString(),
                            isSystem = (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                        )
                    }
                    .sortedWith(compareBy<InstalledAppInfo> { it.isSystem }.thenBy { it.label.lowercase() })
            }
            _installedApps.value = apps
        }
    }

    fun exportSelectedConfigJson(): String? {
        val node = store.selectedNode() ?: return null
        return SingBoxConfigBuilder.build(node, settings.value, nodes.value)
    }

    fun exportNodeConfigJson(node: NodeItem): String {
        return SingBoxConfigBuilder.build(node, settings.value, nodes.value)
    }

    fun exportBackupJson(): String = store.exportBackupJson()

    fun importBackupJson(raw: String) {
        val res = store.importBackupJson(raw)
        if (res.isSuccess) {
            val (n, s) = res.getOrDefault(0 to 0)
            _toast.value = if (isFa()) {
                "بازیابی انجام شد ($n سرور و $s اشتراک)"
            } else {
                "Backup restored ($n servers, $s subscriptions)"
            }
        } else {
            _toast.value = if (isFa()) {
                "فایل یا متن پشتیبان نامعتبر است"
            } else {
                "Invalid backup JSON"
            }
        }
    }

    // --- Lab / ACE / Diagnostics / Extra Cores / Sync / Stats ---

    fun runAceAutoPilot() {
        if (_toolBusy.value != null) return
        _toolBusy.value = "ace"
        viewModelScope.launch {
            val rep = AceAndDiagnostics.runAceAutoPilot(appCtx, nodes.value)
            _aceReport.value = rep
            _toolBusy.value = null
            _toast.value = if (isFa()) rep.summaryFa else rep.summaryEn
        }
    }

    fun runAi403Check(useLocalProxy: Boolean) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "ai403"
        viewModelScope.launch {
            val port = if (useLocalProxy) settings.value.mixedPort else null
            _aiChecks.value = AceAndDiagnostics.checkAi403(port)
            _toolBusy.value = null
            val ok = _aiChecks.value.count { it.status == "ok" }
            _toast.value = if (isFa()) "تست هوش مصنوعی انجام شد ($ok/${_aiChecks.value.size} سالم)" else "AI check done ($ok/${_aiChecks.value.size} OK)"
        }
    }

    fun runLeakAudit(domain: String, useLocalProxy: Boolean) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "leak"
        viewModelScope.launch {
            val port = if (useLocalProxy) settings.value.mixedPort else null
            val rep = AceAndDiagnostics.runLeakAndQuicAudit(domain, port)
            _leakReport.value = rep
            _toolBusy.value = null
            _toast.value = if (isFa()) rep.summaryFa else rep.summaryEn
        }
    }

    fun sweepCidr(cidr: String, port: Int, sni: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "cidr"
        viewModelScope.launch {
            _cidrResults.value = AceAndDiagnostics.sweepCidr(cidr, port, sni)
            _toolBusy.value = null
            val ok = _cidrResults.value.count { it.ok }
            _toast.value = if (isFa()) "اسکن CIDR پایان یافت ($ok سالم)" else "CIDR sweep done ($ok OK)"
        }
    }

    fun lintRules() {
        val list = AceAndDiagnostics.lintRules(settings.value)
        _ruleConflicts.value = list
        _toast.value = if (list.isEmpty()) {
            if (isFa()) "هیچ تداخلی در قوانین پیدا نشد" else "No rule conflicts found"
        } else {
            if (isFa()) "${list.size} مورد تداخل یا تکرار پیدا شد" else "Found ${list.size} conflict(s)"
        }
    }

    fun autoFixRules() {
        store.updateSettings { AceAndDiagnostics.autoFixRules(it) }
        _ruleConflicts.value = AceAndDiagnostics.lintRules(settings.value)
        _toast.value = if (isFa()) "قوانین پاک‌سازی و اصلاح شدند" else "Rules cleaned & auto-fixed"
    }

    fun refreshExtraCores() {
        viewModelScope.launch {
            _coreStatuses.value = ExtraCoresManager.refreshStatuses(appCtx)
        }
    }

    fun downloadExtraCore(id: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "core_$id"
        viewModelScope.launch {
            ExtraCoresManager.downloadLatestForAndroid(appCtx, id) { msg ->
                _toast.value = msg
            }.onSuccess { ver ->
                _toast.value = if (isFa()) "هسته $id نصب شد ($ver)" else "Installed $id ($ver)"
                refreshExtraCores()
            }.onFailure { err ->
                _toast.value = err.message ?: "Download failed"
            }
            _toolBusy.value = null
        }
    }

    fun startExtraCore(id: String, psiphonCountry: String = "AUTO") {
        viewModelScope.launch {
            val res = when (id) {
                "psiphon" -> ExtraCoresManager.startPsiphon(appCtx, psiphonCountry)
                "i2pd" -> ExtraCoresManager.startI2pd(appCtx)
                else -> {
                    val node = store.selectedNode()
                    if (node == null) {
                        Result.failure(IllegalStateException(if (isFa()) "ابتدا یک سرور انتخاب کنید" else "Select a server first"))
                    } else {
                        ExtraCoresManager.startExtraCoreWithNode(appCtx, id, node, settings.value)
                    }
                }
            }
            res.onSuccess { port ->
                _toast.value = if (isFa()) "$id روی پورت $port اجرا شد" else "$id started on :$port"
                refreshExtraCores()
            }.onFailure { err ->
                _toast.value = err.message ?: "Core start error"
            }
        }
    }

    fun stopExtraCore(id: String) {
        ExtraCoresManager.stop(id)
        _toast.value = if (isFa()) "$id متوقف شد" else "Stopped $id"
        refreshExtraCores()
    }

    fun importNapsternet(raw: String, password: String) {
        ConfigLabTools.importNapsternet(raw, password)
            .onSuccess { list ->
                val added = store.addNodes(list)
                _toast.value = if (isFa()) "$added سرور از فایل NapsternetV اضافه شد" else "Imported $added node(s) from NapsternetV"
            }
            .onFailure { err ->
                _toast.value = err.message ?: "NapsternetV import error"
            }
    }

    fun exportNpvtAll(): String = ConfigLabTools.exportNpvt(nodes.value)

    fun exportNpvsAll(password: String): Result<String> = ConfigLabTools.exportNpvsEncrypted(nodes.value, password)

    fun exportEncryptedSync(passphrase: String): String? {
        return SyncAndStats.encryptEnvelope(store.exportBackupJson(), passphrase)
            .onFailure { _toast.value = it.message ?: "Encrypt error" }
            .getOrNull()
    }

    fun importEncryptedSync(envelope: String, passphrase: String) {
        SyncAndStats.decryptEnvelope(envelope, passphrase)
            .onSuccess { importBackupJson(it) }
            .onFailure { _toast.value = it.message ?: "Decrypt error" }
    }

    fun pushWebDavSync(url: String, user: String, pass: String, passphrase: String) {
        if (_toolBusy.value != null) return
        val env = exportEncryptedSync(passphrase) ?: return
        _toolBusy.value = "sync"
        viewModelScope.launch {
            SyncAndStats.pushWebDav(url, user, pass, env)
                .onSuccess { _toast.value = if (isFa()) "پشتیبان رمزنگاری‌شده در WebDAV ذخیره شد" else "Pushed E2E backup to WebDAV" }
                .onFailure { _toast.value = it.message ?: "WebDAV push failed" }
            _toolBusy.value = null
        }
    }

    fun pullWebDavSync(url: String, user: String, pass: String, passphrase: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "sync"
        viewModelScope.launch {
            SyncAndStats.pullWebDav(url, user, pass)
                .onSuccess { env -> importEncryptedSync(env, passphrase) }
                .onFailure { _toast.value = it.message ?: "WebDAV pull failed" }
            _toolBusy.value = null
        }
    }

    fun pushGistSync(token: String, gistId: String, passphrase: String) {
        if (_toolBusy.value != null) return
        val env = exportEncryptedSync(passphrase) ?: return
        _toolBusy.value = "sync"
        viewModelScope.launch {
            SyncAndStats.pushGitHubGist(token, gistId, env)
                .onSuccess { id ->
                    _lastGistId.value = id
                    _toast.value = if (isFa()) "در Gist خصوصی ذخیره شد (ID: $id)" else "Saved to private Gist ($id)"
                }
                .onFailure { _toast.value = it.message ?: "Gist push failed" }
            _toolBusy.value = null
        }
    }

    fun pullGistSync(token: String, gistId: String, passphrase: String) {
        if (_toolBusy.value != null) return
        _toolBusy.value = "sync"
        viewModelScope.launch {
            SyncAndStats.pullGitHubGist(token, gistId)
                .onSuccess { env -> importEncryptedSync(env, passphrase) }
                .onFailure { _toast.value = it.message ?: "Gist pull failed" }
            _toolBusy.value = null
        }
    }

    fun clearNotifications() {
        SyncAndStats.clearNotifications(appCtx)
        _toast.value = if (isFa()) "اعلان‌ها پاک شد" else "Notifications cleared"
    }

    fun clearUsageStats() {
        SyncAndStats.clearUsage(appCtx)
        _toast.value = if (isFa()) "آمار مصرف پاک شد" else "Usage stats cleared"
    }

    fun selectedNode(): NodeItem? = store.selectedNode()
}
