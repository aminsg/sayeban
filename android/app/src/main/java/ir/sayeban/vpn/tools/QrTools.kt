package ir.sayeban.vpn.tools

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.ceil

/**
 * Pure-Kotlin QR Code encoder (Model 2, Byte mode, ECC Level L, Versions 1..10).
 * Zero external dependencies — supports up to ~271 UTF-8 bytes, covering standard proxy URIs and URLs.
 */
object QrEncoder {

    data class VersionInfo(
        val version: Int,
        val size: Int,
        val dataCodewords: Int,
        val ecCodewordsPerBlock: Int,
        val numBlocks: Int,
        val alignmentCenters: IntArray
    )

    // Table from ISO/IEC 18004 for Error Correction Level L (Versions 1..10)
    private val VERSIONS = arrayOf(
        VersionInfo(1, 21, 19, 7, 1, intArrayOf()),
        VersionInfo(2, 25, 34, 10, 1, intArrayOf(6, 18)),
        VersionInfo(3, 29, 55, 15, 1, intArrayOf(6, 22)),
        VersionInfo(4, 33, 80, 20, 1, intArrayOf(6, 26)),
        VersionInfo(5, 37, 108, 26, 1, intArrayOf(6, 30)),
        VersionInfo(6, 41, 136, 18, 2, intArrayOf(6, 34)),
        VersionInfo(7, 45, 156, 20, 2, intArrayOf(6, 22, 38)),
        VersionInfo(8, 49, 194, 24, 2, intArrayOf(6, 24, 42)),
        VersionInfo(9, 53, 232, 30, 2, intArrayOf(6, 26, 46)),
        VersionInfo(10, 57, 274, 18, 4, intArrayOf(6, 28, 50))
    )

    // Version info strings (18 bits) for versions 7..10
    private val VERSION_BITS = mapOf(
        7 to 0x07C94,
        8 to 0x085BC,
        9 to 0x09A99,
        10 to 0x0A4D3
    )

    // GF(256) log / exp tables with primitive polynomial 0x11D
    private val GF_EXP = IntArray(512)
    private val GF_LOG = IntArray(256)

    init {
        var x = 1
        for (i in 0 until 255) {
            GF_EXP[i] = x
            GF_LOG[x] = i
            x = x shl 1
            if (x and 0x100 != 0) x = x xor 0x11D
        }
        for (i in 255 until 512) {
            GF_EXP[i] = GF_EXP[i - 255]
        }
    }

    private fun gfMul(a: Int, b: Int): Int {
        if (a == 0 || b == 0) return 0
        return GF_EXP[GF_LOG[a] + GF_LOG[b]]
    }

    private fun rsGeneratorPoly(degree: Int): IntArray {
        var poly = intArrayOf(1)
        for (i in 0 until degree) {
            val next = IntArray(poly.size + 1)
            val root = GF_EXP[i]
            for (j in poly.indices) {
                next[j] = next[j] xor poly[j]
                next[j + 1] = next[j + 1] xor gfMul(poly[j], root)
            }
            poly = next
        }
        return poly
    }

    private fun rsCompute(data: IntArray, ecLen: Int): IntArray {
        val gen = rsGeneratorPoly(ecLen)
        val rem = IntArray(ecLen)
        for (b in data) {
            val factor = b xor rem[0]
            for (i in 0 until ecLen - 1) {
                rem[i] = rem[i + 1]
            }
            rem[ecLen - 1] = 0
            if (factor != 0) {
                for (i in 0 until ecLen) {
                    rem[i] = rem[i] xor gfMul(gen[i + 1], factor)
                }
            }
        }
        return rem
    }

