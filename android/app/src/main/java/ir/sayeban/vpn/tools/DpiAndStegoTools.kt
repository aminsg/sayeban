package ir.sayeban.vpn.tools

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.zip.Deflater
import java.util.zip.Inflater
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

data class FragmentStrategy(
    val id: String,
    val labelFa: String,
    val labelEn: String,
    val chunkSize: Int,
    val delayMs: Long,
    val recordFragment: Boolean
)

data class DpiProbeItem(
    val id: String,
    val labelFa: String,
    val labelEn: String,
    val ok: Boolean,
    val stage: String,
    val tcpMs: Int?,
    val elapsedMs: Int,
    val reason: String
)

data class DpiProfileReport(
    val host: String,
    val port: Int,
    val sni: String,
    val dpiType: String,
    val baseline: DpiProbeItem,
    val strategies: List<DpiProbeItem>,
    val bestStrategy: DpiProbeItem?,
    val recommendFragment: Boolean
)

object DpiAndStegoTools {

    val STRATEGIES = listOf(
        FragmentStrategy("standard", "استاندارد (200ms)", "Standard (200ms)", 32, 25L, false),
        FragmentStrategy("mci_aggressive", "تهاجمی همراه اول (+ Record)", "Mobile Aggressive (+ Record)", 5, 20L, true),
        FragmentStrategy("irancell_balanced", "متعادل ایرانسل (250ms)", "Balanced Mobile (250ms)", 12, 30L, false),
        FragmentStrategy("telecom_deep", "عمیق مخابرات / ADSL (+ Record)", "Deep Telecom (+ Record)", 3, 35L, true)
    )

    suspend fun probeDpiProfile(
        host: String = "1.1.1.1",
        port: Int = 443,
        sni: String = "www.cloudflare.com",
        timeoutMs: Int = 3_000
    ): DpiProfileReport = withContext(Dispatchers.IO) {
        val targetHost = host.trim().ifBlank { "1.1.1.1" }
        val targetPort = port.coerceIn(1, 65535)
        val targetSni = sni.trim().ifBlank { "www.cloudflare.com" }

        val baseline = runTlsProbe(
            id = "baseline",
            labelFa = "بدون Fragment (خام)",
            labelEn = "Baseline (No Fragment)",
            host = targetHost,
            port = targetPort,
            sni = targetSni,
            chunkSize = 0,
            delayMs = 0L,
            recordFragment = false,
            timeoutMs = timeoutMs
        )

        val dpiType = when {
            baseline.ok -> "clean"
            baseline.stage.startsWith("tcp") -> "ip_port_block"
            baseline.stage == "dpi_rst" || baseline.stage == "dpi_fin" -> "sni_rst_injection"
            baseline.stage == "tls_timeout" -> "sni_packet_drop"
            else -> "tls_interference"
        }

        val strategyResults = STRATEGIES.map { st ->
            runTlsProbe(
                id = st.id,
                labelFa = st.labelFa,
                labelEn = st.labelEn,
                host = targetHost,
                port = targetPort,
                sni = targetSni,
                chunkSize = st.chunkSize,
                delayMs = st.delayMs,
                recordFragment = st.recordFragment,
                timeoutMs = timeoutMs
            )
        }

        val best = strategyResults.filter { it.ok }.minByOrNull { it.elapsedMs }
        DpiProfileReport(
            host = targetHost,
            port = targetPort,
            sni = targetSni,
            dpiType = dpiType,
            baseline = baseline,
            strategies = strategyResults,
            bestStrategy = best,
            recommendFragment = !baseline.ok
        )
    }

