package ir.sayeban.vpn.ui

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingDown
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.ui.theme.AirAmber
import ir.sayeban.vpn.ui.theme.AirCyan
import ir.sayeban.vpn.ui.theme.AirEmerald
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
import java.util.Locale
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun SayebanSpeedometerGauge(
    phase: TunnelPhase,
    displayMbps: Double,
    centerTitle: String,
    centerSubtitle: String,
    maxScaleMbps: Double = 220.0,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val style = LocalSayebanStyle.current
    val normalized = (displayMbps / maxScaleMbps).toFloat().coerceIn(0f, 1f)
    val targetFraction = when {
        displayMbps > 0.05 -> normalized
        phase == TunnelPhase.CONNECTED -> 0.52f
        phase == TunnelPhase.CONNECTING -> 0.28f
        else -> 0.0f
    }

    val animatedFraction by animateFloatAsState(
        targetValue = targetFraction,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessVeryLow
        ),
        label = "gaugeFraction"
    )

    val arcAccent by animateColorAsState(
        targetValue = when (phase) {
            TunnelPhase.CONNECTED -> AirEmerald
            TunnelPhase.CONNECTING -> AirAmber
            TunnelPhase.ERROR -> RedErr
            TunnelPhase.DISCONNECTED -> if (style.isAirTheme) AirCyan else style.secondaryColor
        },
        animationSpec = tween(420, easing = FastOutSlowInEasing),
        label = "gaugeArcColor"
    )

    val trackColor = if (style.isLight) Color(0xFFE4ECF4) else Color(0xFF223042)
    val tickColor = if (style.isLight) Color(0xFF94A3B8) else Color(0xFF64748B)
    val labelColor = if (style.isLight) Color(0xFF334155) else Color(0xFFCBD5E1)
    val hubFill = if (style.isLight) Color(0xFFFFFFFF) else Color(0xFF182433)
    val hubRing = if (style.isLight) Color(0xFFDCE5EF) else Color(0xFF2E3F54)
    val needleColor = AirAmber

    Box(
        modifier = modifier
            .size(276.dp)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height
            val cx = w / 2f
            val cy = h / 2f + 10.dp.toPx()
            val outerR = minOf(w, h) * 0.44f
            val trackR = outerR - 10.dp.toPx()
            val tickOuterR = trackR - 10.dp.toPx()
            val tickLabelR = tickOuterR - 20.dp.toPx()

            val startAngle = 140f
            val totalSweep = 260f

            // Soft radial backdrop halo
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(arcAccent.copy(alpha = 0.14f), Color.Transparent),
                    center = Offset(cx, cy),
                    radius = outerR * 1.18f
                ),
                radius = outerR * 1.18f,
                center = Offset(cx, cy)
            )

            // Subtle outer ring arc
            drawArc(
                color = trackColor,
                startAngle = startAngle,
                sweepAngle = totalSweep,
                useCenter = false,
                topLeft = Offset(cx - outerR, cy - outerR),
                size = Size(outerR * 2f, outerR * 2f),
                style = Stroke(width = 6.dp.toPx(), cap = StrokeCap.Round)
            )

            // Active glowing progress arc
            val activeSweep = (totalSweep * animatedFraction).coerceAtLeast(if (phase == TunnelPhase.DISCONNECTED && displayMbps <= 0.05) 38f else 12f)
            drawArc(
                brush = Brush.sweepGradient(
                    0f to AirCyan,
                    0.5f to arcAccent,
                    1f to AirAmber
                ),
                startAngle = startAngle,
                sweepAngle = activeSweep,
                useCenter = false,
                topLeft = Offset(cx - outerR, cy - outerR),
                size = Size(outerR * 2f, outerR * 2f),
                style = Stroke(width = 6.5.dp.toPx(), cap = StrokeCap.Round)
            )

            // Subtle inner track circle outline
            drawArc(
                color = trackColor.copy(alpha = 0.7f),
                startAngle = startAngle,
                sweepAngle = totalSweep,
                useCenter = false,
                topLeft = Offset(cx - trackR, cy - trackR),
                size = Size(trackR * 2f, trackR * 2f),
                style = Stroke(width = 1.5.dp.toPx(), cap = StrokeCap.Round)
            )

            // Tick marks and numeric labels (0 .. 220 MAX)
            val tickPaint = Paint().apply {
                isAntiAlias = true
                textAlign = Paint.Align.CENTER
                textSize = 10.sp.toPx()
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                color = labelColor.toArgb()
            }

            val majorCount = 11 // 0, 20, 40, ..., 220
            val minorPerMajor = 4
            val totalTicks = majorCount * minorPerMajor
            for (i in 0..totalTicks) {
                val frac = i.toFloat() / totalTicks.toFloat()
                val angleDeg = startAngle + totalSweep * frac
                val rad = angleDeg * (PI / 180.0)
                val isMajor = i % minorPerMajor == 0
                val innerR = if (isMajor) tickOuterR - 10.dp.toPx() else tickOuterR - 5.dp.toPx()
                val x1 = cx + (tickOuterR * cos(rad)).toFloat()
                val y1 = cy + (tickOuterR * sin(rad)).toFloat()
                val x2 = cx + (innerR * cos(rad)).toFloat()
                val y2 = cy + (innerR * sin(rad)).toFloat()
                drawLine(
                    color = if (frac <= animatedFraction) arcAccent else tickColor.copy(alpha = if (isMajor) 0.9f else 0.45f),
                    start = Offset(x1, y1),
                    end = Offset(x2, y2),
                    strokeWidth = if (isMajor) 2.2.dp.toPx() else 1.2.dp.toPx(),
                    cap = StrokeCap.Round
                )

                if (isMajor) {
                    val idx = i / minorPerMajor
                    val lbl = if (idx == majorCount) "MAX" else (idx * 20).toString()
                    val lx = cx + (tickLabelR * cos(rad)).toFloat()
                    val ly = cy + (tickLabelR * sin(rad)).toFloat() + 4.dp.toPx()
                    drawContext.canvas.nativeCanvas.drawText(lbl, lx, ly, tickPaint)
                }
            }

            // Tapered warm amber needle
            val needleAngleDeg = startAngle + totalSweep * animatedFraction
            val nRad = needleAngleDeg * (PI / 180.0)
            val tipR = tickOuterR - 6.dp.toPx()
            val tailR = 14.dp.toPx()
            val perpRad = nRad + PI / 2.0
            val halfBase = 4.5.dp.toPx()

            val tipX = cx + (tipR * cos(nRad)).toFloat()
            val tipY = cy + (tipR * sin(nRad)).toFloat()
            val baseX1 = cx + (halfBase * cos(perpRad)).toFloat()
            val baseY1 = cy + (halfBase * sin(perpRad)).toFloat()
            val baseX2 = cx - (halfBase * cos(perpRad)).toFloat()
            val baseY2 = cy - (halfBase * sin(perpRad)).toFloat()
            val tailX = cx - (tailR * cos(nRad)).toFloat()
            val tailY = cy - (tailR * sin(nRad)).toFloat()

            val needlePath = Path().apply {
                moveTo(tipX, tipY)
                lineTo(baseX1, baseY1)
                lineTo(tailX, tailY)
                lineTo(baseX2, baseY2)
                close()
            }
            // Needle soft shadow
            drawPath(
                path = needlePath,
                color = Color.Black.copy(alpha = 0.14f)
            )
            drawPath(
                path = needlePath,
                brush = Brush.linearGradient(
                    colors = listOf(Color(0xFFFFC14D), needleColor, Color(0xFFD97706)),
                    start = Offset(tailX, tailY),
                    end = Offset(tipX, tipY)
                )
            )

            // Center metallic hub
            drawCircle(color = hubRing, radius = 21.dp.toPx(), center = Offset(cx, cy))
            drawCircle(color = hubFill, radius = 16.dp.toPx(), center = Offset(cx, cy))
            drawCircle(color = arcAccent.copy(alpha = 0.25f), radius = 11.dp.toPx(), center = Offset(cx, cy))
            drawCircle(color = hubFill, radius = 7.dp.toPx(), center = Offset(cx, cy))
        }

        // Brand title above center hub
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 74.dp)
        ) {
            Text(
                text = centerTitle,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 18.sp,
                color = MaterialTheme.colorScheme.onSurface
            )
        }

        // Readout tucked cleanly below center hub
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 26.dp)
        ) {
            Text(
                text = centerSubtitle,
                fontSize = 13.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = arcAccent,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun SignalBarsIndicator(
    pingMs: Int?,
    modifier: Modifier = Modifier
) {
    val activeBars = when {
        pingMs == null || pingMs <= 0 -> 0
        pingMs < 180 -> 3
        pingMs < 420 -> 2
        else -> 1
    }
    val activeColor = when (activeBars) {
        3 -> AirEmerald
        2 -> AmberWarn
        1 -> RedErr
        else -> Color(0xFFCBD5E1)
    }
    val dimColor = if (LocalSayebanStyle.current.isLight) Color(0xFFD9E2EC) else Color(0xFF2D3A4B)

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.spacedBy(2.5.dp)
    ) {
        listOf(6.dp, 10.dp, 14.dp).forEachIndexed { idx, h ->
            Box(
                modifier = Modifier
                    .width(3.5.dp)
                    .height(h)
                    .clip(RoundedCornerShape(2.dp))
                    .background(if (idx < activeBars) activeColor else dimColor)
            )
        }
    }
}

@Composable
fun MetricTelemetryTray(
    packetLossPct: Int?,
    latencyMs: Int?,
    jitterMs: Int?,
    fa: Boolean,
    modifier: Modifier = Modifier
) {
    val style = LocalSayebanStyle.current
    val dividerColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(26.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
        shadowElevation = if (style.isLight) 4.dp else 0.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Subtle aqua highlight bar at top center (matching reference design)
            Box(
                modifier = Modifier
                    .align(Alignment.CenterHorizontally)
                    .width(64.dp)
                    .height(3.5.dp)
                    .clip(RoundedCornerShape(bottomStart = 4.dp, bottomEnd = 4.dp))
                    .background(
                        Brush.horizontalGradient(
                            listOf(Color.Transparent, AirCyan, Color.Transparent)
                        )
                    )
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                TelemetryMetricCell(
                    modifier = Modifier.weight(1f),
                    icon = Icons.AutoMirrored.Rounded.TrendingDown,
                    label = if (fa) "اتلاف بسته" else "Packet loss",
                    value = packetLossPct?.let { String.format(Locale.US, "%d.00%%", it) } ?: "—"
                )
                Box(modifier = Modifier.width(1.dp).height(40.dp).background(dividerColor))
                TelemetryMetricCell(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.Speed,
                    label = if (fa) "تأخیر" else "Latency",
                    value = latencyMs?.let { "${it} ms" } ?: "—"
                )
                Box(modifier = Modifier.width(1.dp).height(40.dp).background(dividerColor))
                TelemetryMetricCell(
                    modifier = Modifier.weight(1f),
                    icon = Icons.Rounded.GraphicEq,
                    label = if (fa) "جیتر" else "Jitter",
                    value = jitterMs?.let { "${it} ms" } ?: "—"
                )
            }
        }
    }
}

