package ir.sayeban.vpn.data

import android.content.Context
import ir.sayeban.vpn.model.EngineCore
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.OperatorProfile
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitDnsConfig
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.model.computeStabilityScore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

data class AutoBackupEntry(
    val fileName: String,
    val createdAtMs: Long,
    val sizeBytes: Long
)

class SayebanStore(private val context: Context) {

    private val storageFile = File(context.filesDir, "sayeban_state_v1.json")
    private val autoBackupDir = File(context.filesDir, "auto_backups")
    private val safeIdRegex = Regex("^[A-Za-z0-9._-]+$")

    private val _nodes = MutableStateFlow<List<NodeItem>>(emptyList())
    val nodes: StateFlow<List<NodeItem>> = _nodes.asStateFlow()

    private val _subscriptions = MutableStateFlow<List<SubscriptionItem>>(emptyList())
    val subscriptions: StateFlow<List<SubscriptionItem>> = _subscriptions.asStateFlow()

    private val _settings = MutableStateFlow(SayebanSettings())
    val settings: StateFlow<SayebanSettings> = _settings.asStateFlow()

    init {
        load()
    }

    private fun ensureUniqueNodeId(candidate: NodeItem, usedIds: MutableSet<String>): NodeItem {
        val raw = candidate.id.trim()
        val safe = if (raw.isNotEmpty() && safeIdRegex.matches(raw) && raw !in usedIds) {
            raw
        } else {
            UUID.randomUUID().toString()
        }
        usedIds.add(safe)
        return if (safe == candidate.id) candidate else candidate.copy(id = safe)
    }