    private fun runTlsProbe(
        id: String,
        labelFa: String,
        labelEn: String,
        host: String,
        port: Int,
        sni: String,
        chunkSize: Int,
        delayMs: Long,
        recordFragment: Boolean,
        timeoutMs: Int
    ): DpiProbeItem {
        val started = System.nanoTime()
        var tcpMs: Int? = null
        val socket = Socket()
        return try {
            socket.tcpNoDelay = true
            socket.soTimeout = timeoutMs
            socket.connect(InetSocketAddress(host, port), timeoutMs)
            tcpMs = ((System.nanoTime() - started) / 1_000_000L).toInt().coerceAtLeast(1)

            val (record, handshake) = buildProbeClientHello(sni)
            val out = socket.getOutputStream()
            if (chunkSize <= 0) {
                out.write(record)
                out.flush()
            } else {
                val parts = if (recordFragment) splitTlsRecords(handshake, chunkSize)
                else splitRaw(record, chunkSize)
                for (i in parts.indices) {
                    out.write(parts[i])
                    out.flush()
                    if (delayMs > 0 && i < parts.lastIndex) Thread.sleep(delayMs)
                }
            }

            val buf = ByteArray(256)
            val n = socket.getInputStream().read(buf)
            val elapsed = ((System.nanoTime() - started) / 1_000_000L).toInt().coerceAtLeast(1)
            when {
                n <= 0 -> DpiProbeItem(id, labelFa, labelEn, false, "dpi_fin", tcpMs, elapsed, "Connection closed (EOF)")
                buf[0] == 0x16.toByte() && buf[1] == 0x03.toByte() ->
                    DpiProbeItem(id, labelFa, labelEn, true, "server_hello", tcpMs, elapsed, "TLS ServerHello OK")
                buf[0] == 0x15.toByte() ->
                    DpiProbeItem(id, labelFa, labelEn, false, "tls_alert", tcpMs, elapsed, "TLS Alert")
                else ->
                    DpiProbeItem(id, labelFa, labelEn, false, "unexpected", tcpMs, elapsed, "Non-TLS response")
            }
        } catch (t: Throwable) {
            val elapsed = ((System.nanoTime() - started) / 1_000_000L).toInt().coerceAtLeast(1)
            val msg = t.message.orEmpty()
            val stage = when {
                tcpMs == null -> "tcp_error"
                msg.contains("reset", ignoreCase = true) -> "dpi_rst"
                t is java.net.SocketTimeoutException -> "tls_timeout"
                else -> "tls_error"
            }
            DpiProbeItem(id, labelFa, labelEn, false, stage, tcpMs, elapsed, msg.ifBlank { t.javaClass.simpleName })
        } finally {
            runCatching { socket.close() }
        }
    }

    private fun buildProbeClientHello(sni: String): Pair<ByteArray, ByteArray> {
        val hostBytes = sni.toByteArray(Charsets.US_ASCII)
        val sniEntryLen = 3 + hostBytes.size
        val sniExtLen = 2 + sniEntryLen

        val extraExts = byteArrayOf(
            0x00, 0x0b, 0x00, 0x02, 0x01, 0x00,
            0x00, 0x0a, 0x00, 0x06, 0x00, 0x04, 0x00, 0x1d, 0x00, 0x17,
            0x00, 0x10, 0x00, 0x0e, 0x00, 0x0c, 0x02, 0x68, 0x32, 0x08, 0x68, 0x74, 0x74, 0x70, 0x2f, 0x31, 0x2e, 0x31,
            0x00, 0x0d, 0x00, 0x06, 0x00, 0x04, 0x04, 0x03, 0x08, 0x04,
            0x00, 0x2b, 0x00, 0x05, 0x04, 0x03, 0x04, 0x03, 0x03
        )

        val extOut = ByteArrayOutputStream()
        extOut.write(byteArrayOf(0x00, 0x00))
        extOut.write(u16(sniExtLen))
        extOut.write(u16(sniEntryLen))
        extOut.write(0x00)
        extOut.write(u16(hostBytes.size))
        extOut.write(hostBytes)
        extOut.write(extraExts)
        val extensions = extOut.toByteArray()

        val random = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val ciphers = byteArrayOf(
            0x00, 0x0a,
            0x13, 0x01,
            0x13, 0x02,
            0xc0.toByte(), 0x2b,
            0xc0.toByte(), 0x2f,
            0xcc.toByte(), 0xa9.toByte()
        )
        val bodyOut = ByteArrayOutputStream()
        bodyOut.write(byteArrayOf(0x03, 0x03))
        bodyOut.write(random)
        bodyOut.write(0x00)
        bodyOut.write(ciphers)
        bodyOut.write(byteArrayOf(0x01, 0x00))
        bodyOut.write(u16(extensions.size))
        bodyOut.write(extensions)
        val body = bodyOut.toByteArray()

        val hsOut = ByteArrayOutputStream()
        hsOut.write(0x01)
        hsOut.write(byteArrayOf(((body.size shr 16) and 0xFF).toByte(), ((body.size shr 8) and 0xFF).toByte(), (body.size and 0xFF).toByte()))
        hsOut.write(body)
        val handshake = hsOut.toByteArray()

        val recOut = ByteArrayOutputStream()
        recOut.write(byteArrayOf(0x16, 0x03, 0x01))
        recOut.write(u16(handshake.size))
        recOut.write(handshake)
        return recOut.toByteArray() to handshake
    }

    private fun splitTlsRecords(handshake: ByteArray, chunkSize: Int): List<ByteArray> {
        val out = mutableListOf<ByteArray>()
        var i = 0
        val sz = chunkSize.coerceAtLeast(2)
        while (i < handshake.size) {
            val end = (i + sz).coerceAtMost(handshake.size)
            val slice = handshake.copyOfRange(i, end)
            val b = ByteArrayOutputStream()
            b.write(byteArrayOf(0x16, 0x03, 0x01))
            b.write(u16(slice.size))
            b.write(slice)
            out.add(b.toByteArray())
            i = end
        }
        return out
    }

    private fun splitRaw(record: ByteArray, chunkSize: Int): List<ByteArray> {
        val out = mutableListOf<ByteArray>()
        var i = 0
        val sz = chunkSize.coerceAtLeast(2)
        while (i < record.size) {
            val end = (i + sz).coerceAtMost(record.size)
            out.add(record.copyOfRange(i, end))
            i = end
        }
        return out
    }

