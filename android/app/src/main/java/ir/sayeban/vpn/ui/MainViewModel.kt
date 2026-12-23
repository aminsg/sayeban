package ir.sayeban.vpn.ui

import android.app.Application
import android.content.pm.ApplicationInfo
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.config.SingBoxConfigBuilder
import ir.sayeban.vpn.data.LatencyTester
import ir.sayeban.vpn.data.SubscriptionFetcher
import ir.sayeban.vpn.model.InstalledAppInfo
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.model.TunnelState
import ir.sayeban.vpn.parser.UriParser
import ir.sayeban.vpn.vpn.SayebanVpnService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val store = (application as SayebanApp).store

    val nodes: StateFlow<List<NodeItem>> = store.nodes
    val subscriptions: StateFlow<List<SubscriptionItem>> = store.subscriptions
    val settings: StateFlow<SayebanSettings> = store.settings
    val tunnelState: StateFlow<TunnelState> = SayebanVpnService.state

    private val _toast = MutableStateFlow<String?>(null)
    val toast: StateFlow<String?> = _toast.asStateFlow()

    private val _busyTesting = MutableStateFlow(false)
    val busyTesting: StateFlow<Boolean> = _busyTesting.asStateFlow()

    private val _busySubs = MutableStateFlow(false)
    val busySubs: StateFlow<Boolean> = _busySubs.asStateFlow()

    private val _installedApps = MutableStateFlow<List<InstalledAppInfo>>(emptyList())
    val installedApps: StateFlow<List<InstalledAppInfo>> = _installedApps.asStateFlow()

    private fun isFa(): Boolean = settings.value.language == "fa"

    fun clearToast() {
        _toast.value = null
    }

    fun selectNode(id: String) {
        store.updateSettings { it.copy(selectedNodeId = id) }
    }

    fun deleteNode(id: String) {
        store.removeNode(id)
    }

    fun importFromText(raw: String): Int {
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
                store.updateNodePing(id, ms)
            }
            store.sortNodesByPing()
            _busyTesting.value = false
            _toast.value = if (isFa()) "تست پینگ پایان یافت و مرتب‌سازی شد" else "Ping test complete and sorted"
        }
    }

    fun pingSelected() {
        val node = store.selectedNode() ?: return
        viewModelScope.launch {
            val ms = LatencyTester.tcpPing(node.server, node.port)
            store.updateNodePing(node.id, ms)
            store.persistNow()
            _toast.value = if (ms != null) {
                if (isFa()) "پینگ ${node.name}: ${ms}ms" else "${node.name}: ${ms}ms"
            } else {
                if (isFa()) "سرور پاسخ نداد" else "Server timed out"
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
    }

    fun setLanguage(lang: String) {
        store.updateSettings { it.copy(language = lang) }
    }

    fun setDarkTheme(dark: Boolean) {
        store.updateSettings { it.copy(darkTheme = dark) }
    }

    fun setRoutingMode(mode: RoutingMode) {
        store.updateSettings { it.copy(routingMode = mode) }
    }

    fun setDnsServer(url: String) {
        store.updateSettings { it.copy(dnsServer = url.trim()) }
    }

    fun setIpv6(enabled: Boolean) {
        store.updateSettings { it.copy(ipv6Enabled = enabled) }
    }

    fun setAutoConnectOnBoot(enabled: Boolean) {
        store.updateSettings { it.copy(autoConnectOnBoot = enabled) }
    }

    fun setMtu(mtu: Int) {
        store.updateSettings { it.copy(mtu = mtu.coerceIn(1200, 1500)) }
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
        return SingBoxConfigBuilder.build(node, settings.value)
    }

    fun selectedNode(): NodeItem? = store.selectedNode()
}
