package ir.sayeban.vpn.vpn

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.util.Log
import java.io.File
import java.lang.reflect.InvocationHandler
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.NetworkInterface
import java.util.Collections

/**
 * Dynamic bridge to SagerNet/sing-box's `io.nekohasekai.libbox` Android AAR.
 *
 * Uses reflection + JDK dynamic Proxy so the Android project compiles cleanly
 * across sing-box releases, unwraps InvocationTargetException for real error messages,
 * reads StringBox values returned by TunOptions, and provides a real Android
 * DefaultInterfaceMonitor + getInterfaces() so sing-box routes DNS & outbound traffic
 * over the active physical Wi-Fi / Cellular interface instead of failing with
 * "no available network interface".
 */
class LibboxBridge(
    private val context: Context,
    private val onProtectFd: (Int) -> Boolean,
    private val onOpenTun: (mtu: Int, ipv4Address: String?, ipv6Address: String?, dnsServer: String?) -> Int,
    private val onLog: (String) -> Unit,
    private val onUnderlyingNetworkChanged: (Network?) -> Unit = {}
) {

    private val connectivityManager =
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager

    private val monitorLock = Any()

    @Volatile
    private var activeService: Any? = null

    @Volatile
    private var setupDone = false

    @Volatile
    private var interfaceListener: Any? = null

    @Volatile
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    @Volatile
    private var activeUnderlyingNetwork: Network? = null

    @Volatile
    private var lastInterfaceName: String = ""

    @Volatile
    private var lastInterfaceIndex: Int = -1

    @Volatile
    private var lastIsExpensive: Boolean = false

    fun availability(): Pair<Boolean, String> {
        return try {
            val cls = Class.forName(LIBBOX_CLASS)
            val version = runCatching {
                cls.getMethod("version").invoke(null)?.toString()
            }.getOrNull().orEmpty().ifBlank { "libbox" }
            true to version
        } catch (_: Throwable) {
            false to ""
        }
    }

    fun start(configJson: String): Result<Unit> = runCatching {
        val libboxClass = Class.forName(LIBBOX_CLASS)
        ensureSetup(libboxClass)

        val platformInterfaceClass = Class.forName(PLATFORM_INTERFACE_CLASS)
        val proxy = Proxy.newProxyInstance(
            platformInterfaceClass.classLoader,
            arrayOf(platformInterfaceClass),
            createPlatformHandler()
        )

        val newServiceMethod = libboxClass.getMethod(
            "newService",
            String::class.java,
            platformInterfaceClass
        )
        val service = try {
            newServiceMethod.invoke(null, configJson, proxy)
        } catch (t: InvocationTargetException) {
            throw unwrap(t)
        } ?: error("Libbox.newService returned null")

        activeService = service
        try {
            service.javaClass.getMethod("start").invoke(service)
        } catch (t: InvocationTargetException) {
            stopDefaultInterfaceMonitor()
            activeService = null
            runCatching { service.javaClass.getMethod("close").invoke(service) }
            throw unwrap(t)
        }
        Unit
    }.recoverCatching { throw unwrap(it) }

    fun resetNetwork() {
        val service = activeService ?: return
        runCatching { service.javaClass.getMethod("resetNetwork").invoke(service) }
    }

    fun stop() {
        stopDefaultInterfaceMonitor()
        val service = activeService ?: return
        activeService = null
        runCatching { service.javaClass.getMethod("close").invoke(service) }
    }

    private fun unwrap(t: Throwable): Throwable {
        var cur: Throwable = t
        while (cur is InvocationTargetException && cur.targetException != null) {
            cur = cur.targetException
        }
        return cur
    }

    private fun ensureSetup(libboxClass: Class<*>) {
        if (setupDone) return
        val baseDir = File(context.filesDir, "libbox").apply { mkdirs() }
        val workDir = File(baseDir, "work").apply { mkdirs() }
        val tempDir = File(context.cacheDir, "libbox-tmp").apply { mkdirs() }

        // Support newer SetupOptions-based Libbox.setup(SetupOptions)
        val setupWithOptions = libboxClass.methods.firstOrNull {
            it.name == "setup" && it.parameterTypes.size == 1
        }
        if (setupWithOptions != null) {
            val optClass = setupWithOptions.parameterTypes[0]
            val opts = optClass.getDeclaredConstructor().newInstance()
            runCatching { optClass.getMethod("setBasePath", String::class.java).invoke(opts, baseDir.absolutePath) }
            runCatching { optClass.getMethod("setWorkingPath", String::class.java).invoke(opts, workDir.absolutePath) }
            runCatching { optClass.getMethod("setTempPath", String::class.java).invoke(opts, tempDir.absolutePath) }
            runCatching { optClass.getMethod("setFixAndroidStack", Boolean::class.javaPrimitiveType).invoke(opts, true) }
            try {
                setupWithOptions.invoke(null, opts)
            } catch (t: InvocationTargetException) {
                throw unwrap(t)
            }
            setupDone = true
            return
        }

        // Fallback to legacy Libbox.setup(basePath, workingPath, tempPath, isTVOS)
        val legacySetup = libboxClass.methods.firstOrNull {
            it.name == "setup" && it.parameterTypes.size == 4
        }
        if (legacySetup != null) {
            legacySetup.invoke(null, baseDir.absolutePath, workDir.absolutePath, tempDir.absolutePath, false)
            setupDone = true
            return
        }

        // Fallback to Libbox.setup(basePath, tempPath)
        val shortSetup = libboxClass.methods.firstOrNull {
            it.name == "setup" && it.parameterTypes.size == 2
        }
        if (shortSetup != null) {
            shortSetup.invoke(null, baseDir.absolutePath, tempDir.absolutePath)
            setupDone = true
        }
    }

    private fun createPlatformHandler(): InvocationHandler = InvocationHandler { _, method, args ->
        when (method.name) {
            "usePlatformAutoDetectInterfaceControl" -> true
            "autoDetectInterfaceControl" -> {
                val fd = (args?.firstOrNull() as? Number)?.toInt() ?: -1
                if (fd >= 0) {
                    val ok = onProtectFd(fd)
                    if (!ok) onLog("WARN: VpnService.protect($fd) returned false")
                }
                null
            }
            "openTun" -> {
                val opts = args?.firstOrNull()
                val mtu = readIntMethod(opts, "getMTU", "getMtu") ?: 1400
                val v4 = readFirstPrefix(opts, "getInet4Address")
                val v6 = readFirstPrefix(opts, "getInet6Address")
                val dns = readStringBox(opts, "getDNSServerAddress")
                onLog("INFO: Opening TUN (mtu=$mtu, v4=${v4 ?: "default"}, dns=${dns ?: "default"})")
                onOpenTun(mtu, v4, v6, dns)
            }
            "startDefaultInterfaceMonitor" -> {
                startDefaultInterfaceMonitor(args?.firstOrNull())
                null
            }
            "closeDefaultInterfaceMonitor" -> {
                stopDefaultInterfaceMonitor()
                null
            }
            "getInterfaces" -> buildInterfacesIterator(method.returnType)
            "useProcFS" -> false
            "underNetworkExtension" -> false
            "includeAllNetworks" -> false
            "findConnectionOwner" -> -1
            "packageNameByUid" -> ""
            "uidByPackageName" -> -1
            "writeLog" -> {
                val raw = args?.firstOrNull()?.toString().orEmpty()
                val msg = raw.replace(ANSI_ESCAPE_RE, "").trim()
                if (msg.isNotBlank()) {
                    Log.d("SayebanLibbox", msg)
                    onLog(msg)
                }
                null
            }
            "clearDNSCache",
            "sendNotification" -> null
            "hashCode" -> System.identityHashCode(this)
            "equals" -> false
            "toString" -> "SayebanPlatformInterface"
            else -> defaultReturnValue(method.returnType)
        }
    }

    private fun startDefaultInterfaceMonitor(listener: Any?) {
        synchronized(monitorLock) {
            unregisterCallbackLocked()
            interfaceListener = listener
            lastInterfaceName = ""
            lastInterfaceIndex = -1
            lastIsExpensive = false
        }

        val cm = connectivityManager
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                updateDefaultInterface(network)
            }

            override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) {
                val cur = activeUnderlyingNetwork
                if (cur == null || cur == network) {
                    updateDefaultInterface(network, explicitLinkProps = linkProperties)
                }
            }

            override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
                if (activeUnderlyingNetwork == network) {
                    val isExpensive = !networkCapabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
                    if (isExpensive != lastIsExpensive && lastInterfaceName.isNotBlank()) {
                        emitInterfaceUpdate(lastInterfaceName, lastInterfaceIndex, isExpensive, false)
                    }
                }
            }

            override fun onLost(network: Network) {
                if (activeUnderlyingNetwork == network) {
                    val fallback = findBestPhysicalNetwork(exclude = network)
                    updateDefaultInterface(fallback, forceEmit = true)
                }
            }
        }

        if (cm != null) {
            val request = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
                .build()

            val registered = runCatching {
                cm.requestNetwork(request, callback)
                true
            }.getOrElse {
                runCatching {
                    cm.registerNetworkCallback(request, callback)
                    true
                }.getOrDefault(false)
            }

            if (registered) {
                synchronized(monitorLock) {
                    if (interfaceListener === listener) {
                        networkCallback = callback
                    } else {
                        runCatching { cm.unregisterNetworkCallback(callback) }
                    }
                }
            } else {
                onLog("WARN: Could not register ConnectivityManager network callback")
            }
        }

        // Emit current active physical interface asynchronously right after returning so
        // sing-box gets a valid default interface immediately without risking re-entrant lock.
        Thread({
            if (interfaceListener !== listener) return@Thread
            val initialNetwork = findBestPhysicalNetwork()
            if (interfaceListener === listener && lastInterfaceName.isEmpty()) {
                updateDefaultInterface(initialNetwork, forceEmit = true)
            }
        }, "SayebanIfMonitorInit").apply {
            isDaemon = true
            start()
        }
    }

    private fun stopDefaultInterfaceMonitor() {
        synchronized(monitorLock) {
            unregisterCallbackLocked()
            interfaceListener = null
            activeUnderlyingNetwork = null
            lastInterfaceName = ""
            lastInterfaceIndex = -1
            lastIsExpensive = false
        }
    }

    private fun unregisterCallbackLocked() {
        val cb = networkCallback ?: return
        networkCallback = null
        runCatching { connectivityManager?.unregisterNetworkCallback(cb) }
    }

    @Suppress("DEPRECATION")
    private fun findBestPhysicalNetwork(exclude: Network? = null): Network? {
        val cm = connectivityManager ?: return null
        val active = runCatching { cm.activeNetwork }.getOrNull()
        if (active != null && active != exclude) {
            val caps = runCatching { cm.getNetworkCapabilities(active) }.getOrNull()
            if (caps != null &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            ) {
                return active
            }
        }
        val candidates = runCatching { cm.allNetworks.toList() }.getOrDefault(emptyList())
        return candidates.firstOrNull { net ->
            if (net == exclude) return@firstOrNull false
            val caps = runCatching { cm.getNetworkCapabilities(net) }.getOrNull() ?: return@firstOrNull false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN) &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
        } ?: candidates.firstOrNull { net ->
            if (net == exclude) return@firstOrNull false
            val caps = runCatching { cm.getNetworkCapabilities(net) }.getOrNull() ?: return@firstOrNull false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
        }
    }

    private fun updateDefaultInterface(
        network: Network?,
        explicitLinkProps: LinkProperties? = null,
        forceEmit: Boolean = false
    ) {
        val cm = connectivityManager
        var ifName = ""
        var ifIndex = -1
        var isExpensive = false

        if (network != null && cm != null) {
            val lp = explicitLinkProps ?: runCatching { cm.getLinkProperties(network) }.getOrNull()
            val caps = runCatching { cm.getNetworkCapabilities(network) }.getOrNull()
            val rawName = lp?.interfaceName.orEmpty().trim()
            if (rawName.isNotEmpty() && !isTunnelInterfaceName(rawName)) {
                ifName = rawName
                ifIndex = runCatching { NetworkInterface.getByName(rawName)?.index ?: -1 }.getOrDefault(-1)
            }
            if (caps != null) {
                isExpensive = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            }
        }

        // Fallback: enumerate physical OS interfaces directly when ConnectivityManager
        // has a transient null LinkProperties / race during VPN startup.
        if (ifName.isEmpty() || ifIndex <= 0) {
            val fallback = findPhysicalOsInterface()
            if (fallback != null) {
                ifName = fallback.first
                ifIndex = fallback.second
            }
        }

        val prevName: String
        val prevIndex: Int
        val changed: Boolean
        synchronized(monitorLock) {
            prevName = lastInterfaceName
            prevIndex = lastInterfaceIndex
            activeUnderlyingNetwork = network
            changed = forceEmit || ifName != prevName || ifIndex != prevIndex || isExpensive != lastIsExpensive
        }

        if (!changed) return

        runCatching { onUnderlyingNetworkChanged(network) }
        emitInterfaceUpdate(ifName, ifIndex, isExpensive, false)

        if (prevName.isNotEmpty() && ifName.isNotEmpty() && (ifName != prevName || ifIndex != prevIndex)) {
            onLog("INFO: Network switched $prevName -> $ifName, resetting tunnel sockets")
            resetNetwork()
        }
    }

    private fun emitInterfaceUpdate(
        ifName: String,
        ifIndex: Int,
        isExpensive: Boolean,
        isConstrained: Boolean
    ) {
        val listener = interfaceListener ?: return
        synchronized(monitorLock) {
            lastInterfaceName = ifName
            lastInterfaceIndex = ifIndex
            lastIsExpensive = isExpensive
        }

        if (ifName.isNotEmpty() && ifIndex > 0) {
            onLog("INFO: Default interface -> $ifName (index=$ifIndex, metered=$isExpensive)")
        } else {
            onLog("WARN: No active physical network interface detected")
        }

        val safeIdx = if (ifName.isNotEmpty() && ifIndex > 0) ifIndex else -1
        val methods = listener.javaClass.methods.filter { it.name == "updateDefaultInterface" }
        val invoked = runCatching {
            val m4 = methods.firstOrNull { it.parameterTypes.size == 4 }
            if (m4 != null) {
                m4.invoke(listener, ifName, safeIdx, isExpensive, isConstrained)
                return@runCatching true
            }
            val m3 = methods.firstOrNull { it.parameterTypes.size == 3 }
            if (m3 != null) {
                m3.invoke(listener, ifName, safeIdx, isExpensive)
                return@runCatching true
            }
            val m2 = methods.firstOrNull { it.parameterTypes.size == 2 }
            if (m2 != null) {
                m2.invoke(listener, ifName, safeIdx)
                return@runCatching true
            }
            false
        }.onFailure {
            onLog("WARN: updateDefaultInterface failed: ${unwrap(it).message}")
        }.getOrDefault(false)

        if (!invoked) {
            onLog("WARN: InterfaceUpdateListener.updateDefaultInterface method not found")
        }
    }

    private fun findPhysicalOsInterface(): Pair<String, Int>? {
        return runCatching {
            val rawEnum = NetworkInterface.getNetworkInterfaces() ?: return@runCatching null
            val all = Collections.list(rawEnum)
            val eligible = all.filter { nif ->
                runCatching {
                    nif.isUp &&
                        !nif.isLoopback &&
                        !isTunnelInterfaceName(nif.name) &&
                        nif.index > 0 &&
                        nif.interfaceAddresses.any { ia ->
                            val a = ia.address
                            a != null && !a.isLoopbackAddress && !a.isLinkLocalAddress
                        }
                }.getOrDefault(false)
            }
            val preferred = eligible.firstOrNull { nif ->
                nif.interfaceAddresses.any { it.address is Inet4Address }
            } ?: eligible.firstOrNull()
            preferred?.let { it.name to it.index }
        }.getOrNull()
    }

    private fun isTunnelInterfaceName(rawName: String): Boolean {
        val name = rawName.lowercase()
        return name == "lo" ||
            name.startsWith("tun") ||
            name.startsWith("tap") ||
            name.startsWith("ppp") ||
            name.startsWith("dummy") ||
            name.startsWith("utun") ||
            name.startsWith("ipsec")
    }

    @Suppress("DEPRECATION")
    private fun buildInterfacesIterator(returnType: Class<*>): Any? {
        return runCatching {
            if (!returnType.isInterface) return@runCatching null
            val niClass = Class.forName(LIBBOX_NETWORK_INTERFACE_CLASS)
            val libboxClass = Class.forName(LIBBOX_CLASS)
            val stringIterClass = Class.forName(LIBBOX_STRING_ITERATOR_CLASS)
            val cm = connectivityManager

            val cmNetworks = cm?.let { runCatching { it.allNetworks.toList() }.getOrDefault(emptyList()) }.orEmpty()
            val byName = LinkedHashMap<String, Any>()

            for (net in cmNetworks) {
                val lp = runCatching { cm?.getLinkProperties(net) }.getOrNull() ?: continue
                val caps = runCatching { cm?.getNetworkCapabilities(net) }.getOrNull() ?: continue
                val ifName = lp.interfaceName.orEmpty().trim()
                if (ifName.isEmpty() || isTunnelInterfaceName(ifName)) continue
                val nif = runCatching { NetworkInterface.getByName(ifName) }.getOrNull() ?: continue
                val boxNi = createLibboxNetworkInterface(niClass, libboxClass, stringIterClass, nif, caps) ?: continue
                byName[ifName] = boxNi
            }

            if (byName.isEmpty()) {
                val rawEnum = NetworkInterface.getNetworkInterfaces()
                val all = if (rawEnum != null) Collections.list(rawEnum) else emptyList()
                for (nif in all) {
                    val ok = runCatching { nif.isUp && !nif.isLoopback && !isTunnelInterfaceName(nif.name) && nif.index > 0 }.getOrDefault(false)
                    if (!ok) continue
                    val boxNi = createLibboxNetworkInterface(niClass, libboxClass, stringIterClass, nif, null) ?: continue
                    byName[nif.name] = boxNi
                }
            }

            val items = byName.values.toList()
            var cursor = 0
            Proxy.newProxyInstance(
                returnType.classLoader,
                arrayOf(returnType)
            ) { _, method, _ ->
                when (method.name) {
                    "hasNext" -> cursor < items.size
                    "next" -> if (cursor < items.size) items[cursor++] else null
                    "hashCode" -> System.identityHashCode(items)
                    "equals" -> false
                    "toString" -> "SayebanNetworkInterfaceIterator(${items.size})"
                    else -> defaultReturnValue(method.returnType)
                }
            }
        }.getOrNull()
    }

    private fun createLibboxNetworkInterface(
        niClass: Class<*>,
        libboxClass: Class<*>,
        stringIterClass: Class<*>,
        nif: NetworkInterface,
        caps: NetworkCapabilities?
    ): Any? {
        return runCatching {
            val obj = niClass.getDeclaredConstructor().newInstance()
            val addrs = nif.interfaceAddresses.mapNotNull { ia ->
                val addr = ia.address ?: return@mapNotNull null
                if (addr.isLoopbackAddress) return@mapNotNull null
                val host = addr.hostAddress?.substringBefore('%') ?: return@mapNotNull null
                when (addr) {
                    is Inet4Address, is Inet6Address -> "$host/${ia.networkPrefixLength}"
                    else -> null
                }
            }
            if (addrs.isEmpty()) return@runCatching null

            setReflectProperty(niClass, obj, "setIndex", nif.index)
            setReflectProperty(niClass, obj, "setName", nif.name)
            setReflectProperty(niClass, obj, "setMTU", runCatching { nif.mtu }.getOrDefault(1500).coerceAtLeast(1280))

            var flags = 0
            if (runCatching { nif.isUp }.getOrDefault(false)) flags = flags or 1 // IFF_UP
            if (runCatching { nif.supportsMulticast() }.getOrDefault(false)) flags = flags or 16 // IFF_MULTICAST
            flags = flags or 64 // IFF_RUNNING
            setReflectProperty(niClass, obj, "setFlags", flags)

            val metered = caps != null && !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
            setReflectProperty(niClass, obj, "setMetered", metered)

            val typeConstName = when {
                caps == null -> "InterfaceTypeOther"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "InterfaceTypeWIFI"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "InterfaceTypeCellular"
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "InterfaceTypeEthernet"
                else -> "InterfaceTypeOther"
            }
            val typeVal = runCatching { libboxClass.getField(typeConstName).getInt(null) }.getOrNull()
            if (typeVal != null) {
                setReflectProperty(niClass, obj, "setType", typeVal)
            }

            var idx = 0
            val addrIter = Proxy.newProxyInstance(
                stringIterClass.classLoader,
                arrayOf(stringIterClass)
            ) { _, method, _ ->
                when (method.name) {
                    "hasNext" -> idx < addrs.size
                    "next" -> if (idx < addrs.size) addrs[idx++] else ""
                    "len" -> addrs.size
                    else -> defaultReturnValue(method.returnType)
                }
            }
            niClass.methods.firstOrNull { it.name == "setAddresses" && it.parameterTypes.size == 1 }
                ?.invoke(obj, addrIter)
            obj
        }.getOrNull()
    }

    private fun setReflectProperty(cls: Class<*>, target: Any, setterName: String, value: Any) {
        runCatching {
            val m = cls.methods.firstOrNull { it.name == setterName && it.parameterTypes.size == 1 } ?: return
            m.invoke(target, value)
        }
    }

    private fun readStringBox(target: Any?, methodName: String): String? {
        if (target == null) return null
        return runCatching {
            val res = target.javaClass.getMethod(methodName).invoke(target) ?: return null
            if (res is String) return res.takeIf { it.isNotBlank() }
            // gomobile StringBox exposes getValue(): String
            val value = runCatching { res.javaClass.getMethod("getValue").invoke(res) as? String }.getOrNull()
            (value ?: res.toString()).takeIf { it.isNotBlank() && !it.contains('@') }
        }.getOrNull()
    }

    private fun readIntMethod(target: Any?, vararg names: String): Int? {
        if (target == null) return null
        for (name in names) {
            val value = runCatching { target.javaClass.getMethod(name).invoke(target) }.getOrNull()
            if (value is Number) return value.toInt()
        }
        return null
    }

    private fun readFirstPrefix(target: Any?, methodName: String): String? {
        if (target == null) return null
        return runCatching {
            val iter = target.javaClass.getMethod(methodName).invoke(target) ?: return null
            val hasNext = iter.javaClass.getMethod("hasNext").invoke(iter) as? Boolean ?: false
            if (!hasNext) return null
            val prefix = iter.javaClass.getMethod("next").invoke(iter) ?: return null
            prefix.javaClass.getMethod("string").invoke(prefix)?.toString()
        }.getOrNull()
    }

    private fun defaultReturnValue(type: Class<*>): Any? = when (type) {
        Boolean::class.javaPrimitiveType -> false
        Int::class.javaPrimitiveType -> 0
        Long::class.javaPrimitiveType -> 0L
        Double::class.javaPrimitiveType -> 0.0
        Float::class.javaPrimitiveType -> 0f
        String::class.java -> ""
        else -> null
    }

    companion object {
        private const val LIBBOX_CLASS = "io.nekohasekai.libbox.Libbox"
        private const val PLATFORM_INTERFACE_CLASS = "io.nekohasekai.libbox.PlatformInterface"
        private const val LIBBOX_NETWORK_INTERFACE_CLASS = "io.nekohasekai.libbox.NetworkInterface"
        private const val LIBBOX_STRING_ITERATOR_CLASS = "io.nekohasekai.libbox.StringIterator"
        private val ANSI_ESCAPE_RE = Regex("\u001B\\[[0-9;]*[A-Za-z]")

        fun isAvailable(): Boolean = runCatching {
            Class.forName(LIBBOX_CLASS)
            true
        }.getOrDefault(false)

        fun versionOrEmpty(): String = runCatching {
            val cls = Class.forName(LIBBOX_CLASS)
            cls.getMethod("version").invoke(null)?.toString().orEmpty()
        }.getOrDefault("")
    }
}
