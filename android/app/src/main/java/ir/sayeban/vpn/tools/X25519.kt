package ir.sayeban.vpn.tools

import android.util.Base64
import java.math.BigInteger
import java.security.SecureRandom

/**
 * Pure-Kotlin RFC 7748 Curve25519 (X25519) keypair generator.
 * Zero external dependencies and compatible with Android minSdk 23+.
 */
object X25519 {

    private val P: BigInteger = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19))
    private val A24: BigInteger = BigInteger.valueOf(121665)
    private val BASE_POINT = ByteArray(32).also { it[0] = 9 }

    data class KeyPair(val privateKeyBase64: String, val publicKeyBase64: String)

    fun generateKeyPair(): KeyPair {
        val priv = ByteArray(32)
        SecureRandom().nextBytes(priv)
        clamp(priv)
        val pub = scalarMult(priv, BASE_POINT)
        return KeyPair(
            privateKeyBase64 = Base64.encodeToString(priv, Base64.NO_WRAP),
            publicKeyBase64 = Base64.encodeToString(pub, Base64.NO_WRAP)
        )
    }

    private fun clamp(k: ByteArray) {
        k[0] = (k[0].toInt() and 248).toByte()
        k[31] = (k[31].toInt() and 127).toByte()
        k[31] = (k[31].toInt() or 64).toByte()
    }

    fun scalarMult(scalar: ByteArray, uBytes: ByteArray): ByteArray {
        val k = scalar.copyOf(32)
        clamp(k)
        val u = uBytes.copyOf(32)
        u[31] = (u[31].toInt() and 127).toByte()

        val x1 = decodeLittleEndian(u).mod(P)
        var x2 = BigInteger.ONE
        var z2 = BigInteger.ZERO
        var x3 = x1
        var z3 = BigInteger.ONE
        var swap = 0

        for (t in 254 downTo 0) {
            val kt = ((k[t ushr 3].toInt() ushr (t and 7)) and 1)
            swap = swap xor kt
            if (swap != 0) {
                var tmp = x2; x2 = x3; x3 = tmp
                tmp = z2; z2 = z3; z3 = tmp
            }
            swap = kt

            val a = add(x2, z2)
            val aa = mul(a, a)
            val b = sub(x2, z2)
            val bb = mul(b, b)
            val e = sub(aa, bb)
            val c = add(x3, z3)
            val d = sub(x3, z3)
            val da = mul(d, a)
            val cb = mul(c, b)

            val daPlusCb = add(da, cb)
            val daMinusCb = sub(da, cb)
            x3 = mul(daPlusCb, daPlusCb)
            z3 = mul(x1, mul(daMinusCb, daMinusCb))
            x2 = mul(aa, bb)
            z2 = mul(e, add(aa, mul(A24, e)))
        }

        if (swap != 0) {
            val tmpX = x2; x2 = x3; x3 = tmpX
            val tmpZ = z2; z2 = z3; z3 = tmpZ
        }

        val invZ2 = z2.modPow(P.subtract(BigInteger.valueOf(2)), P)
        val res = mul(x2, invZ2)
        return encodeLittleEndian(res)
    }

    private fun add(a: BigInteger, b: BigInteger): BigInteger = a.add(b).mod(P)
    private fun sub(a: BigInteger, b: BigInteger): BigInteger = a.subtract(b).mod(P)
    private fun mul(a: BigInteger, b: BigInteger): BigInteger = a.multiply(b).mod(P)

    private fun decodeLittleEndian(bytes: ByteArray): BigInteger {
        val rev = ByteArray(bytes.size + 1) // leading 0 ensures positive sign
        for (i in bytes.indices) {
            rev[bytes.size - i] = bytes[i]
        }
        return BigInteger(rev)
    }

    private fun encodeLittleEndian(v: BigInteger): ByteArray {
        val out = ByteArray(32)
        val mag = v.mod(P).toByteArray()
        var outIdx = 0
        for (i in mag.size - 1 downTo 0) {
            if (outIdx >= 32) break
            out[outIdx++] = mag[i]
        }
        return out
    }
}