    @Synchronized
    fun addNodes(newNodes: List<NodeItem>, replaceSubId: String? = null): Int {
        val current = _nodes.value.toMutableList()
        if (replaceSubId != null) {
            current.removeAll { it.subscriptionId == replaceSubId }
        }
        val usedIds = current.mapTo(mutableSetOf()) { it.id }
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
                current.add(ensureUniqueNodeId(n, usedIds))
                added++
            }
        }
        _nodes.value = current
        if (_settings.value.selectedNodeId == null || current.none { it.id == _settings.value.selectedNodeId }) {
            _settings.value = _settings.value.copy(selectedNodeId = current.firstOrNull()?.id)
        }
        save()
        return added
    }

    @Synchronized
    fun upsertNode(node: NodeItem): Boolean {
        val current = _nodes.value.toMutableList()
        val idx = current.indexOfFirst { it.id == node.id }
        if (idx >= 0) current[idx] = node else current.add(node)
        _nodes.value = current
        if (_settings.value.selectedNodeId == null) {
            _settings.value = _settings.value.copy(selectedNodeId = node.id)
        }
        save()
        return true
    }

    @Synchronized
    fun renameNode(id: String, newName: String): Boolean {
        val clean = newName.trim()
        if (clean.isEmpty()) return false
        var updated = false
        _nodes.value = _nodes.value.map {
            if (it.id == id) {
                updated = true
                it.copy(name = clean)
            } else {
                it
            }
        }
        if (updated) save()
        return updated
    }

    @Synchronized
    fun removeNode(id: String) {
        val updated = _nodes.value
            .filterNot { it.id == id }
            .map { if (it.chainViaNodeId == id) it.copy(chainViaNodeId = "") else it }
        _nodes.value = updated
        if (_settings.value.selectedNodeId == id) {
            _settings.value = _settings.value.copy(selectedNodeId = updated.firstOrNull()?.id)
        }
        save()
    }

    @Synchronized
    fun removeDeadNodes(): Int {
        val before = _nodes.value
        val alive = before.filterNot { it.pingMs != null && it.pingMs <= 0 }
        val removed = before.size - alive.size
        if (removed > 0) {
            createAutoBackup("pre_remove_dead")
            _nodes.value = alive
            if (_settings.value.selectedNodeId != null && alive.none { it.id == _settings.value.selectedNodeId }) {
                _settings.value = _settings.value.copy(selectedNodeId = alive.firstOrNull()?.id)
            }
            save()
        }
        return removed
    }

    @Synchronized
    fun updateNodePing(id: String, pingMs: Int?) {
        val sample = if (pingMs != null && pingMs > 0) pingMs else -1
        _nodes.value = _nodes.value.map { node ->
            if (node.id == id) {
                val nextHistory = (node.pingHistory + sample).takeLast(12)
                node.copy(pingMs = pingMs, pingHistory = nextHistory)
            } else {
                node
            }
        }
    }

    @Synchronized
    fun sortNodesByPing() {
        _nodes.value = _nodes.value.sortedWith(
            compareBy<NodeItem> { computeStabilityScore(it) == Int.MAX_VALUE }
                .thenBy { computeStabilityScore(it) }
                .thenBy { it.name.lowercase() }
        )
        save()
    }

    @Synchronized
    fun trimTopNodes(keepCount: Int): Int {
        val safeKeep = keepCount.coerceAtLeast(1)
        val sorted = _nodes.value.sortedWith(
            compareBy<NodeItem> { computeStabilityScore(it) == Int.MAX_VALUE }
                .thenBy { computeStabilityScore(it) }
                .thenBy { it.name.lowercase() }
        )
        if (sorted.size <= safeKeep) return 0
        createAutoBackup("pre_trim")
        val kept = sorted.take(safeKeep)
        val removed = sorted.size - kept.size
        _nodes.value = kept
        if (_settings.value.selectedNodeId != null && kept.none { it.id == _settings.value.selectedNodeId }) {
            _settings.value = _settings.value.copy(selectedNodeId = kept.firstOrNull()?.id)
        }
        save()
        return removed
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
    fun updateSubscription(id: String, name: String, url: String): SubscriptionItem? {
        val cleanName = name.trim()
        val cleanUrl = url.trim()
        if (cleanUrl.isEmpty()) return null
        var updatedItem: SubscriptionItem? = null
        _subscriptions.value = _subscriptions.value.map { sub ->
            if (sub.id == id) {
                val next = sub.copy(
                    name = cleanName.ifBlank { sub.name },
                    url = cleanUrl
                )
                updatedItem = next
                next
            } else {
                sub
            }
        }
        if (updatedItem != null) save()
        return updatedItem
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

    @Synchronized
    fun setSplitTunnelApps(apps: Set<String>) {
        _settings.value = _settings.value.copy(splitTunnelApps = apps)
        save()
    }

    fun selectedNode(): NodeItem? {
        val id = _settings.value.selectedNodeId
        return _nodes.value.firstOrNull { it.id == id } ?: _nodes.value.firstOrNull()
    }

    @Synchronized
    fun exportBackupJson(): String {
        return JSONObject().apply {
            put("app", "sayeban-android")
            put("version", 1)
            put("settings", encodeSettings(_settings.value))
            put("nodes", JSONArray().apply { _nodes.value.forEach { put(encodeNode(it)) } })
            put("subscriptions", JSONArray().apply { _subscriptions.value.forEach { put(encodeSub(it)) } })
        }.toString(2)
    }

    @Synchronized
    fun createAutoBackup(reason: String = "manual"): AutoBackupEntry? = runCatching {
        if (!autoBackupDir.exists()) autoBackupDir.mkdirs()
        val safeReason = reason.lowercase().replace(Regex("[^a-z0-9_-]"), "_").take(20).ifBlank { "snap" }
        val ts = System.currentTimeMillis()
        val fileName = "sayeban_${ts}_${safeReason}.json"
        val file = File(autoBackupDir, fileName)
        file.writeText(exportBackupJson())
        // Rotate: keep only the 5 newest snapshots
        val files = autoBackupDir.listFiles { f -> f.isFile && f.name.endsWith(".json") }
            ?.sortedByDescending { it.lastModified() }
            .orEmpty()
        if (files.size > 5) {
            files.drop(5).forEach { runCatching { it.delete() } }
        }
        AutoBackupEntry(fileName = fileName, createdAtMs = file.lastModified(), sizeBytes = file.length())
    }.getOrNull()

    @Synchronized
    fun listAutoBackups(): List<AutoBackupEntry> {
        if (!autoBackupDir.exists()) return emptyList()
        return autoBackupDir.listFiles { f -> f.isFile && f.name.endsWith(".json") }
            ?.sortedByDescending { it.lastModified() }
            ?.take(5)
            ?.map { AutoBackupEntry(fileName = it.name, createdAtMs = it.lastModified(), sizeBytes = it.length()) }
            .orEmpty()
    }

    @Synchronized
    fun restoreAutoBackup(fileName: String): Result<Pair<Int, Int>> = runCatching {
        val cleanName = File(fileName).name
        val target = File(autoBackupDir, cleanName)
        require(target.exists() && target.isFile) { "Backup snapshot not found" }
        importBackupJson(target.readText()).getOrThrow()
    }

    @Synchronized
    fun deleteAutoBackup(fileName: String): Boolean {
        val cleanName = File(fileName).name
        val target = File(autoBackupDir, cleanName)
        return target.exists() && target.isFile && target.delete()
    }

    @Synchronized
    fun importBackupJson(raw: String): Result<Pair<Int, Int>> = runCatching {
        val root = JSONObject(raw.trim())
        if (_nodes.value.isNotEmpty()) {
            createAutoBackup("pre_import")
        }
        val loadedNodes = mutableListOf<NodeItem>()
        root.optJSONArray("nodes")?.let { arr ->
            for (i in 0 until arr.length()) {
                runCatching { decodeNode(arr.getJSONObject(i)) }.getOrNull()?.let(loadedNodes::add)
            }
        }
        val loadedSubs = mutableListOf<SubscriptionItem>()
        root.optJSONArray("subscriptions")?.let { arr ->
            for (i in 0 until arr.length()) {
                runCatching { decodeSub(arr.getJSONObject(i)) }.getOrNull()?.let(loadedSubs::add)
            }
        }
        root.optJSONObject("settings")?.let {
            _settings.value = decodeSettings(it)
        }
        var addedNodes = 0
        if (loadedNodes.isNotEmpty()) {
            addedNodes = addNodes(loadedNodes)
        }
        var addedSubs = 0
        if (loadedSubs.isNotEmpty()) {
            val currentSubs = _subscriptions.value.toMutableList()
            for (s in loadedSubs) {
                if (currentSubs.none { it.id == s.id || it.url == s.url }) {
                    currentSubs.add(s)
                    addedSubs++
                }
            }
            _subscriptions.value = currentSubs
        }
        save()
        addedNodes to addedSubs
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
            val usedIds = mutableSetOf<String>()
            val loadedNodes = buildList {
                for (i in 0 until nodesArr.length()) {
                    val decoded = runCatching { decodeNode(nodesArr.getJSONObject(i)) }.getOrNull() ?: continue
                    add(ensureUniqueNodeId(decoded, usedIds))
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
        put("themeId", s.themeId)
        put("customAccentHex", s.customAccentHex)
        put("cardStyle", s.cardStyle)
        put("cornerStyle", s.cornerStyle)
        put("density", s.density)
        put("activeCore", s.activeCore.id)
        put("routingMode", s.routingMode.name)
        put("dnsServer", s.dnsServer)
        put("domesticDns", s.domesticDns)
        put("bootstrapDns", s.bootstrapDns)
        put("splitDns", JSONObject().apply {
            put("enabled", s.splitDns.enabled)
            put("aiDns", s.splitDns.aiDns)
            put("streamingDns", s.splitDns.streamingDns)
            put("workDns", s.splitDns.workDns)
            put("workDomains", s.splitDns.workDomains)
        })
        put("ipv6Enabled", s.ipv6Enabled)
        put("mtu", s.mtu)
        put("mixedPort", s.mixedPort)
        put("localProxyEnabled", s.localProxyEnabled)
        put("fragmentEnabled", s.fragmentEnabled)
        put("blockQuic", s.blockQuic)
        put("utlsRotation", s.utlsRotation)
        put("dnsPoolEnabled", s.dnsPoolEnabled)
        put("blockDnsLeakUdp53", s.blockDnsLeakUdp53)
        put("paddingProfile", s.paddingProfile)
        put("autoConnectOnBoot", s.autoConnectOnBoot)
        put("autoFailoverEnabled", s.autoFailoverEnabled)
        put("autoSwitchOperatorProfile", s.autoSwitchOperatorProfile)
        put("subAutoRefreshHours", s.subAutoRefreshHours)
        put("dailyQuotaMb", s.dailyQuotaMb)
        put("monthlyQuotaMb", s.monthlyQuotaMb)
        put("quotaAutoDisconnect", s.quotaAutoDisconnect)
        put("githubRepo", s.githubRepo)
        put("usageProfile", s.usageProfile)
        put("batteryAwareAutoPilot", s.batteryAwareAutoPilot)
        put("operatorProfiles", JSONArray().apply {
            s.operatorProfiles.forEach { p ->
                put(JSONObject().apply {
                    put("key", p.key)
                    put("label", p.label)
                    put("nodeId", p.nodeId)
                    put("fragmentEnabled", p.fragmentEnabled)
                    put("dnsServer", p.dnsServer)
                    put("routingMode", p.routingMode.name)
                })
            }
        })
        put("favoriteNodeIds", JSONArray(s.favoriteNodeIds.toList()))
        put("geoRulesEnabled", s.geoRulesEnabled)
        put("fakeIpEnabled", s.fakeIpEnabled)
        put("customDirectDomains", s.customDirectDomains)
        put("customProxyDomains", s.customProxyDomains)
        put("customBlockDomains", s.customBlockDomains)
        put("splitTunnelMode", s.splitTunnelMode.name)
        put("splitTunnelApps", JSONArray(s.splitTunnelApps.toList()))
        if (s.selectedNodeId != null) put("selectedNodeId", s.selectedNodeId)
    }

    private fun decodeSettings(o: JSONObject): SayebanSettings {
        val apps = buildSet {
            val arr = o.optJSONArray("splitTunnelApps") ?: JSONArray()
            for (i in 0 until arr.length()) add(arr.optString(i))
        }
        val favs = buildSet {
            val arr = o.optJSONArray("favoriteNodeIds") ?: JSONArray()
            for (i in 0 until arr.length()) add(arr.optString(i))
        }
        val profiles = buildList {
            val arr = o.optJSONArray("operatorProfiles") ?: JSONArray()
            for (i in 0 until arr.length()) {
                val po = arr.optJSONObject(i) ?: continue
                val key = po.optString("key")
                if (key.isBlank()) continue
                add(
                    OperatorProfile(
                        key = key,
                        label = po.optString("label", key),
                        nodeId = po.optString("nodeId"),
                        fragmentEnabled = po.optBoolean("fragmentEnabled", false),
                        dnsServer = po.optString("dnsServer"),
                        routingMode = runCatching { RoutingMode.valueOf(po.optString("routingMode")) }
                            .getOrDefault(RoutingMode.BYPASS_LAN_AND_IR)
                    )
                )
            }
        }
        val sd = o.optJSONObject("splitDns")
        val dark = o.optBoolean("darkTheme", false)
        return SayebanSettings(
            language = o.optString("language", "fa"),
            darkTheme = dark,
            themeId = o.optString("themeId", if (dark) "sayeban-air-dark" else "sayeban-air"),
            customAccentHex = o.optString("customAccentHex", ""),
            cardStyle = o.optString("cardStyle", "solid"),
            cornerStyle = o.optString("cornerStyle", "soft"),
            density = o.optString("density", "normal"),
            activeCore = EngineCore.fromId(o.optString("activeCore", "sing-box")),
            routingMode = runCatching { RoutingMode.valueOf(o.optString("routingMode")) }
                .getOrDefault(RoutingMode.BYPASS_LAN_AND_IR),
            dnsServer = o.optString("dnsServer", "https://1.1.1.1/dns-query"),
            domesticDns = o.optString("domesticDns", "1.1.1.1"),
            bootstrapDns = o.optString("bootstrapDns", "1.1.1.1"),
            splitDns = if (sd != null) SplitDnsConfig(
                enabled = sd.optBoolean("enabled", false),
                aiDns = sd.optString("aiDns", "https://1.0.0.1/dns-query"),
                streamingDns = sd.optString("streamingDns", "https://8.8.8.8/dns-query"),
                workDns = sd.optString("workDns", "https://9.9.9.9/dns-query"),
                workDomains = sd.optString("workDomains", "")
            ) else SplitDnsConfig(),
            geoRulesEnabled = o.optBoolean("geoRulesEnabled", false),
            fakeIpEnabled = o.optBoolean("fakeIpEnabled", false),
            ipv6Enabled = o.optBoolean("ipv6Enabled", false),
            mtu = o.optInt("mtu", 1400).coerceIn(1200, 1500),
            mixedPort = o.optInt("mixedPort", 10808).coerceIn(1024, 65535),
            localProxyEnabled = o.optBoolean("localProxyEnabled", true),
            fragmentEnabled = o.optBoolean("fragmentEnabled", false),
            blockQuic = o.optBoolean("blockQuic", false),
            utlsRotation = o.optBoolean("utlsRotation", false),
            dnsPoolEnabled = o.optBoolean("dnsPoolEnabled", false),
            blockDnsLeakUdp53 = o.optBoolean("blockDnsLeakUdp53", false),
            paddingProfile = o.optString("paddingProfile", "balanced").ifBlank { "balanced" },
            autoConnectOnBoot = o.optBoolean("autoConnectOnBoot", false),
            autoFailoverEnabled = o.optBoolean("autoFailoverEnabled", true),
            autoSwitchOperatorProfile = o.optBoolean("autoSwitchOperatorProfile", true),
            subAutoRefreshHours = o.optInt("subAutoRefreshHours", 0).coerceIn(0, 72),
            dailyQuotaMb = o.optInt("dailyQuotaMb", 0).coerceAtLeast(0),
            monthlyQuotaMb = o.optInt("monthlyQuotaMb", 0).coerceAtLeast(0),
            quotaAutoDisconnect = o.optBoolean("quotaAutoDisconnect", false),
            githubRepo = o.optString("githubRepo", "aminsg/sayeban").ifBlank { "aminsg/sayeban" },
            usageProfile = o.optString("usageProfile", "balanced").ifBlank { "balanced" },
            batteryAwareAutoPilot = o.optBoolean("batteryAwareAutoPilot", true),
            operatorProfiles = profiles,
            favoriteNodeIds = favs.filter { it.isNotBlank() }.toSet(),
            customDirectDomains = o.optString("customDirectDomains", ""),
            customProxyDomains = o.optString("customProxyDomains", ""),
            customBlockDomains = o.optString("customBlockDomains", ""),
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
        if (n.pingHistory.isNotEmpty()) put("pingHistory", JSONArray(n.pingHistory.takeLast(12)))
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
        put("echConfig", n.echConfig)
        put("cipherSuites", n.cipherSuites)
        put("fragmentMode", n.fragmentMode)
        put("obfsType", n.obfsType)
        put("obfsPassword", n.obfsPassword)
        put("congestionControl", n.congestionControl)
        put("paddingScheme", n.paddingScheme)
        put("privateKey", n.privateKey)
        put("peerPublicKey", n.peerPublicKey)
        put("preSharedKey", n.preSharedKey)
        put("localAddresses", JSONArray(n.localAddresses))
        put("reserved", JSONArray(n.reserved))
        put("mtu", n.mtu)
        put("chainViaNodeId", n.chainViaNodeId)
        if (n.ovpnConfig.isNotBlank()) put("ovpnConfig", n.ovpnConfig)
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
            pingMs = if (o.has("pingMs") && !o.isNull("pingMs")) o.optInt("pingMs") else null,
            pingHistory = intList("pingHistory").takeLast(12),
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
            echConfig = o.optString("echConfig"),
            cipherSuites = o.optString("cipherSuites"),
            fragmentMode = o.optString("fragmentMode"),
            obfsType = o.optString("obfsType"),
            obfsPassword = o.optString("obfsPassword"),
            congestionControl = o.optString("congestionControl"),
            paddingScheme = o.optString("paddingScheme"),
            privateKey = o.optString("privateKey"),
            peerPublicKey = o.optString("peerPublicKey"),
            preSharedKey = o.optString("preSharedKey"),
            localAddresses = strList("localAddresses"),
            reserved = intList("reserved"),
            mtu = o.optInt("mtu", 1280),
            chainViaNodeId = o.optString("chainViaNodeId"),
            ovpnConfig = o.optString("ovpnConfig")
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
