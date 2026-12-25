package ir.sayeban.vpn.tools

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.security.SecureRandom
import java.util.Base64
import java.util.zip.Deflater
import java.util.zip.Inflater
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Pure-JVM End-to-End Encrypted Sync helper (AES-256-GCM + PBKDF2-HMAC-SHA256).
 * Compatible with offline backup/restore and multi-frame encrypted QR transfer across Sayeban devices.
 */
object CryptoSync {

    private const val MAGIC = "sayeban-e2e-v1"
    const val QR_FRAME_PREFIX = "SYBQR1:"
    private const val COMPRESSED_PREFIX = "z:"
    private const val ITERATIONS = 100_000
    private const val KEY_BITS = 256
    private const val SALT_BYTES = 16
    private const val IV_BYTES = 12
    private const val TAG_BITS = 128
    private val rng = SecureRandom()

    data class QrSyncFrame(
        val index: Int,
        val total: Int,
        val sessionId: String,
        val chunk: String
    )

    private fun deriveKey(password: String, salt: ByteArray, iterations: Int = ITERATIONS): SecretKeySpec {
        val spec = PBEKeySpec(password.toCharArray(), salt, iterations, KEY_BITS)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val bytes = factory.generateSecret(spec).encoded
        spec.clearPassword()
        return SecretKeySpec(bytes, "AES")
    }

    fun encrypt(plainJson: String, password: String): String {
        require(password.length >= 6) { "Password must be at least 6 characters" }
        val salt = ByteArray(SALT_BYTES).also { rng.nextBytes(it) }
        val iv = ByteArray(IV_BYTES).also { rng.nextBytes(it) }
        val key = deriveKey(password, salt)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
        val ct = cipher.doFinal(plainJson.toByteArray(Charsets.UTF_8))
        val b64 = Base64.getEncoder()
        return JSONObject().apply {
            put("v", MAGIC)
            put("iter", ITERATIONS)
            put("salt", b64.encodeToString(salt))
            put("iv", b64.encodeToString(iv))
            put("ct", b64.encodeToString(ct))
        }.toString()
    }

    fun decrypt(payload: String, password: String): String {
        require(password.length >= 6) { "Password must be at least 6 characters" }
        val obj = JSONObject(payload.trim())
        val v = obj.optString("v")
        require(v == MAGIC) { "Unsupported encrypted backup format" }
        val iter = obj.optInt("iter", ITERATIONS).coerceIn(10_000, 500_000)
        val dec = Base64.getDecoder()
        val salt = dec.decode(obj.getString("salt"))
        val iv = dec.decode(obj.getString("iv"))
        val ct = dec.decode(obj.getString("ct"))
        val key = deriveKey(password, salt, iter)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))
        return String(cipher.doFinal(ct), Charsets.UTF_8)
    }

    fun compressText(raw: String): String {
        val input = raw.toByteArray(Charsets.UTF_8)
        val deflater = Deflater(Deflater.BEST_COMPRESSION)
        deflater.setInput(input)
        deflater.finish()
        val out = ByteArrayOutputStream()
        val buf = ByteArray(1024)
        while (!deflater.finished()) {
            val count = deflater.deflate(buf)
            if (count > 0) out.write(buf, 0, count)
        }
        deflater.end()
        return COMPRESSED_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray())
    }

    fun decompressText(raw: String): String {
        if (!raw.startsWith(COMPRESSED_PREFIX)) return raw
        val bytes = Base64.getUrlDecoder().decode(raw.removePrefix(COMPRESSED_PREFIX))
        val inflater = Inflater()
        inflater.setInput(bytes)
        val out = ByteArrayOutputStream()
        val buf = ByteArray(1024)
        while (!inflater.finished()) {
            val count = inflater.inflate(buf)
            if (count == 0 && inflater.needsInput()) break
            if (count > 0) out.write(buf, 0, count)
        }
        inflater.end()
        return String(out.toByteArray(), Charsets.UTF_8)
    }

    /**
     * Splits an encrypted payload into camera-friendly QR frames (`SYBQR1:idx/total:sid:chunk`).
     * Each frame stays well below QR Version 10-L (~271 bytes) capacity.
     */
    fun splitForQr(encryptedPayload: String, chunkSize: Int = 180): List<String> {
        val safeChunk = chunkSize.coerceIn(80, 220)
        val sid = buildString {
            val hex = "0123456789abcdef"
            repeat(6) { append(hex[rng.nextInt(hex.length)]) }
        }
        val chunks = encryptedPayload.chunked(safeChunk)
        val total = chunks.size.coerceAtLeast(1)
        return chunks.mapIndexed { idx, part ->
            "$QR_FRAME_PREFIX${idx + 1}/$total:$sid:$part"
        }
    }

    fun parseQrFrame(raw: String): QrSyncFrame? {
        val trimmed = raw.trim()
        if (!trimmed.startsWith(QR_FRAME_PREFIX)) return null
        val rest = trimmed.removePrefix(QR_FRAME_PREFIX)
        val firstColon = rest.indexOf(':')
        if (firstColon <= 0) return null
        val secondColon = rest.indexOf(':', firstColon + 1)
        if (secondColon <= firstColon + 1) return null
        val indexTotal = rest.substring(0, firstColon).split("/")
        if (indexTotal.size != 2) return null
        val idx = indexTotal[0].toIntOrNull() ?: return null
        val total = indexTotal[1].toIntOrNull() ?: return null
        if (idx !in 1..total || total !in 1..64) return null
        val sid = rest.substring(firstColon + 1, secondColon).trim()
        if (sid.isEmpty()) return null
        val chunk = rest.substring(secondColon + 1)
        return QrSyncFrame(index = idx, total = total, sessionId = sid, chunk = chunk)
    }

    fun reassembleQrFrames(frames: List<QrSyncFrame>): String? {
        if (frames.isEmpty()) return null
        val first = frames.first()
        val matching = frames.filter { it.sessionId == first.sessionId && it.total == first.total }
            .associateBy { it.index }
        if (matching.size < first.total) return null
        return buildString {
            for (i in 1..first.total) {
                val part = matching[i]?.chunk ?: return null
                append(part)
            }
        }
    }

    /**
     * Compresses JSON, encrypts with AES-256-GCM, and splits into scannable `SYBQR1:` QR frames.
     */
    fun buildEncryptedQrFrames(plainJson: String, password: String, chunkSize: Int = 180): Pair<String, List<String>> {
        val compressed = compressText(plainJson)
        val envelope = encrypt(compressed, password)
        return envelope to splitForQr(envelope, chunkSize)
    }

    /**
     * Decrypts either a raw `sayeban-e2e-v1` JSON envelope or a compressed payload produced by [buildEncryptedQrFrames].
     */
    fun decodeEncryptedQrPayload(envelope: String, password: String): String {
        val decrypted = decrypt(envelope, password)
        return decompressText(decrypted)
    }

    /**
     * Redacts UUIDs, passwords, tokens, and proxy URIs from diagnostic text before copying/sharing.
     */
    fun redactDiagnostics(raw: String): String {
        var out = raw
        out = Regex("""(?i)(vless|vmess|trojan|ss|ssr|hy2|hysteria2|tuic|wg|wireguard)://[^\s"'<>]+""")
            .replace(out) { "${it.groupValues[1]}://[REDACTED]" }
        out = Regex("""(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b""")
            .replace(out, "[UUID-REDACTED]")
        out = Regex("""(?i)(token|password|passwd|secret|api[_-]?key|authorization|bearer)["'=:\s]+[^\s"',;&}]+""")
            .replace(out) { "${it.groupValues[1]}=[REDACTED]" }
        return out
    }
}