@Composable
private fun TelemetryMetricCell(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    label: String,
    value: String
) {
    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.size(18.dp)
        )
        Text(
            text = label,
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1
        )
        Text(
            text = value,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1
        )
    }
}

@Composable
fun CircularIconBadge(
    icon: ImageVector,
    tint: Color,
    size: Dp = 36.dp,
    iconSize: Dp = 18.dp
) {
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(tint.copy(alpha = 0.14f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(iconSize)
        )
    }
}

@Composable
fun PingSparkline(
    samples: List<Int>,
    modifier: Modifier = Modifier
) {
    val clean = samples.takeLast(12)
    if (clean.size < 2) return
    val valid = clean.filter { it > 0 }
    val latest = clean.lastOrNull()
    val strokeColor = when {
        latest == null || latest <= 0 -> RedErr
        latest < 180 -> AirEmerald
        latest < 420 -> AmberWarn
        else -> RedErr
    }
    val minVal = valid.minOrNull()?.toFloat() ?: 0f
    val maxVal = valid.maxOrNull()?.toFloat()?.coerceAtLeast(minVal + 20f) ?: 100f
    val range = (maxVal - minVal).coerceAtLeast(1f)

    Canvas(
        modifier = modifier
            .width(54.dp)
            .height(20.dp)
    ) {
        val w = size.width
        val h = size.height
        val pad = 2.dp.toPx()
        val innerH = (h - pad * 2f).coerceAtLeast(2f)
        val stepX = if (clean.size > 1) (w - pad * 2f) / (clean.size - 1) else 0f

        val linePath = Path()
        val fillPath = Path()
        var started = false
        var lastX = pad
        var lastY = h - pad

        clean.forEachIndexed { idx, value ->
            val x = pad + stepX * idx
            val y = if (value > 0) {
                val norm = ((value - minVal) / range).coerceIn(0f, 1f)
                // Faster (lower ms) appears higher on the sparkline
                pad + norm * innerH
            } else {
                h - pad
            }
            if (!started) {
                linePath.moveTo(x, y)
                fillPath.moveTo(x, h)
                fillPath.lineTo(x, y)
                started = true
            } else {
                linePath.lineTo(x, y)
                fillPath.lineTo(x, y)
            }
            lastX = x
            lastY = y
            if (value <= 0) {
                drawCircle(color = RedErr, radius = 2.dp.toPx(), center = Offset(x, h - pad))
            }
        }
        fillPath.lineTo(lastX, h)
        fillPath.close()

        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                colors = listOf(strokeColor.copy(alpha = 0.28f), Color.Transparent)
            )
        )
        drawPath(
            path = linePath,
            color = strokeColor,
            style = Stroke(width = 1.6.dp.toPx(), cap = StrokeCap.Round)
        )
        if ((latest ?: -1) > 0) {
            drawCircle(color = strokeColor, radius = 2.2.dp.toPx(), center = Offset(lastX, lastY))
        }
    }
}