    /**
     * Returns a square boolean matrix (true = dark module) or null if payload exceeds Version 10-L capacity.
     */
    fun encode(text: String): Array<BooleanArray>? {
        val payload = text.toByteArray(Charsets.UTF_8)
        val version = VERSIONS.firstOrNull { v ->
            val countBits = if (v.version <= 9) 8 else 16
            val neededBits = 4 + countBits + payload.size * 8
            neededBits <= v.dataCodewords * 8
        } ?: return null

        val countBits = if (version.version <= 9) 8 else 16
        val bitBuf = ArrayList<Boolean>(version.dataCodewords * 8)

        fun appendBits(value: Int, count: Int) {
            for (i in count - 1 downTo 0) {
                bitBuf.add(((value ushr i) and 1) == 1)
            }
        }

        // Byte mode indicator = 0100
        appendBits(0b0100, 4)
        appendBits(payload.size, countBits)
        for (b in payload) {
            appendBits(b.toInt() and 0xFF, 8)
        }

        // Terminator up to 4 zero bits
        val totalDataBits = version.dataCodewords * 8
        val termLen = minOf(4, totalDataBits - bitBuf.size)
        repeat(termLen) { bitBuf.add(false) }

        // Pad to byte boundary
        while (bitBuf.size % 8 != 0) bitBuf.add(false)

        // Pad codewords 0xEC, 0x11 alternating
        val padBytes = intArrayOf(0xEC, 0x11)
        var padIdx = 0
        while (bitBuf.size < totalDataBits) {
            appendBits(padBytes[padIdx % 2], 8)
            padIdx++
        }

        // Pack into data codewords
        val dataBytes = IntArray(version.dataCodewords)
        for (i in dataBytes.indices) {
            var v = 0
            for (b in 0 until 8) {
                v = (v shl 1) or if (bitBuf[i * 8 + b]) 1 else 0
            }
            dataBytes[i] = v
        }

        // Split into RS blocks
        val numBlocks = version.numBlocks
        val shortLen = version.dataCodewords / numBlocks
        val extraBlocks = version.dataCodewords % numBlocks
        val dataBlocks = ArrayList<IntArray>(numBlocks)
        val ecBlocks = ArrayList<IntArray>(numBlocks)
        var offset = 0
        for (b in 0 until numBlocks) {
            val len = shortLen + if (b >= numBlocks - extraBlocks) 1 else 0
            val block = IntArray(len)
            dataBytes.copyInto(block, 0, offset, offset + len)
            offset += len
            dataBlocks.add(block)
            ecBlocks.add(rsCompute(block, version.ecCodewordsPerBlock))
        }

        // Interleave data then EC codewords
        val maxDataLen = dataBlocks.maxOf { it.size }
        val stream = ArrayList<Int>(version.dataCodewords + numBlocks * version.ecCodewordsPerBlock)
        for (i in 0 until maxDataLen) {
            for (blk in dataBlocks) {
                if (i < blk.size) stream.add(blk[i])
            }
        }
        for (i in 0 until version.ecCodewordsPerBlock) {
            for (ec in ecBlocks) {
                stream.add(ec[i])
            }
        }

        val streamBits = ArrayList<Boolean>(stream.size * 8 + 8)
        for (cw in stream) {
            for (i in 7 downTo 0) {
                streamBits.add(((cw ushr i) and 1) == 1)
            }
        }

        // Build base matrix with function patterns
        val n = version.size
        val modules = Array(n) { BooleanArray(n) }
        val isFunc = Array(n) { BooleanArray(n) }

        fun setFunc(r: Int, c: Int, dark: Boolean) {
            if (r in 0 until n && c in 0 until n) {
                modules[r][c] = dark
                isFunc[r][c] = true
            }
        }

        fun drawFinder(top: Int, left: Int) {
            for (dr in -1..7) {
                for (dc in -1..7) {
                    val r = top + dr
                    val c = left + dc
                    if (r !in 0 until n || c !in 0 until n) continue
                    val dark = dr in 0..6 && dc in 0..6 && (
                        dr == 0 || dr == 6 || dc == 0 || dc == 6 ||
                            (dr in 2..4 && dc in 2..4)
                        )
                    setFunc(r, c, dark)
                }
            }
        }

        drawFinder(0, 0)
        drawFinder(0, n - 7)
        drawFinder(n - 7, 0)

        // Timing patterns
        for (i in 8 until n - 8) {
            val dark = (i % 2 == 0)
            if (!isFunc[6][i]) setFunc(6, i, dark)
            if (!isFunc[i][6]) setFunc(i, 6, dark)
        }

        // Alignment patterns
        val centers = version.alignmentCenters
        for (cy in centers) {
            for (cx in centers) {
                if ((cy == 6 && cx == 6) ||
                    (cy == 6 && cx == n - 7) ||
                    (cy == n - 7 && cx == 6)
                ) continue
                for (dr in -2..2) {
                    for (dc in -2..2) {
                        val dark = maxOf(kotlin.math.abs(dr), kotlin.math.abs(dc)) != 1
                        setFunc(cy + dr, cx + dc, dark)
                    }
                }
            }
        }

        // Dark module
        setFunc(n - 8, 8, true)

        // Reserve format info areas
        for (i in 0..8) {
            if (!isFunc[8][i]) setFunc(8, i, false)
            if (!isFunc[i][8]) setFunc(i, 8, false)
        }
        for (i in 0..7) {
            if (!isFunc[8][n - 1 - i]) setFunc(8, n - 1 - i, false)
            if (!isFunc[n - 1 - i][8]) setFunc(n - 1 - i, 8, false)
        }

        // Version info (versions >= 7)
        VERSION_BITS[version.version]?.let { bits ->
            for (i in 0 until 18) {
                val dark = ((bits ushr i) and 1) == 1
                val a = n - 11 + (i % 3)
                val b = i / 3
                setFunc(a, b, dark)
                setFunc(b, a, dark)
            }
        }

        // Place data bits in zig-zag columns
        var bitIdx = 0
        var col = n - 1
        var upward = true
        while (col > 0) {
            if (col == 6) col-- // Skip vertical timing column
            for (step in 0 until n) {
                val r = if (upward) n - 1 - step else step
                for (dx in 0..1) {
                    val c = col - dx
                    if (!isFunc[r][c]) {
                        val bit = if (bitIdx < streamBits.size) streamBits[bitIdx] else false
                        bitIdx++
                        modules[r][c] = bit
                    }
                }
            }
            col -= 2
            upward = !upward
        }

        // Evaluate all 8 mask patterns & pick lowest penalty
        var bestMask = 0
        var bestPenalty = Int.MAX_VALUE
        var bestMatrix: Array<BooleanArray>? = null

        for (mask in 0 until 8) {
            val cand = Array(n) { r -> modules[r].clone() }
            for (r in 0 until n) {
                for (c in 0 until n) {
                    if (isFunc[r][c]) continue
                    val invert = when (mask) {
                        0 -> (r + c) % 2 == 0
                        1 -> r % 2 == 0
                        2 -> c % 3 == 0
                        3 -> (r + c) % 3 == 0
                        4 -> ((r / 2) + (c / 3)) % 2 == 0
                        5 -> ((r * c) % 2) + ((r * c) % 3) == 0
                        6 -> (((r * c) % 2) + ((r * c) % 3)) % 2 == 0
                        else -> (((r + c) % 2) + ((r * c) % 3)) % 2 == 0
                    }
                    if (invert) cand[r][c] = !cand[r][c]
                }
            }
            writeFormatInfo(cand, mask)
            val p = penalty(cand)
            if (p < bestPenalty) {
                bestPenalty = p
                bestMask = mask
                bestMatrix = cand
            }
        }
        return bestMatrix ?: run {
            writeFormatInfo(modules, bestMask)
            modules
        }
    }

