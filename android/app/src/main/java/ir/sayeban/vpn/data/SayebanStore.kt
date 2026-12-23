package ir.sayeban.vpn.data

import android.content.Context
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class SayebanStore(private val context: Context) {

    private val storageFile = File(context.filesDir, "sayeban_state_v1.json")

    private val _nodes = MutableStateFlow<List<NodeItem>>(emptyList())
    val nodes: StateFlow<List<NodeItem>> = _nodes.asStateFlow()

    private val _subscriptions = MutableStateFlow<List<SubscriptionItem>>(emptyList())
    val subscriptions: StateFlow<List<SubscriptionItem>> = _subscriptions.asStateFlow()

    private val _settings = MutableStateFlow(SayebanSettings())
    val settings: StateFlow<SayebanSettings> = _settings.asStateFlow()

    init {
        load()
    }

    @Synchronized
    fun addNodes(newNodes: List<NodeItem>, replaceSubId: String? = null): Int {
        val current = _nodes.value.toMutableList()
        if (replaceSubId != null) {
            current.removeAll { it.subscriptionId == replaceSubId }
        }
        var added = 0
        for (n in newNodes) {
            val dup = current.any {
                it.protocol == n.protocol &&
                    it.server == n.server &&
                    it.port == n.port &&
                    it.uuid == n.uuid &&
                    it.password == n.password &&
                    it.name == n.name
            }
            if (!dup) {
                current.add(n)
                added++
            }
        }
        _nodes.value = current
        if (_settings.value.selectedNodeId == null && current.isNotEmpty()) {
            _settings.value = _settings.value.copy(selectedNodeId = current.first().id)
        }
        save()
        return added
    }

    @Synchronized
    fun removeNode(id: String) {
        val updated = _nodes.value.filterNot { it.id == id }
        _nodes.value = updated
        if (_settings.value.selectedNodeId == id) {
            _settings.value = _settings.value.copy(selectedNodeId = updated.firstOrNull()?.id)
        }
        save()
    }

    @Synchronized
    fun updateNodePing(id: String, pingMs: Int?) {
        _nodes.value = _nodes.value.map { if (it.id == id) it.copy(pingMs = pingMs) else it }
    }

    @Synchronized
    fun sortNodesByPing() {
        _nodes.value = _nodes.value.sortedWith(
            compareBy<NodeItem> { it.pingMs == null || it.pingMs <= 0 }
                .thenBy { it.pingMs ?: Int.MAX_VALUE }
                .thenBy { it.name.lowercase() }
        )
        save()
    }

    @Synchronized
    fun upsertSubscription(sub: SubscriptionItem) {
        val list = _subscriptions.value.toMutableList()
        val idx = list.indexOfFirst { it.id == sub.id }
        if (idx >= 0) list[idx] = sub else list.add(sub)
        _subscriptions.value = list
        save()
    }

    @Synchronized
    fun removeSubscription(id: String, deleteNodes: Boolean = true) {
        _subscriptions.value = _subscriptions.value.filterNot { it.id == id }
        if (deleteNodes) {
            val remaining = _nodes.value.filterNot { it.subscriptionId == id }
            _nodes.value = remaining
            if (remaining.none { it.id == _settings.value.selectedNodeId }) {
                _settings.value = _settings.value.copy(selectedNodeId = remaining.firstOrNull()?.id)
            }
        }
        save()
    }

    @Synchronized
    fun updateSettings(transform: (SayebanSettings) -> SayebanSettings) {
        _settings.value = transform(_settings.value)
        save()
    }

    fun selectedNode(): NodeItem? {
        val id = _settings.value.selectedNodeId
        return _nodes.value.firstOrNull { it.id == id } ?: _nodes.value.firstOrNull()
    }

    @Synchronized
    fun persistNow() {
        save()
    }

    private fun save() {
        runCatching {
            val root = JSONObject()
            root.put("settings", encodeSettings(_settings.value))
            root.put("nodes", JSONArray().apply {
                _nodes.value.forEach { put(encodeNode(it)) }
            })
            root.put("subscriptions", JSONArray().apply {
                _subscriptions.value.forEach { put(encodeSub(it)) }
            })
            val tmp = File(context.filesDir, "sayeban_state_v1.json.tmp")
            tmp.writeText(root.toString())
            if (!tmp.renameTo(storageFile)) {
                storageFile.writeText(root.toString())
                tmp.delete()
            }
        }
    }

    private fun load() {
        if (!storageFile.exists()) return
        runCatching {
            val root = JSONObject(storageFile.readText())
            root.optJSONObject("settings")?.let { _settings.value = decodeSettings(it) }
            val nodesArr = root.optJSONArray("nodes") ?: JSONArray()
            val loadedNodes = buildList {
                for (i in 0 until nodesArr.length()) {
                    runCatching { decodeNode(nodesArr.getJSONObject(i)) }.getOrNull()?.let(::add)
                }
            }
            _nodes.value = loadedNodes
            val subsArr = root.optJSONArray("subscriptions") ?: JSONArray()
            val loadedSubs = buildList {
                for (i in 0 until subsArr.length()) {
                    runCatching { decodeSub(subsArr.getJSONObject(i)) }.getOrNull()?.let(::add)
                }
            }
            _subscriptions.value = loadedSubs
        }
    }

    private fun encodeSettings(s: SayebanSettings) = JSONObject().apply {
        put("language", s.language)
        put("darkTheme", s.darkTheme)
        put("routingMode", s.routingMode.name)
        put("dnsServer", s.dnsServer)
        put("domesticDns", s.domesticDns)
        put("ipv6Enabled", s.ipv6Enabled)
        put("mtu", s.mtu)
        put("autoConnectOnBoot", s.autoConnectOnBoot)
        put("splitTunnelMode", s.splitTunnelMode.name)
        put("splitTunnelApps", JSONArray(s.splitTunnelApps.toList()))
        if (s.selectedNodeId != null) put("selectedNodeId", s.selectedNodeId)
    }

    private fun decodeSettings(o: JSONObject): SayebanSettings {
        val apps = buildSet {
            val arr = o.optJSONArray("splitTunnelApps") ?: JSONArray()
            for (i in 0 until arr.length()) add(arr.optString(i))
        }
        return SayebanSettings(
            language = o.optString("language", "fa"),
            darkTheme = o.optBoolean("darkTheme", true),
            routingMode = runCatching { RoutingMode.valueOf(o.optString("routingMode")) }
                .getOrDefault(RoutingMode.BYPASS_LAN_AND_IR),
            dnsServer = o.optString("dnsServer", "https://1.1.1.1/dns-query"),
            domesticDns = o.optString("domesticDns", "https://dns.shecan.ir/dns-query"),
            ipv6Enabled = o.optBoolean("ipv6Enabled", false),
            mtu = o.optInt("mtu", 1400).coerceIn(1200, 1500),
            autoConnectOnBoot = o.optBoolean("autoConnectOnBoot", false),
            splitTunnelMode = runCatching { SplitTunnelMode.valueOf(o.optString("splitTunnelMode")) }
                .getOrDefault(SplitTunnelMode.BYPASS_SELECTED),
            splitTunnelApps = apps.filter { it.isNotBlank() }.toSet(),
            selectedNodeId = o.optString("selectedNodeId").takeIf { it.isNotBlank() }
        )
    }

    private fun encodeNode(n: NodeItem) = JSONObject().apply {
        put("id", n.id)
        put("name", n.name)
        put("protocol", n.protocol.name)
        put("server", n.server)
        put("port", n.port)
        put("rawUri", n.rawUri)
        if (n.subscriptionId != null) put("subscriptionId", n.subscriptionId)
        if (n.pingMs != null) put("pingMs", n.pingMs)
        put("uuid", n.uuid)
        put("password", n.password)
        put("username", n.username)
        put("method", n.method)
        put("flow", n.flow)
        put("alterId", n.alterId)
        put("network", n.network)
        put("path", n.path)
        put("host", n.host)
        put("serviceName", n.serviceName)
        put("alpn", JSONArray(n.alpn))
        put("tls", n.tls)
        put("sni", n.sni)
        put("fingerprint", n.fingerprint)
        put("insecure", n.insecure)
        put("realityPublicKey", n.realityPublicKey)
        put("realityShortId", n.realityShortId)
        put("obfsType", n.obfsType)
        put("obfsPassword", n.obfsPassword)
        put("congestionControl", n.congestionControl)
        put("privateKey", n.privateKey)
        put("peerPublicKey", n.peerPublicKey)
        put("preSharedKey", n.preSharedKey)
        put("localAddresses", JSONArray(n.localAddresses))
        put("reserved", JSONArray(n.reserved))
        put("mtu", n.mtu)
    }

    private fun decodeNode(o: JSONObject): NodeItem {
        fun strList(key: String) = buildList {
            val arr = o.optJSONArray(key) ?: JSONArray()
            for (i in 0 until arr.length()) add(arr.optString(i))
        }
        fun intList(key: String) = buildList {
            val arr = o.optJSONArray(key) ?: JSONArray()
            for (i in 0 until arr.length()) add(arr.optInt(i))
        }
        return NodeItem(
            id = o.getString("id"),
            name = o.optString("name"),
            protocol = ProtocolType.valueOf(o.getString("protocol")),
            server = o.getString("server"),
            port = o.getInt("port"),
            rawUri = o.optString("rawUri"),
            subscriptionId = o.optString("subscriptionId").takeIf { it.isNotBlank() },
            pingMs = if (o.has("pingMs")) o.optInt("pingMs") else null,
            uuid = o.optString("uuid"),
            password = o.optString("password"),
            username = o.optString("username"),
            method = o.optString("method"),
            flow = o.optString("flow"),
            alterId = o.optInt("alterId", 0),
            network = o.optString("network", "tcp"),
            path = o.optString("path"),
            host = o.optString("host"),
            serviceName = o.optString("serviceName"),
            alpn = strList("alpn"),
            tls = o.optBoolean("tls", false),
            sni = o.optString("sni"),
            fingerprint = o.optString("fingerprint"),
            insecure = o.optBoolean("insecure", false),
            realityPublicKey = o.optString("realityPublicKey"),
            realityShortId = o.optString("realityShortId"),
            obfsType = o.optString("obfsType"),
            obfsPassword = o.optString("obfsPassword"),
            congestionControl = o.optString("congestionControl"),
            privateKey = o.optString("privateKey"),
            peerPublicKey = o.optString("peerPublicKey"),
            preSharedKey = o.optString("preSharedKey"),
            localAddresses = strList("localAddresses"),
            reserved = intList("reserved"),
            mtu = o.optInt("mtu", 1280)
        )
    }

    private fun encodeSub(s: SubscriptionItem) = JSONObject().apply {
        put("id", s.id)
        put("name", s.name)
        put("url", s.url)
        put("updatedAt", s.updatedAt)
        put("nodeCount", s.nodeCount)
        put("uploadBytes", s.uploadBytes)
        put("downloadBytes", s.downloadBytes)
        put("totalBytes", s.totalBytes)
        put("expireUnixSec", s.expireUnixSec)
        put("lastError", s.lastError)
    }

    private fun decodeSub(o: JSONObject) = SubscriptionItem(
        id = o.getString("id"),
        name = o.optString("name"),
        url = o.getString("url"),
        updatedAt = o.optLong("updatedAt", 0L),
        nodeCount = o.optInt("nodeCount", 0),
        uploadBytes = o.optLong("uploadBytes", 0L),
        downloadBytes = o.optLong("downloadBytes", 0L),
        totalBytes = o.optLong("totalBytes", 0L),
        expireUnixSec = o.optLong("expireUnixSec", 0L),
        lastError = o.optString("lastError")
    )
}