    private fun u16(v: Int): ByteArray = byteArrayOf(((v shr 8) and 0xFF).toByte(), (v and 0xFF).toByte())

    // --- Steganography cover encoder / decoder (SYBN1 unencrypted compatible with desktop + Android AES-GCM SBK2) ---

    private val MAGIC_PLAIN = "SYBN1".toByteArray(Charsets.US_ASCII)
    private val MAGIC_ENC = "SYBN2".toByteArray(Charsets.US_ASCII)

    fun encodeCover(text: String, password: String = "", format: String = "text"): String {
        val compressed = deflate(text.toByteArray(Charsets.UTF_8))
        val packed = if (password.isBlank()) {
            ByteArrayOutputStream().apply {
                write(MAGIC_PLAIN)
                write(0x00)
                write(compressed)
            }.toByteArray()
        } else {
            val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
            val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
            val key = deriveKey(password, salt)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
            val enc = cipher.doFinal(compressed)
            ByteArrayOutputStream().apply {
                write(MAGIC_ENC)
                write(salt)
                write(iv)
                write(enc)
            }.toByteArray()
        }
        val token = Base64.encodeToString(packed, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return if (format == "json") {
            val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            JSONObject().apply {
                put("schema", "telemetry.report/v2")
                put("generatedAt", iso)
                put("metrics", JSONObject().apply { put("cpu", 14); put("mem", 42); put("latencyMs", 38) })
                put("traceId", token)
            }.toString(2)
        } else {
            "گزارش وضعیت شبکه و هواشناسی روزانه\nوضعیت: پایدار · دمای سرور: ۲۴ درجه\nکد پیگیری: SB-$token"
        }
    }

    fun decodeCover(input: String, password: String = ""): Result<String> = runCatching {
        val raw = input.trim()
        require(raw.isNotEmpty()) { "متن ورودی خالی است" }
        val token = when {
            raw.startsWith("{") -> JSONObject(raw).optString("traceId")
            else -> Regex("""SB-([A-Za-z0-9_-]+)""").find(raw)?.groupValues?.get(1).orEmpty()
        }.ifBlank { error("الگوی پوششی سایه‌بان در متن پیدا نشد") }

        val padded = token.replace('-', '+').replace('_', '/').let {
            it + "=".repeat((4 - it.length % 4) % 4)
        }
        val data = Base64.decode(padded, Base64.DEFAULT)
        require(data.size >= 7) { "داده آسیب دیده است" }

        val header = data.copyOfRange(0, 5)
        when {
            header.contentEquals(MAGIC_PLAIN) && data[5] == 0.toByte() -> {
                String(inflate(data.copyOfRange(6, data.size)), Charsets.UTF_8)
            }
            header.contentEquals(MAGIC_ENC) -> {
                require(password.isNotBlank()) { "این بسته رمزنگاری شده است؛ رمز عبور را وارد کنید" }
                require(data.size > 5 + 16 + 12 + 16) { "بسته رمزنگاری‌شده ناقص است" }
                val salt = data.copyOfRange(5, 21)
                val iv = data.copyOfRange(21, 33)
                val enc = data.copyOfRange(33, data.size)
                val key = deriveKey(password, salt)
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
                val plain = cipher.doFinal(enc)
                String(inflate(plain), Charsets.UTF_8)
            }
            header.contentEquals(MAGIC_PLAIN) && data[5] == 1.toByte() -> {
                error("این بسته با رمزگذاری scrypt دسکتاپ ساخته شده؛ نسخه بدون رمز یا رمزگذاری‌شده اندروید را استفاده کنید")
            }
            else -> error("فرمت استگانوگرافی پشتیبانی نمی‌شود")
        }
    }

    private fun deriveKey(password: String, salt: ByteArray): SecretKeySpec {
        val spec = PBEKeySpec(password.toCharArray(), salt, 65_536, 256)
        val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return SecretKeySpec(raw, "AES")
    }

    private fun deflate(input: ByteArray): ByteArray {
        val d = Deflater(Deflater.DEFAULT_COMPRESSION)
        d.setInput(input)
        d.finish()
        val out = ByteArrayOutputStream()
        val buf = ByteArray(1024)
        while (!d.finished()) {
            val n = d.deflate(buf)
            if (n > 0) out.write(buf, 0, n)
        }
        d.end()
        return out.toByteArray()
    }

    private fun inflate(input: ByteArray): ByteArray {
        val inf = Inflater()
        inf.setInput(input)
        val out = ByteArrayOutputStream()
        val buf = ByteArray(1024)
        while (!inf.finished()) {
            val n = inf.inflate(buf)
            if (n == 0 && inf.needsInput()) break
            if (n > 0) out.write(buf, 0, n)
        }
        inf.end()
        return out.toByteArray()
    }
}