    // Format info BCH(15,5) masked with 0x5412 for ECC Level L (01) and mask 0..7
    private val FORMAT_INFO_L = intArrayOf(
        0x77C4, 0x72F3, 0x7DAA, 0x789D,
        0x662F, 0x6318, 0x6C41, 0x6976
    )

    private fun writeFormatInfo(m: Array<BooleanArray>, mask: Int) {
        val n = m.size
        val bits = FORMAT_INFO_L[mask and 7]
        for (i in 0..5) m[8][i] = ((bits ushr i) and 1) == 1
        m[8][7] = ((bits ushr 6) and 1) == 1
        m[8][8] = ((bits ushr 7) and 1) == 1
        m[7][8] = ((bits ushr 8) and 1) == 1
        for (i in 9..14) m[14 - i][8] = ((bits ushr i) and 1) == 1

        for (i in 0..7) m[n - 1 - i][8] = ((bits ushr i) and 1) == 1
        for (i in 8..14) m[8][n - 15 + i] = ((bits ushr i) and 1) == 1
        m[n - 8][8] = true
    }

    private fun penalty(m: Array<BooleanArray>): Int {
        val n = m.size
        var score = 0
        // Horizontal and vertical runs
        for (i in 0 until n) {
            var runH = 1
            var runV = 1
            for (j in 1 until n) {
                if (m[i][j] == m[i][j - 1]) runH++ else {
                    if (runH >= 5) score += 3 + (runH - 5)
                    runH = 1
                }
                if (m[j][i] == m[j - 1][i]) runV++ else {
                    if (runV >= 5) score += 3 + (runV - 5)
                    runV = 1
                }
            }
            if (runH >= 5) score += 3 + (runH - 5)
            if (runV >= 5) score += 3 + (runV - 5)
        }
        // 2x2 blocks
        for (r in 0 until n - 1) {
            for (c in 0 until n - 1) {
                val v = m[r][c]
                if (v == m[r][c + 1] && v == m[r + 1][c] && v == m[r + 1][c + 1]) {
                    score += 3
                }
            }
        }
        // Dark ratio balance
        var dark = 0
        for (r in 0 until n) for (c in 0 until n) if (m[r][c]) dark++
        val pct = (dark * 100) / (n * n)
        score += (kotlin.math.abs(pct - 50) / 5) * 10
        return score
    }
}

