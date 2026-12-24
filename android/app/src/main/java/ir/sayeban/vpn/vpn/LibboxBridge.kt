package ir.sayeban.vpn.vpn

import android.content.Context
import android.util.Log
import java.io.File
import java.lang.reflect.InvocationHandler
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy

/**
 * Dynamic bridge to SagerNet/sing-box's `io.nekohasekai.libbox` Android AAR.
 *
 * Uses reflection + JDK dynamic Proxy so the Android project compiles cleanly
 * across sing-box releases, unwraps InvocationTargetException for real error messages,
 * and properly reads StringBox values returned by TunOptions.
 */
class LibboxBridge(
    private val context: Context,
    private val onProtectFd: (Int) -> Boolean,
    private val onOpenTun: (mtu: Int, ipv4Address: String?, ipv6Address: String?, dnsServer: String?) -> Int,
    private val onLog: (String) -> Unit
) {

    private var activeService: Any? = null
    private var setupDone = false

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
            "useProcFS" -> false
            "underNetworkExtension" -> false
            "includeAllNetworks" -> false
            "findConnectionOwner" -> -1
            "packageNameByUid" -> ""
            "uidByPackageName" -> -1
            "writeLog" -> {
                val msg = args?.firstOrNull()?.toString().orEmpty()
                if (msg.isNotBlank()) {
                    Log.d("SayebanLibbox", msg)
                    onLog(msg)
                }
                null
            }
            "clearDNSCache",
            "startDefaultInterfaceMonitor",
            "closeDefaultInterfaceMonitor",
            "sendNotification" -> null
            "hashCode" -> System.identityHashCode(this)
            "equals" -> false
            "toString" -> "SayebanPlatformInterface"
            else -> defaultReturnValue(method.returnType)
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