@Composable
fun QrCodeCanvas(
    content: String,
    size: Dp = 220.dp,
    modifier: Modifier = Modifier
) {
    val matrix = remember(content) { QrEncoder.encode(content) }
    if (matrix == null) {
        Column(
            modifier = modifier
                .size(size)
                .clip(RoundedCornerShape(12.dp))
                .background(Color(0xFFF3F4F6))
                .padding(16.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                "متن طولانی‌تر از ظرفیت QR است",
                color = Color(0xFF374151),
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium
            )
            Spacer(Modifier.height(4.dp))
            Text(
                "از دکمه کپی استفاده کنید (${content.toByteArray().size} بایت)",
                color = Color(0xFF6B7280),
                fontSize = 11.sp
            )
        }
        return
    }

    Canvas(
        modifier = modifier
            .size(size)
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White)
            .padding(12.dp)
    ) {
        val count = matrix.size
        val cell = ceil(minOf(this.size.width, this.size.height) / count.toFloat())
        val actual = minOf(this.size.width, this.size.height) / count.toFloat()
        for (r in 0 until count) {
            for (c in 0 until count) {
                if (matrix[r][c]) {
                    drawRect(
                        color = Color.Black,
                        topLeft = Offset(c * actual, r * actual),
                        size = Size(cell, cell)
                    )
                }
            }
        }
    }
}

@Composable
fun QrCodeDialog(
    title: String,
    payload: String,
    fa: Boolean = true,
    onCopy: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                title,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                QrCodeCanvas(content = payload, size = 228.dp)
                Spacer(Modifier.height(10.dp))
                Text(
                    payload,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        },
        confirmButton = {
            Button(onClick = onCopy) {
                Text(if (fa) "کپی لینک" else "Copy Link")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(if (fa) "بستن" else "Close")
            }
        }
    )
}

@Composable
fun EncryptedQrTransferDialog(
    title: String,
    frames: List<String>,
    fa: Boolean = true,
    onCopyEnvelope: () -> Unit,
    onDismiss: () -> Unit
) {
    val safeFrames = frames.ifEmpty { listOf("") }
    var index by remember(safeFrames) { mutableIntStateOf(0) }
    val clampedIndex = index.coerceIn(0, safeFrames.lastIndex)
    val currentFrame = safeFrames[clampedIndex]

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                title,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                QrCodeCanvas(content = currentFrame, size = 228.dp)
                if (safeFrames.size > 1) {
                    Text(
                        text = if (fa) "بخش ${clampedIndex + 1} از ${safeFrames.size} — همه را به‌ترتیب اسکن کنید"
                        else "Part ${clampedIndex + 1} of ${safeFrames.size} — scan each frame in order",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = { if (clampedIndex > 0) index = clampedIndex - 1 },
                            enabled = clampedIndex > 0,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (fa) "قبلی" else "Prev", fontSize = 12.sp)
                        }
                        Button(
                            onClick = { if (clampedIndex < safeFrames.lastIndex) index = clampedIndex + 1 },
                            enabled = clampedIndex < safeFrames.lastIndex,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (fa) "بعدی" else "Next", fontSize = 12.sp)
                        }
                    }
                } else {
                    Text(
                        text = if (fa) "تک‌فریم — آماده اسکن مستقیم روی دستگاه دیگر"
                        else "Single frame — ready to scan directly",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        },
        confirmButton = {
            Button(onClick = onCopyEnvelope) {
                Text(if (fa) "کپی متن رمز‌شده" else "Copy Encrypted")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(if (fa) "بستن" else "Close")
            }
        }
    )
}
