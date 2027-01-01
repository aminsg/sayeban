package ir.sayeban.vpn.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Info
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RssFeed
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Science
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material.icons.rounded.VpnKey
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.ui.platform.LocalContext
import ir.sayeban.vpn.data.SpeedTestResult
import ir.sayeban.vpn.data.TcpProbeResult
import ir.sayeban.vpn.model.SAYEBAN_SCENARIO_PRESETS
import ir.sayeban.vpn.tools.CryptoSync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.BuildConfig
import ir.sayeban.vpn.model.EngineCore
import ir.sayeban.vpn.model.InstalledAppInfo
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitDnsConfig
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.model.TunnelPhase
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.Wifi
import ir.sayeban.vpn.model.TunnelState
import ir.sayeban.vpn.ui.theme.ACCENT_SWATCHES
import ir.sayeban.vpn.ui.theme.AirAmber
import ir.sayeban.vpn.ui.theme.AirCyan
import ir.sayeban.vpn.ui.theme.AirEmerald
import ir.sayeban.vpn.ui.theme.AirSlatePill
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
import ir.sayeban.vpn.ui.theme.SAYEBAN_AIR_PRESETS
import ir.sayeban.vpn.ui.theme.SAYEBAN_THEME_PRESETS
import ir.sayeban.vpn.ui.theme.TealAccent
import ir.sayeban.vpn.ui.theme.parseHexColor
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun HomeScreen(
    tunnel: TunnelState,
    selectedNode: NodeItem?,
    nodeCount: Int,
    subCount: Int,
    fastestPingMs: Int?,
    routingMode: RoutingMode,
    busyTesting: Boolean,
    speedTestBusy: Boolean = false,
    speedTestResult: SpeedTestResult? = null,
    tcpProbeResult: TcpProbeResult? = null,
    benchmarkBusy: Boolean = false,
    benchmarkResults: List<NodeBenchmarkResult> = emptyList(),
    fa: Boolean,
    onToggleConnect: () -> Unit,
    onPingSelected: () -> Unit,
    onHttpPing: () -> Unit = {},
    onRunSpeedTest: () -> Unit = {},
    onRunTopBenchmark: () -> Unit = {},
    onSelectFastest: () -> Unit,
    onImportClipboard: () -> Unit,
    onGoNodes: () -> Unit,
    onGoSubs: () -> Unit,
    onGoLogs: () -> Unit,
    onApplyScenarioPreset: (String) -> Unit = {},
    fakeIpEnabled: Boolean = false,
    fragmentEnabled: Boolean = false,
    blockQuic: Boolean = false,
    geoRulesEnabled: Boolean = true,
    srsCachedLabel: String = "",
    onToggleFakeIp: () -> Unit = {},
    onToggleFragment: () -> Unit = {},
    onToggleBlockQuic: () -> Unit = {},
    onRefreshSrs: () -> Unit = {},
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val style = LocalSayebanStyle.current
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(tunnel.phase, tunnel.connectedSinceMs) {
        while (tunnel.phase == TunnelPhase.CONNECTED && tunnel.connectedSinceMs > 0L) {
            nowMs = System.currentTimeMillis()
            delay(1_000L)
        }
    }

    val ringColor by animateColorAsState(
        targetValue = when (tunnel.phase) {
            TunnelPhase.CONNECTED -> GreenOk
            TunnelPhase.CONNECTING -> AmberWarn
            TunnelPhase.ERROR -> RedErr
            TunnelPhase.DISCONNECTED -> MaterialTheme.colorScheme.primary
        },
        animationSpec = tween(350),
        label = "ringColor"
    )

    val infiniteTransition = rememberInfiniteTransition(label = "pulse")
    val pulseScale by infiniteTransition.animateFloat(
        initialValue = 1f,
        targetValue = if (tunnel.phase == TunnelPhase.CONNECTED || tunnel.phase == TunnelPhase.CONNECTING) 1.12f else 1.04f,
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = if (tunnel.phase == TunnelPhase.CONNECTING) 900 else 1900,
                easing = FastOutSlowInEasing
            ),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseScale"
    )
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.28f,
        targetValue = 0.06f,
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = if (tunnel.phase == TunnelPhase.CONNECTING) 900 else 1900,
                easing = FastOutSlowInEasing
            ),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseAlpha"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Engine readiness banner when libbox.aar is not embedded
        if (!tunnel.engineAvailable) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = AmberWarn.copy(alpha = 0.14f)),
                border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.45f)),
                shape = RoundedCornerShape(14.dp)
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = AmberWarn)
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = if (fa) {
                            "هسته libbox.aar در این APK قرار ندارد. نسخه ساخته‌شده از GitHub Actions را نصب کنید."
                        } else {
                            "libbox.aar is missing from this APK. Install the build from GitHub Actions."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        // Top IP & Engine Strip (inspired by modern airy VPN reference)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = if (fa) "آدرس IP شما" else "Your IP address",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = tunnel.exitIp.ifBlank { speedTestResult?.exitIp.orEmpty() }.ifBlank {
                        if (tunnel.phase == TunnelPhase.CONNECTED) (if (fa) "در حال بررسی..." else "Resolving...") else "—"
                    },
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = AirCyan.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, AirCyan.copy(alpha = 0.4f)),
                modifier = Modifier.clickable(onClick = onGoLogs)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(ringColor)
                    )
                    Text(
                        text = if (tunnel.engineAvailable) tunnel.engineVersion.ifBlank { "libbox" } else "No Core",
                        color = if (style.isLight) Color(0xFF0E7490) else AirCyan,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        // Top Download / Upload Mbps Header (matching reference speed screen)
        val liveDlMbps = if (speedTestBusy || (speedTestResult?.downloadMbps ?: 0.0) > 0.05) {
            speedTestResult?.downloadMbps ?: 0.0
        } else {
            (tunnel.rxSpeedBps * 8.0) / 1_000_000.0
        }
        val liveUlMbps = if (speedTestBusy || (speedTestResult?.uploadMbps ?: 0.0) > 0.05) {
            speedTestResult?.uploadMbps ?: 0.0
        } else {
            (tunnel.txSpeedBps * 8.0) / 1_000_000.0
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircularIconBadge(icon = Icons.Rounded.ArrowDownward, tint = AirEmerald, size = 34.dp, iconSize = 17.dp)
                Column {
                    Text(if (fa) "دانلود" else "Download", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        text = "${String.format(Locale.US, "%.2f", liveDlMbps)} Mbps",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.ExtraBold,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
            Box(modifier = Modifier.width(1.dp).height(28.dp).background(MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CircularIconBadge(icon = Icons.Rounded.ArrowUpward, tint = AirCyan, size = 34.dp, iconSize = 17.dp)
                Column {
                    Text(if (fa) "آپلود" else "Upload", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        text = "${String.format(Locale.US, "%.2f", liveUlMbps)} Mbps",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.ExtraBold,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }

        Spacer(Modifier.height(4.dp))

        // Animated Canvas Semicircular Speedometer Gauge (Tap to Connect/Disconnect)
        val gaugeSubtitle = when {
            speedTestBusy && speedTestResult?.phase == "download" -> "${String.format(Locale.US, "%.1f", liveDlMbps)} Mbps ↓"
            speedTestBusy && speedTestResult?.phase == "upload" -> "${String.format(Locale.US, "%.1f", liveUlMbps)} Mbps ↑"
            speedTestBusy -> if (fa) "در حال سنجش..." else "Testing..."
            tunnel.phase == TunnelPhase.CONNECTED && tunnel.connectedSinceMs > 0L ->
                formatDuration((nowMs - tunnel.connectedSinceMs).coerceAtLeast(0L) / 1000L)
            tunnel.phase == TunnelPhase.CONNECTING -> if (fa) "در حال اتصال..." else "Connecting..."
            (speedTestResult?.downloadMbps ?: 0.0) > 0.05 -> "${String.format(Locale.US, "%.1f", speedTestResult!!.downloadMbps)} Mbps"
            else -> if (fa) "برای اتصال لمس کنید" else "Tap to Connect"
        }

        SayebanSpeedometerGauge(
            phase = tunnel.phase,
            displayMbps = maxOf(liveDlMbps, liveUlMbps),
            centerTitle = if (fa) "سایه‌بان" else "Sayeban",
            centerSubtitle = gaugeSubtitle,
            onClick = onToggleConnect
        )

        // Centered Status Check Row
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            val statusColor = when {
                tunnel.phase == TunnelPhase.CONNECTED -> AirEmerald
                tunnel.phase == TunnelPhase.ERROR -> RedErr
                speedTestResult?.ok == true -> AirEmerald
                else -> MaterialTheme.colorScheme.onSurfaceVariant
            }
            if (tunnel.phase == TunnelPhase.CONNECTED || speedTestResult?.ok == true) {
                Box(
                    modifier = Modifier.size(18.dp).clip(CircleShape).background(AirEmerald),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Rounded.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                }
            }
            Text(
                text = when {
                    tunnel.phase == TunnelPhase.CONNECTED -> if (fa) "تونل امن متصل است · مصرف نشست ${formatBytes(tunnel.totalSessionRx + tunnel.totalSessionTx)}" else "Connected · Session ${formatBytes(tunnel.totalSessionRx + tunnel.totalSessionTx)}"
                    tunnel.phase == TunnelPhase.CONNECTING -> if (fa) "در حال برقراری تونل امن..." else "Establishing encrypted tunnel..."
                    tunnel.phase == TunnelPhase.ERROR -> if (fa) "خطا در برقراری اتصال" else "Connection error"
                    speedTestResult?.ok == true -> if (fa) "تست سرعت کامل شد" else "Test Completed"
                    else -> if (fa) "آماده اتصال به امن‌ترین سرور" else "Ready to connect securely"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = statusColor
            )
        }

        Spacer(Modifier.height(14.dp))

        // Bold Warm Amber Primary Pill CTA Button (matching reference screen)
        Button(
            onClick = onToggleConnect,
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp),
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = when (tunnel.phase) {
                    TunnelPhase.CONNECTED -> AirEmerald
                    TunnelPhase.ERROR -> RedErr
                    else -> AirAmber
                },
                contentColor = Color.White
            ),
            elevation = ButtonDefaults.buttonElevation(defaultElevation = 3.dp)
        ) {
            if (tunnel.phase == TunnelPhase.CONNECTING) {
                CircularProgressIndicator(color = Color.White, strokeWidth = 2.5.dp, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
            } else {
                Icon(Icons.Rounded.PowerSettingsNew, contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
            }
            Text(
                text = when (tunnel.phase) {
                    TunnelPhase.CONNECTED -> if (fa) "قطع اتصال" else "Disconnect"
                    TunnelPhase.CONNECTING -> if (fa) "لطفاً صبر کنید..." else "Connecting..."
                    else -> if (fa) "اتصال امن" else "Connect Now"
                },
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp
            )
        }

        Spacer(Modifier.height(12.dp))

        // Bottom Rounded Telemetry Tray: Packet Loss | Latency | Jitter (matching reference!)
        MetricTelemetryTray(
            packetLossPct = tcpProbeResult?.lossPct ?: speedTestResult?.lossPct,
            latencyMs = tunnel.realDelayMs ?: speedTestResult?.httpPingMs ?: tcpProbeResult?.avgMs ?: selectedNode?.pingMs,
            jitterMs = speedTestResult?.jitterMs ?: tcpProbeResult?.jitterMs,
            fa = fa
        )

        // Copyable real error card when Connect fails
        if (tunnel.phase == TunnelPhase.ERROR && tunnel.message.isNotBlank()) {
            Spacer(Modifier.height(14.dp))
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = RedErr.copy(alpha = 0.12f)),
                border = BorderStroke(1.dp, RedErr.copy(alpha = 0.5f))
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = RedErr, modifier = Modifier.size(18.dp))
                            Text(
                                text = if (fa) "جزئیات خطای اتصال" else "Connection Error Details",
                                color = RedErr,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                        }
                        Row {
                            IconButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(tunnel.message))
                                    onNotify(if (fa) "متن خطا کپی شد" else "Error copied")
                                },
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(Icons.Rounded.ContentCopy, contentDescription = null, tint = RedErr, modifier = Modifier.size(16.dp))
                            }
                            IconButton(
                                onClick = onGoLogs,
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(Icons.Rounded.Terminal, contentDescription = null, tint = RedErr, modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    SelectionContainer {
                        Text(
                            text = tunnel.message,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(18.dp))

        // Active Server Card with protocol/TLS/Reality badges & Smart Fastest button
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(onClick = onGoNodes),
            shape = RoundedCornerShape(style.cornerRadius),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
            border = if (style.borderWidth > 0.dp) {
                BorderStroke(style.borderWidth, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
            } else null
        ) {
            Column(modifier = Modifier.padding(style.cardPadding)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.Shield,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = selectedNode?.name
                                ?: if (fa) "سروری انتخاب نشده" else "No server selected",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 15.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (selectedNode != null) {
                                "${selectedNode.server}:${selectedNode.port}"
                            } else {
                                if (fa) "برای افزودن یا انتخاب سرور بزنید" else "Tap to add or select a server"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            fontFamily = if (selectedNode != null) FontFamily.Monospace else FontFamily.Default,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (selectedNode != null) {
                        if (selectedNode.pingHistory.size >= 2) {
                            PingSparkline(selectedNode.pingHistory)
                            Spacer(Modifier.width(6.dp))
                        }
                        PingBadge(selectedNode.pingMs)
                    }
                }
                if (selectedNode != null) {
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            NodeFeatureBadges(selectedNode)
                        }
                        Spacer(Modifier.width(8.dp))
                        TextButton(
                            onClick = onSelectFastest,
                            enabled = !busyTesting && nodeCount > 0,
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            if (busyTesting) {
                                CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(16.dp))
                            }
                            Spacer(Modifier.width(4.dp))
                            Text(if (fa) "سریع‌ترین" else "Best", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // One-Tap DNS & Routing Scenario Presets
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            SAYEBAN_SCENARIO_PRESETS.forEach { preset ->
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
                    modifier = Modifier.clickable { onApplyScenarioPreset(preset.id) }
                ) {
                    Text(
                        text = if (fa) preset.labelFa else preset.labelEn,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Interactive Smart Status Chips (tap to toggle / refresh)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            val statusChips = listOf(
                Triple(
                    if (fa) (if (fakeIpEnabled) "FakeIP فعال" else "FakeIP خاموش") else (if (fakeIpEnabled) "FakeIP ON" else "FakeIP OFF"),
                    fakeIpEnabled,
                    onToggleFakeIp
                ),
                Triple(
                    if (srsCachedLabel.isNotBlank()) srsCachedLabel else if (fa) (if (geoRulesEnabled) ".srs آماده" else ".srs خاموش") else (if (geoRulesEnabled) ".srs Ready" else ".srs OFF"),
                    geoRulesEnabled,
                    onRefreshSrs
                ),
                Triple(
                    if (fa) (if (fragmentEnabled) "Fragment فعال" else "Fragment خاموش") else (if (fragmentEnabled) "Fragment ON" else "Fragment OFF"),
                    fragmentEnabled,
                    onToggleFragment
                ),
                Triple(
                    if (fa) (if (blockQuic) "QUIC مسدود" else "QUIC باز") else (if (blockQuic) "QUIC Block" else "QUIC Allow"),
                    blockQuic,
                    onToggleBlockQuic
                ),
                Triple(
                    tunnel.realDelayMs?.let { if (fa) "تاخیر ${it}ms" else "Delay ${it}ms" }
                        ?: selectedNode?.pingMs?.let { if (fa) "پینگ ${it}ms" else "Ping ${it}ms" }
                        ?: if (fa) "تست پینگ" else "Test Ping",
                    (tunnel.realDelayMs ?: selectedNode?.pingMs) != null,
                    onPingSelected
                )
            )
            statusChips.forEach { (label, active, onClick) ->
                val chipColor = if (active) TealAccent.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surface
                val borderColor = if (active) TealAccent.copy(alpha = 0.45f) else MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)
                val textColor = if (active) TealAccent else MaterialTheme.colorScheme.onSurfaceVariant
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = chipColor,
                    border = BorderStroke(1.dp, borderColor),
                    modifier = Modifier.clickable(onClick = onClick)
                ) {
                    Text(
                        text = label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = textColor,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        // Quick Stats 2x2 Grid
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "سرورها" else "Servers",
                value = nodeCount.toString(),
                accent = TealAccent,
                onClick = onGoNodes
            )
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "بهترین پینگ" else "Fastest Ping",
                value = fastestPingMs?.let { "${it}ms" } ?: "—",
                accent = pingBadgeColor(fastestPingMs),
                onClick = onSelectFastest
            )
        }
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "اشتراک‌ها" else "Subscriptions",
                value = subCount.toString(),
                accent = CyanAccent,
                onClick = onGoSubs
            )
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "مسیریابی" else "Routing",
                value = routingShortLabel(routingMode, fa),
                accent = MaterialTheme.colorScheme.secondary,
                onClick = onGoLogs
            )
        }

        Spacer(Modifier.height(14.dp))

        // Quality & Speed Test Actions
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.NetworkCheck,
                label = if (fa) "تست TCP" else "TCP Probe",
                enabled = selectedNode != null && !busyTesting,
                onClick = onPingSelected
            )
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Timer,
                label = if (fa) "پینگ واقعی" else "HTTP Ping",
                enabled = !busyTesting,
                onClick = onHttpPing
            )
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Speed,
                label = if (speedTestBusy) {
                    if (fa) "در حال تست..." else "Testing..."
                } else {
                    if (fa) "تست سرعت" else "Speed Test"
                },
                enabled = !speedTestBusy,
                onClick = onRunSpeedTest
            )
        }

        if (speedTestBusy || speedTestResult != null || tcpProbeResult != null) {
            Spacer(Modifier.height(10.dp))
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(style.cornerRadius),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
            ) {
                Column(
                    modifier = Modifier.padding(style.cardPadding),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (fa) "سنجش کیفیت، پینگ و سرعت" else "Ping, TCP & Speed Quality",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.primary
                        )
                        val routeBadge = speedTestResult?.routeLabel
                            ?: if (tunnel.phase == TunnelPhase.CONNECTED) {
                                if (fa) "از تونل" else "Via Tunnel"
                            } else {
                                if (fa) "مستقیم" else "Direct"
                            }
                        MiniBadge(routeBadge, if (speedTestResult?.viaProxy == true) GreenOk else CyanAccent)
                    }
                    if (speedTestBusy) {
                        LinearProgressIndicator(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(4.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = CyanAccent
                        )
                        val phaseText = when (speedTestResult?.phase) {
                            "tcp" -> if (fa) "در حال بررسی چندنمونه‌ای TCP..." else "Running multi-sample TCP probe..."
                            "ping" -> if (fa) "در حال اندازه‌گیری پینگ واقعی HTTP..." else "Measuring real HTTP latency..."
                            "download" -> if (fa) "در حال تست سرعت دانلود..." else "Measuring download speed..."
                            "upload" -> if (fa) "در حال تست سرعت آپلود..." else "Measuring upload speed..."
                            else -> if (fa) "در حال اجرای تست..." else "Running test..."
                        }
                        Text(phaseText, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    tcpProbeResult?.let { tcp ->
                        val tcpSummary = if (tcp.ok) {
                            "TCP ${tcp.host}:${tcp.port}  ·  avg ${tcp.avgMs ?: "—"}ms  ·  jitter ${tcp.jitterMs ?: 0}ms  ·  loss ${tcp.lossPct}%"
                        } else {
                            if (fa) "TCP ناموفق (${tcp.host}:${tcp.port} · loss ${tcp.lossPct}%)"
                            else "TCP failed (${tcp.host}:${tcp.port} · loss ${tcp.lossPct}%)"
                        }
                        Text(
                            text = tcpSummary,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            color = if (tcp.ok) pingBadgeColor(tcp.avgMs) else RedErr
                        )
                    }
                    speedTestResult?.let { st ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(if (fa) "دانلود" else "Download", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = if (st.downloadMbps > 0.0) String.format(Locale.US, "%.2f Mbps", st.downloadMbps) else "—",
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 14.sp,
                                    color = if (st.downloadMbps > 0.0) GreenOk else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(if (fa) "آپلود" else "Upload", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = if (st.uploadMbps > 0.0) String.format(Locale.US, "%.2f Mbps", st.uploadMbps) else "—",
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 14.sp,
                                    color = if (st.uploadMbps > 0.0) CyanAccent else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(if (fa) "پینگ HTTP" else "HTTP Ping", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = st.httpPingMs?.let { "${it}ms" } ?: "—",
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 14.sp,
                                    color = pingBadgeColor(st.httpPingMs)
                                )
                            }
                        }
                        if (st.jitterMs != null || st.exitIp.isNotBlank() || st.error.isNotBlank()) {
                            val meta = buildString {
                                if (st.jitterMs != null) append("Jitter: ${st.jitterMs}ms  ·  Loss: ${st.lossPct}%")
                                if (st.exitIp.isNotBlank()) {
                                    if (isNotEmpty()) append("  ·  ")
                                    append("IP: ${st.exitIp}")
                                }
                            }
                            if (meta.isNotBlank()) {
                                Text(meta, fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (st.error.isNotBlank() && !speedTestBusy) {
                                Text(st.error, fontSize = 11.sp, color = RedErr)
                            }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Quick Navigation & Import Grid
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Bolt,
                label = if (benchmarkBusy) {
                    if (fa) "بنچمارک..." else "Bench..."
                } else {
                    if (fa) "بنچمارک ۵ برتر" else "Top-5 Bench"
                },
                enabled = nodeCount > 0 && !benchmarkBusy && !busyTesting,
                onClick = onRunTopBenchmark
            )
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.ContentPaste,
                label = if (fa) "وارد کردن URI" else "Paste URI",
                onClick = onImportClipboard
            )
        }
        if (benchmarkResults.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(style.cornerRadius),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
            ) {
                Column(modifier = Modifier.padding(style.cardPadding), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (fa) "رتبه‌بندی بنچمارک ۵ سرور برتر" else "Top-5 Server Benchmark",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    benchmarkResults.forEachIndexed { idx, r ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "#${idx + 1}",
                                fontWeight = FontWeight.ExtraBold,
                                color = if (idx == 0) AirAmber else MaterialTheme.colorScheme.onSurfaceVariant,
                                fontSize = 12.sp
                            )
                            Text(
                                text = r.name,
                                modifier = Modifier.weight(1f),
                                fontSize = 12.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            SignalBarsIndicator(r.tcpMs)
                            Text(
                                text = "${r.score}/100 · ${r.tcpMs ?: "—"}ms",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                color = if (idx == 0) AirEmerald else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Shield,
                label = if (fa) "لیست سرورها" else "Servers",
                onClick = onGoNodes
            )
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Terminal,
                label = if (fa) "گزارش زنده" else "Live Logs",
                onClick = onGoLogs
            )
        }
    }
}

@Composable
private fun InfoTag(label: String, color: Color, icon: ImageVector) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = color.copy(alpha = 0.14f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.35f))
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(13.dp))
            Text(label, color = color, fontSize = 11.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun QuickActionButton(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    label: String,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(44.dp),
        shape = RoundedCornerShape(12.dp),
        contentPadding = PaddingValues(horizontal = 10.dp)
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp)
    }
}

@Composable
private fun StatCard(
    modifier: Modifier = Modifier,
    title: String,
    value: String,
    accent: Color,
    onClick: () -> Unit
) {
    val style = LocalSayebanStyle.current
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(style.cornerRadius),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
        border = if (style.borderWidth > 0.dp) {
            BorderStroke(style.borderWidth, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
        } else null
    ) {
        Column(modifier = Modifier.padding(horizontal = style.cardPadding, vertical = 12.dp)) {
            Text(
                title,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(Modifier.height(4.dp))
            Text(
                value,
                fontWeight = FontWeight.Bold,
                fontSize = 17.sp,
                color = accent,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun NodeFeatureBadges(node: NodeItem) {
    MiniBadge(node.protocol.label, TealAccent)
    val net = node.network.lowercase()
    if (net.isNotBlank() && net != "tcp") {
        MiniBadge(net.uppercase(), CyanAccent)
    }
    if (node.realityPublicKey.isNotBlank()) {
        MiniBadge("REALITY", GreenOk)
    } else if (node.tls) {
        MiniBadge("TLS", Color(0xFF60A5FA))
    }
    if (node.echConfig.isNotBlank()) {
        MiniBadge("ECH", AmberWarn)
    }
    if (node.chainViaNodeId.isNotBlank()) {
        MiniBadge("CHAIN", Color(0xFFA78BFA))
    }
}

@Composable
private fun MiniBadge(text: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = color.copy(alpha = 0.14f)
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
        )
    }
}

@Composable
private fun PingBadge(pingMs: Int?) {
    val (text, color) = when {
        pingMs == null -> "—" to Color(0xFF64748B)
        pingMs <= 0 -> "Timeout" to RedErr
        else -> "${pingMs}ms" to pingBadgeColor(pingMs)
    }
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = color.copy(alpha = 0.14f)
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )
    }
}

@Composable
fun NodesScreen(
    nodes: List<NodeItem>,
    selectedNodeId: String?,
    favoriteNodeIds: Set<String> = emptySet(),
    busyTesting: Boolean,
    benchmarkBusy: Boolean = false,
    fa: Boolean,
    onSelect: (String) -> Unit,
    onToggleFavorite: (String) -> Unit = {},
    onSelectAndConnect: (String) -> Unit,
    onRename: (id: String, name: String) -> Unit,
    onUpsertNode: (NodeItem) -> Unit,
    onDelete: (String) -> Unit,
    onRemoveDead: () -> Unit,
    onSelectFastest: () -> Unit,
    onRunTopBenchmark: () -> Unit = {},
    onPingAll: () -> Unit,
    onImportText: (String) -> Unit,
    onExportNodeJson: (NodeItem) -> String,
    onShowQr: (title: String, payload: String) -> Unit = { _, _ -> },
    onScanQr: () -> Unit = {},
    onTrimTop: (Int) -> Unit = {},
    onSaveOvpnFile: (filename: String, content: String) -> Unit = { _, _ -> },
    onShareText: (title: String, payload: String) -> Unit = { _, _ -> },
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val style = LocalSayebanStyle.current
    var query by remember { mutableStateOf("") }
    var protoFilter by remember { mutableStateOf<ProtocolType?>(null) }
    var favoritesOnly by remember { mutableStateOf(false) }
    var sortByPing by remember { mutableStateOf(true) }
    var showAddDialog by remember { mutableStateOf(false) }
    var detailNode by remember { mutableStateOf<NodeItem?>(null) }
    var confirmDeleteNode by remember { mutableStateOf<NodeItem?>(null) }

    val deadCount = remember(nodes) { nodes.count { it.pingMs != null && it.pingMs <= 0 } }

    val filtered = remember(nodes, query, protoFilter, favoritesOnly, favoriteNodeIds, sortByPing) {
        val base = nodes.filter { n ->
            val matchFav = !favoritesOnly || n.id in favoriteNodeIds
            val matchProto = protoFilter == null || n.protocol == protoFilter
            val q = query.trim().lowercase()
            val matchQ = q.isEmpty() || n.name.lowercase().contains(q) || n.server.lowercase().contains(q)
            matchFav && matchProto && matchQ
        }
        if (sortByPing) {
            base.sortedWith(
                compareBy<NodeItem> { it.id !in favoriteNodeIds }
                    .thenBy { it.pingMs == null || it.pingMs <= 0 }
                    .thenBy { it.pingMs ?: Int.MAX_VALUE }
                    .thenBy { it.name.lowercase() }
            )
        } else {
            base.sortedWith(
                compareBy<NodeItem> { it.id !in favoriteNodeIds }
                    .thenBy { it.name.lowercase() }
            )
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Search + Add bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.weight(1f),
                singleLine = true,
                placeholder = { Text(if (fa) "جستجوی نام یا آدرس..." else "Search name or host...") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                trailingIcon = if (query.isNotEmpty()) {
                    {
                        IconButton(onClick = { query = "" }) {
                            Icon(Icons.Rounded.Close, contentDescription = null, modifier = Modifier.size(18.dp))
                        }
                    }
                } else null,
                shape = RoundedCornerShape(12.dp)
            )
            IconButton(onClick = onScanQr) {
                Icon(Icons.Rounded.QrCodeScanner, contentDescription = if (fa) "اسکن QR" else "Scan QR", tint = MaterialTheme.colorScheme.primary)
            }
            Button(
                onClick = { showAddDialog = true },
                shape = RoundedCornerShape(style.cornerRadius),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 14.dp)
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(20.dp))
            }
        }

        // Bulk Actions row
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedButton(
                onClick = onPingAll,
                enabled = !busyTesting && nodes.isNotEmpty(),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
            ) {
                if (busyTesting) {
                    CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(16.dp))
                }
                Spacer(Modifier.width(5.dp))
                Text(if (fa) "تست همه" else "Ping All", fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onSelectFastest,
                enabled = !busyTesting && nodes.isNotEmpty(),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
            ) {
                Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(5.dp))
                Text(if (fa) "بهترین" else "Fastest", fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onRunTopBenchmark,
                enabled = !busyTesting && !benchmarkBusy && nodes.isNotEmpty(),
                shape = RoundedCornerShape(999.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
            ) {
                if (benchmarkBusy) {
                    CircularProgressIndicator(modifier = Modifier.size(14.dp), strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Rounded.Speed, contentDescription = null, modifier = Modifier.size(16.dp))
                }
                Spacer(Modifier.width(5.dp))
                Text(if (fa) "۵ برتر" else "Top-5", fontSize = 12.sp)
            }
            FilterChip(
                selected = sortByPing,
                onClick = { sortByPing = !sortByPing },
                label = {
                    Text(
                        if (sortByPing) {
                            if (fa) "مرتب: پینگ" else "Sort: Ping"
                        } else {
                            if (fa) "مرتب: نام" else "Sort: Name"
                        },
                        fontSize = 12.sp
                    )
                }
            )
            if (nodes.size > 15) {
                OutlinedButton(
                    onClick = { onTrimTop(10) },
                    shape = RoundedCornerShape(999.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text(if (fa) "نگهداری ۱۰ برتر" else "Keep Top 10", fontSize = 12.sp)
                }
            }
            if (deadCount > 0) {
                OutlinedButton(
                    onClick = onRemoveDead,
                    shape = RoundedCornerShape(999.dp),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = RedErr),
                    border = BorderStroke(1.dp, RedErr.copy(alpha = 0.5f)),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Rounded.DeleteSweep, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "حذف ناموفق ($deadCount)" else "Clean ($deadCount)", fontSize = 12.sp)
                }
            }
        }

        // Reference-inspired Pill Filter Bar (All | Favorites | Protocols)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = if (!favoritesOnly && protoFilter == null) AirSlatePill else MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
                modifier = Modifier.clickable {
                    favoritesOnly = false
                    protoFilter = null
                }
            ) {
                Text(
                    text = if (fa) "همه (${nodes.size})" else "All (${nodes.size})",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (!favoritesOnly && protoFilter == null) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp)
                )
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = if (favoritesOnly) AirAmber else MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, if (favoritesOnly) AirAmber else MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
                modifier = Modifier.clickable { favoritesOnly = !favoritesOnly }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = if (favoritesOnly) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                        contentDescription = null,
                        tint = if (favoritesOnly) Color.White else AirAmber,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = if (fa) "منتخب (${favoriteNodeIds.size})" else "Favorite (${favoriteNodeIds.size})",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (favoritesOnly) Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            ProtocolType.entries.forEach { proto ->
                val count = nodes.count { it.protocol == proto }
                if (count > 0) {
                    val active = protoFilter == proto
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) AirSlatePill else MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
                        modifier = Modifier.clickable { protoFilter = if (active) null else proto }
                    ) {
                        Text(
                            text = "${proto.label} ($count)",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                        )
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        Icons.Rounded.Shield,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                        modifier = Modifier.size(48.dp)
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = if (fa) "سروری برای نمایش وجود ندارد" else "No servers to show",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { showAddDialog = true }) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (fa) "افزودن کانفیگ" else "Add Config")
                    }
                }
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(filtered, key = { it.id }) { node ->
                    val selected = node.id == selectedNodeId
                    val isFav = node.id in favoriteNodeIds
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onSelect(node.id) },
                        shape = RoundedCornerShape(style.cornerRadius),
                        colors = CardDefaults.cardColors(
                            containerColor = if (selected) {
                                AirEmerald.copy(alpha = if (style.isLight) 0.08f else 0.12f)
                            } else {
                                MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)
                            }
                        ),
                        border = BorderStroke(
                            if (selected) 1.5.dp else 1.dp,
                            if (selected) AirEmerald else MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)
                        )
                    ) {
                        Column(modifier = Modifier.padding(horizontal = style.cardPadding, vertical = 12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                IconButton(
                                    onClick = { onToggleFavorite(node.id) },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isFav) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                        contentDescription = null,
                                        tint = if (isFav) AirAmber else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                                        modifier = Modifier.size(19.dp)
                                    )
                                }
                                CircularIconBadge(
                                    icon = if (node.protocol == ProtocolType.OPENVPN) Icons.Rounded.VpnKey else Icons.Rounded.Public,
                                    tint = if (selected) AirEmerald else AirCyan,
                                    size = 34.dp,
                                    iconSize = 17.dp
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = node.name,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 14.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${node.server}:${node.port}",
                                        style = MaterialTheme.typography.bodySmall,
                                        fontFamily = FontFamily.Monospace,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                if (node.pingHistory.size >= 2) {
                                    PingSparkline(node.pingHistory)
                                }
                                SignalBarsIndicator(node.pingMs)
                                PingBadge(node.pingMs)
                                Box(
                                    modifier = Modifier
                                        .size(22.dp)
                                        .clip(CircleShape)
                                        .background(if (selected) AirEmerald else Color.Transparent)
                                        .border(
                                            width = 1.5.dp,
                                            color = if (selected) AirEmerald else MaterialTheme.colorScheme.outline,
                                            shape = CircleShape
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (selected) {
                                        Icon(Icons.Rounded.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                                    }
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                    NodeFeatureBadges(node)
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (node.rawUri.isNotBlank()) {
                                        IconButton(
                                            onClick = { onShowQr(node.name, node.rawUri) },
                                            modifier = Modifier.size(32.dp)
                                        ) {
                                            Icon(
                                                Icons.Rounded.QrCode2,
                                                contentDescription = null,
                                                tint = TealAccent,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                        IconButton(
                                            onClick = {
                                                clipboard.setText(AnnotatedString(node.rawUri))
                                                onNotify(if (fa) "لینک سرور کپی شد" else "Server URI copied")
                                            },
                                            modifier = Modifier.size(32.dp)
                                        ) {
                                            Icon(
                                                Icons.Rounded.ContentCopy,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                    IconButton(
                                        onClick = { detailNode = node },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            Icons.Rounded.Info,
                                            contentDescription = null,
                                            tint = CyanAccent,
                                            modifier = Modifier.size(17.dp)
                                        )
                                    }
                                    IconButton(
                                        onClick = { confirmDeleteNode = node },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            Icons.Rounded.Delete,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(17.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        var text by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text(if (fa) "افزودن لینک یا کانفیگ" else "Import URI or Config") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = text,
                        onValueChange = { text = it },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(150.dp),
                        placeholder = {
                            Text("vless://  vmess://  trojan://  ss://  hy2://  tuic://  WireGuard INI")
                        }
                    )
                    OutlinedButton(
                        onClick = {
                            val clip = clipboard.getText()?.text.orEmpty()
                            if (clip.isNotBlank()) text = clip
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (fa) "جای‌گذاری از کلیپ‌بورد" else "Paste from Clipboard")
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onImportText(text)
                    showAddDialog = false
                }) {
                    Text(if (fa) "افزودن" else "Import")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    detailNode?.let { node ->
        var editName by remember(node.id) { mutableStateOf(node.name) }
        var editServer by remember(node.id) { mutableStateOf(node.server) }
        var editPort by remember(node.id) { mutableStateOf(node.port.toString()) }
        var editSni by remember(node.id) { mutableStateOf(node.sni) }
        var editHost by remember(node.id) { mutableStateOf(node.host) }
        var editPath by remember(node.id) { mutableStateOf(node.path) }
        var editRealityPbk by remember(node.id) { mutableStateOf(node.realityPublicKey) }
        var editRealitySid by remember(node.id) { mutableStateOf(node.realityShortId) }
        var editEch by remember(node.id) { mutableStateOf(node.echConfig) }
        var editCiphers by remember(node.id) { mutableStateOf(node.cipherSuites) }
        var editFragMode by remember(node.id) { mutableStateOf(node.fragmentMode) }
        var editChainId by remember(node.id) { mutableStateOf(node.chainViaNodeId) }
        val chainCandidates = remember(nodes, node.id) { nodes.filter { it.id != node.id } }

        fun buildEditedNode(): NodeItem = node.copy(
            name = editName.trim().ifBlank { node.name },
            server = editServer.trim().ifBlank { node.server },
            port = (editPort.toIntOrNull() ?: node.port).coerceIn(1, 65535),
            sni = editSni.trim(),
            host = editHost.trim(),
            path = editPath.trim(),
            realityPublicKey = editRealityPbk.trim(),
            realityShortId = editRealitySid.trim(),
            echConfig = editEch.trim(),
            cipherSuites = editCiphers.trim(),
            fragmentMode = editFragMode.trim(),
            chainViaNodeId = editChainId
        )

        AlertDialog(
            onDismissRequest = { detailNode = null },
            title = { Text(if (fa) "ویرایش کامل سرور / PattNG / زنجیره" else "Edit Server / PattNG / Chain") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        singleLine = true,
                        label = { Text(if (fa) "نام نمایشی" else "Display Name") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = editServer,
                            onValueChange = { editServer = it },
                            singleLine = true,
                            label = { Text(if (fa) "آدرس / IP" else "Server") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = editPort,
                            onValueChange = { editPort = it.filter(Char::isDigit) },
                            singleLine = true,
                            label = { Text("Port") },
                            modifier = Modifier.width(84.dp)
                        )
                    }
                    DetailLine(if (fa) "پروتکل / انتقال" else "Protocol / Net", "${node.protocol.label} · ${node.network.uppercase()}")
                    OutlinedTextField(editSni, { editSni = it }, singleLine = true, label = { Text("SNI") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editHost, { editHost = it }, singleLine = true, label = { Text("Host Header") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editPath, { editPath = it }, singleLine = true, label = { Text("Path (WS / xHTTP)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editRealityPbk, { editRealityPbk = it }, singleLine = true, label = { Text("Reality Public Key") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editRealitySid, { editRealitySid = it }, singleLine = true, label = { Text("Reality Short ID") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editEch, { editEch = it }, singleLine = true, label = { Text("ECH Config (PattNG)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editCiphers, { editCiphers = it }, singleLine = true, label = { Text("Cipher Suites") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(editFragMode, { editFragMode = it }, singleLine = true, label = { Text("Fragment Mode (e.g. tlshello)") }, modifier = Modifier.fillMaxWidth())
                    if (chainCandidates.isNotEmpty()) {
                        Text(if (fa) "زنجیره چندپله‌ای (N-Hop Detour via):" else "N-Hop Chain Detour via:", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            FilterChip(
                                selected = editChainId.isBlank(),
                                onClick = { editChainId = "" },
                                label = { Text(if (fa) "مستقیم" else "Direct", fontSize = 11.sp) }
                            )
                            chainCandidates.take(12).forEach { cand ->
                                FilterChip(
                                    selected = editChainId == cand.id,
                                    onClick = { editChainId = cand.id },
                                    label = { Text(cand.name.take(14), fontSize = 11.sp, maxLines = 1) }
                                )
                            }
                        }
                    }
                    if (node.protocol == ProtocolType.OPENVPN && node.ovpnConfig.isNotBlank()) {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = AmberWarn.copy(alpha = 0.12f)),
                            border = BorderStroke(1.dp, AmberWarn.copy(alpha = 0.4f)),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = if (fa) {
                                        "این نود یک پروفایل کامل OpenVPN (.ovpn) است. هسته داخلی libbox فقط پروتکل‌های VLESS/VMess/Trojan/SS/Hysteria2/TUIC/WireGuard را اجرا می‌کند؛ برای اتصال، فایل .ovpn را ذخیره کرده یا در OpenVPN Connect باز کنید."
                                    } else {
                                        "This node is a complete OpenVPN (.ovpn) profile. Built-in libbox runs VLESS/VMess/Trojan/SS/Hysteria2/TUIC/WireGuard; save or share this .ovpn file into OpenVPN Connect to connect."
                                    },
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            val safeName = node.name.replace(Regex("[^a-zA-Z0-9._-]+"), "-").trim('-').ifBlank { "sayeban" }
                                            onSaveOvpnFile("$safeName.ovpn", node.ovpnConfig)
                                        },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(3.dp))
                                        Text(".ovpn", fontSize = 11.sp)
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            clipboard.setText(AnnotatedString(node.ovpnConfig))
                                            onNotify(if (fa) "پروفایل .ovpn کپی شد" else ".ovpn copied")
                                        },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(3.dp))
                                        Text(if (fa) "کپی" else "Copy", fontSize = 11.sp)
                                    }
                                    Button(
                                        onClick = { onShareText("${node.name}.ovpn", node.ovpnConfig) },
                                        modifier = Modifier.weight(1f),
                                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp)
                                    ) {
                                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(3.dp))
                                        Text(if (fa) "اشتراک" else "Share", fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (node.protocol != ProtocolType.OPENVPN) {
                            OutlinedButton(
                                onClick = {
                                    val json = onExportNodeJson(buildEditedNode())
                                    clipboard.setText(AnnotatedString(json))
                                    onNotify(if (fa) "کانفیگ JSON کپی شد" else "sing-box JSON copied")
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 6.dp)
                            ) {
                                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("JSON", fontSize = 12.sp)
                            }
                        }
                        if (node.rawUri.isNotBlank()) {
                            OutlinedButton(
                                onClick = {
                                    clipboard.setText(AnnotatedString(node.rawUri))
                                    onNotify(if (fa) "لینک اشتراک کپی شد" else "URI copied")
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 6.dp)
                            ) {
                                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("URI", fontSize = 12.sp)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                if (node.protocol == ProtocolType.OPENVPN && node.ovpnConfig.isNotBlank()) {
                    Button(onClick = {
                        onShareText("${node.name}.ovpn", node.ovpnConfig)
                        detailNode = null
                    }) {
                        Text(if (fa) "باز کردن در OpenVPN" else "Share to OpenVPN")
                    }
                } else {
                    Button(onClick = {
                        val edited = buildEditedNode()
                        onUpsertNode(edited)
                        onSelectAndConnect(edited.id)
                        detailNode = null
                    }) {
                        Text(if (fa) "ذخیره و اتصال" else "Save & Connect")
                    }
                }
            },
            dismissButton = {
                TextButton(onClick = {
                    val edited = buildEditedNode()
                    if (edited != node) {
                        onUpsertNode(edited)
                    } else if (editName.trim() != node.name) {
                        onRename(node.id, editName)
                    }
                    detailNode = null
                }) {
                    Text(if (fa) "ذخیره و بستن" else "Save & Close")
                }
            }
        )
    }

    confirmDeleteNode?.let { node ->
        AlertDialog(
            onDismissRequest = { confirmDeleteNode = null },
            title = { Text(if (fa) "حذف سرور؟" else "Delete Server?") },
            text = { Text(node.name) },
            confirmButton = {
                Button(
                    onClick = {
                        onDelete(node.id)
                        confirmDeleteNode = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RedErr)
                ) {
                    Text(if (fa) "حذف" else "Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteNode = null }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }
}

@Composable
private fun DetailLine(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.width(12.dp))
        Text(
            value,
            style = MaterialTheme.typography.bodySmall,
            fontFamily = FontFamily.Monospace,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun SubscriptionsScreen(
    subscriptions: List<SubscriptionItem>,
    busySubs: Boolean,
    fa: Boolean,
    onAdd: (name: String, url: String) -> Unit,
    onUpdate: (id: String, name: String, url: String) -> Unit,
    onRefresh: (SubscriptionItem) -> Unit,
    onRefreshAll: () -> Unit,
    onDelete: (String) -> Unit,
    onShowQr: (title: String, payload: String) -> Unit = { _, _ -> },
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val style = LocalSayebanStyle.current
    var showAdd by remember { mutableStateOf(false) }
    var editingSub by remember { mutableStateOf<SubscriptionItem?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = if (fa) "اشتراک‌ها (${subscriptions.size})" else "Subscriptions (${subscriptions.size})",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                modifier = Modifier.weight(1f)
            )
            OutlinedButton(onClick = onRefreshAll, enabled = !busySubs && subscriptions.isNotEmpty()) {
                if (busySubs) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                }
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "به‌روزرسانی" else "Update")
            }
            Button(
                onClick = { showAdd = true },
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 10.dp)
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(20.dp))
            }
        }

        if (subscriptions.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(
                        Icons.Rounded.RssFeed,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                        modifier = Modifier.size(48.dp)
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        if (fa) "هنوز اشتراکی اضافه نشده است" else "No subscriptions added",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { showAdd = true }) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (fa) "افزودن لینک اشتراک" else "Add Subscription")
                    }
                }
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                items(subscriptions, key = { it.id }) { sub ->
                    val usedBytes = (sub.uploadBytes + sub.downloadBytes).coerceAtLeast(0L)
                    val ratio = if (sub.totalBytes > 0L) (usedBytes.toFloat() / sub.totalBytes.toFloat()).coerceIn(0f, 1f) else 0f
                    val remainingDays = if (sub.expireUnixSec > 0L) {
                        ((sub.expireUnixSec * 1000L - System.currentTimeMillis()) / 86_400_000L)
                    } else null

                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(style.cornerRadius),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
                        border = if (style.borderWidth > 0.dp) {
                            BorderStroke(style.borderWidth, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
                        } else null
                    ) {
                        Column(modifier = Modifier.padding(style.cardPadding)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(sub.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    val updatedText = if (sub.updatedAt > 0L) {
                                        SimpleDateFormat("MM-dd HH:mm", Locale.US).format(Date(sub.updatedAt))
                                    } else "—"
                                    Text(
                                        text = if (fa) "${sub.nodeCount} سرور · بروزرسانی: $updatedText" else "${sub.nodeCount} servers · Updated: $updatedText",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                IconButton(
                                    onClick = { onShowQr(sub.name, sub.url) },
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(Icons.Rounded.QrCode2, contentDescription = null, tint = TealAccent, modifier = Modifier.size(17.dp))
                                }
                                IconButton(
                                    onClick = {
                                        clipboard.setText(AnnotatedString(sub.url))
                                        onNotify(if (fa) "لینک اشتراک کپی شد" else "URL copied")
                                    },
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(17.dp))
                                }
                                IconButton(
                                    onClick = { editingSub = sub },
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(17.dp))
                                }
                                IconButton(
                                    onClick = { onRefresh(sub) },
                                    enabled = !busySubs,
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                                }
                                IconButton(
                                    onClick = { onDelete(sub.id) },
                                    modifier = Modifier.size(34.dp)
                                ) {
                                    Icon(Icons.Rounded.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
                                }
                            }
                            if (sub.totalBytes > 0L) {
                                Spacer(Modifier.height(10.dp))
                                LinearProgressIndicator(
                                    progress = { ratio },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(4.dp)),
                                    color = if (ratio > 0.9f) RedErr else TealAccent
                                )
                                Spacer(Modifier.height(5.dp))
                                val exp = if (sub.expireUnixSec > 0L) {
                                    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(sub.expireUnixSec * 1000L))
                                } else "∞"
                                val daysLabel = if (remainingDays != null) {
                                    if (remainingDays >= 0) {
                                        if (fa) " (${remainingDays} روز مانده)" else " (${remainingDays}d left)"
                                    } else {
                                        if (fa) " (منقضی)" else " (Expired)"
                                    }
                                } else ""
                                Text(
                                    text = "${formatBytes(usedBytes)} / ${formatBytes(sub.totalBytes)}  ·  $exp$daysLabel",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = if (remainingDays != null && remainingDays < 0) RedErr else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (sub.lastError.isNotBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Text(sub.lastError, color = RedErr, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAdd) {
        var name by remember { mutableStateOf("") }
        var url by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAdd = false },
            title = { Text(if (fa) "افزودن لینک اشتراک" else "Add Subscription") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        singleLine = true,
                        label = { Text(if (fa) "نام" else "Name") }
                    )
                    OutlinedTextField(
                        value = url,
                        onValueChange = { url = it },
                        singleLine = true,
                        label = { Text("URL") },
                        placeholder = { Text("https://...") }
                    )
                    OutlinedButton(
                        onClick = {
                            val clip = clipboard.getText()?.text?.trim().orEmpty()
                            if (clip.startsWith("http")) url = clip
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (fa) "جای‌گذاری لینک" else "Paste URL")
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onAdd(name, url)
                    showAdd = false
                }) {
                    Text(if (fa) "ذخیره و دریافت" else "Save & Fetch")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAdd = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    editingSub?.let { sub ->
        var name by remember(sub.id) { mutableStateOf(sub.name) }
        var url by remember(sub.id) { mutableStateOf(sub.url) }
        AlertDialog(
            onDismissRequest = { editingSub = null },
            title = { Text(if (fa) "ویرایش اشتراک" else "Edit Subscription") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        singleLine = true,
                        label = { Text(if (fa) "نام" else "Name") }
                    )
                    OutlinedTextField(
                        value = url,
                        onValueChange = { url = it },
                        singleLine = true,
                        label = { Text("URL") }
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    onUpdate(sub.id, name, url)
                    editingSub = null
                }) {
                    Text(if (fa) "ذخیره و بروزرسانی" else "Save & Update")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingSub = null }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }
}

@Composable
fun LogsScreen(
    logs: List<String>,
    fa: Boolean,
    onClear: () -> Unit,
    onBuildSafeDiagnostics: (() -> String)? = null,
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val listState = rememberLazyListState()

    LaunchedEffect(logs.size) {
        if (logs.isNotEmpty()) {
            listState.animateScrollToItem(logs.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = if (fa) "گزارش زنده (${logs.size})" else "Core Logs (${logs.size})",
                fontWeight = FontWeight.Bold,
                fontSize = 17.sp,
                modifier = Modifier.weight(1f)
            )
            OutlinedButton(
                onClick = {
                    val report = onBuildSafeDiagnostics?.invoke()
                        ?: CryptoSync.redactDiagnostics(logs.joinToString("\n"))
                    if (report.isNotBlank()) {
                        clipboard.setText(AnnotatedString(report))
                        onNotify(if (fa) "گزارش ایمن (بدون کلید/توکن) کپی شد" else "Safe redacted diagnostics copied")
                    }
                },
                enabled = logs.isNotEmpty() || onBuildSafeDiagnostics != null,
                contentPadding = PaddingValues(horizontal = 8.dp)
            ) {
                Icon(Icons.Rounded.Shield, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(3.dp))
                Text(if (fa) "گزارش ایمن" else "Safe Diag", fontSize = 11.sp)
            }
            OutlinedButton(
                onClick = {
                    if (logs.isNotEmpty()) {
                        clipboard.setText(AnnotatedString(logs.joinToString("\n")))
                        onNotify(if (fa) "تمام گزارش‌ها کپی شد" else "Logs copied")
                    }
                },
                enabled = logs.isNotEmpty(),
                contentPadding = PaddingValues(horizontal = 8.dp)
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(3.dp))
                Text(if (fa) "کپی" else "Copy", fontSize = 11.sp)
            }
            IconButton(onClick = onClear, enabled = logs.isNotEmpty()) {
                Icon(Icons.Rounded.DeleteSweep, contentDescription = null)
            }
        }
        Spacer(Modifier.height(10.dp))
        Surface(
            modifier = Modifier.fillMaxSize(),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))
        ) {
            if (logs.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (fa) "هنوز گزارشی ثبت نشده است" else "No log entries yet",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                LazyColumn(
                    state = listState,
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    items(logs) { line ->
                        val lineColor = when {
                            line.contains("ERROR", ignoreCase = true) || line.contains("fatal", ignoreCase = true) -> RedErr
                            line.contains("WARN", ignoreCase = true) -> AmberWarn
                            line.contains("success", ignoreCase = true) || line.contains("Real delay", ignoreCase = true) -> GreenOk
                            else -> MaterialTheme.colorScheme.onSurface.copy(alpha = 0.88f)
                        }
                        SelectionContainer {
                            Text(
                                text = line,
                                color = lineColor,
                                fontSize = 11.sp,
                                lineHeight = 16.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(
    settings: SayebanSettings,
    tunnel: TunnelState,
    installedApps: List<InstalledAppInfo>,
    fa: Boolean,
    onLanguage: (String) -> Unit,
    onDarkTheme: (Boolean) -> Unit,
    onThemePreset: (String) -> Unit,
    onRandomTheme: () -> Unit,
    onCustomAccentHex: (String) -> Unit,
    onCardStyle: (String) -> Unit,
    onCornerStyle: (String) -> Unit,
    onDensity: (String) -> Unit,
    onActiveCore: (EngineCore) -> Unit,
    onRoutingMode: (RoutingMode) -> Unit,
    onDnsServer: (String) -> Unit,
    onDomesticDns: (String) -> Unit,
    onBootstrapDns: (String) -> Unit,
    onSplitDns: (SplitDnsConfig) -> Unit,
    onIpv6: (Boolean) -> Unit,
    onMtu: (Int) -> Unit,
    onLocalProxyEnabled: (Boolean) -> Unit,
    onMixedPort: (Int) -> Unit,
    onFragmentEnabled: (Boolean) -> Unit,
    onAutoBoot: (Boolean) -> Unit,
    onCustomDirectDomains: (String) -> Unit,
    onCustomProxyDomains: (String) -> Unit,
    onCustomBlockDomains: (String) -> Unit,
    onSplitMode: (SplitTunnelMode) -> Unit,
    onToggleSplitApp: (String) -> Unit,
    onSelectAllUserApps: () -> Unit,
    onClearSplitApps: () -> Unit,
    onLoadApps: () -> Unit,
    onExportJson: () -> String?,
    onExportBackupJson: () -> String,
    onImportBackupJson: (String) -> Unit,
    onAutoFailover: (Boolean) -> Unit = {},
    onAutoSwitchOperatorProfile: (Boolean) -> Unit = {},
    currentNetworkLabel: String = "",
    onSubAutoRefreshHours: (Int) -> Unit = {},
    onDailyQuotaMb: (Int) -> Unit = {},
    onMonthlyQuotaMb: (Int) -> Unit = {},
    onQuotaAutoDisconnect: (Boolean) -> Unit = {},
    onSaveOperatorProfile: () -> Unit = {},
    onApplyOperatorProfile: (String) -> Unit = {},
    onDeleteOperatorProfile: (String) -> Unit = {},
    onOpenVpnSettings: () -> Unit = {},
    onExportBackupFile: () -> Unit = {},
    onImportBackupFile: () -> Unit = {},
    onCheckUpdates: () -> Unit = {},
    onGeoRulesEnabled: (Boolean) -> Unit = {},
    onFakeIpEnabled: (Boolean) -> Unit = {},
    srsCacheSummary: String = "",
    onRefreshSrsRules: () -> Unit = {},
    onSelectIranBanksPreset: () -> Unit = {},
    onExportEncryptedSync: ((String) -> Result<String>)? = null,
    onImportEncryptedSync: ((String, String) -> Result<Unit>)? = null,
    onExportEncryptedQrFrames: ((String) -> Result<Pair<String, List<String>>>)? = null,
    onShowEncryptedQr: ((envelope: String, frames: List<String>) -> Unit)? = null,
    onScanEncryptedQr: (() -> Unit)? = null,
    onApplyScenarioPreset: (String) -> Unit = {},
    onBlockQuic: (Boolean) -> Unit = {},
    autoBackups: List<ir.sayeban.vpn.data.AutoBackupEntry> = emptyList(),
    onCreateAutoBackup: () -> Unit = {},
    onRestoreAutoBackup: (String) -> Unit = {},
    onDeleteAutoBackup: (String) -> Unit = {},
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val style = LocalSayebanStyle.current
    var showAppPicker by remember { mutableStateOf(false) }
    var showDnsDialog by remember { mutableStateOf(false) }
    var showDomesticDnsDialog by remember { mutableStateOf(false) }
    var showSplitDnsDialog by remember { mutableStateOf(false) }
    var showCustomDomainsDialog by remember { mutableStateOf(false) }
    var showEncryptedSyncDialog by remember { mutableStateOf(false) }
    var showPortDialog by remember { mutableStateOf(false) }
    var mtuSlider by remember(settings.mtu) { mutableFloatStateOf(settings.mtu.toFloat()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(style.sectionGap)
    ) {
        // Modern Hero Status & Profile Card (inspired by reference right screen)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)),
            shadowElevation = if (style.isLight) 3.dp else 0.dp
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CircularIconBadge(icon = Icons.Rounded.Shield, tint = AirCyan, size = 48.dp, iconSize = 24.dp)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (fa) "سایه‌بان موبایل v${BuildConfig.VERSION_NAME}" else "Sayeban Mobile v${BuildConfig.VERSION_NAME}",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 16.sp
                        )
                        Text(
                            text = if (tunnel.phase == TunnelPhase.CONNECTED) {
                                if (fa) "متصل به ${tunnel.activeNodeName}" else "Connected to ${tunnel.activeNodeName}"
                            } else {
                                if (fa) "هسته: ${if (tunnel.engineAvailable) tunnel.engineVersion.ifBlank { "libbox" } else "No Core"}" else "Engine: ${if (tunnel.engineAvailable) tunnel.engineVersion.ifBlank { "libbox" } else "No Core"}"
                            },
                            fontSize = 12.sp,
                            color = if (tunnel.phase == TunnelPhase.CONNECTED) AirEmerald else MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (currentNetworkLabel.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = AirAmber.copy(alpha = 0.14f)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Rounded.Wifi, contentDescription = null, tint = AirAmber, modifier = Modifier.size(13.dp))
                                Text(currentNetworkLabel, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = AirAmber)
                            }
                        }
                    }
                }
            }
        }

        // Appearance, Sayeban Air Signature & 28 Classic Themes + Language
        SettingsSection(if (fa) "استودیو ظاهر (سایه‌بان ایر + ۲۸ تم) و زبان" else "Appearance (Sayeban Air + 28 Themes)") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Language, contentDescription = null, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(10.dp))
                    Text(if (fa) "زبان برنامه" else "Language")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(
                        selected = settings.language == "fa",
                        onClick = { onLanguage("fa") },
                        label = { Text("فارسی") }
                    )
                    FilterChip(
                        selected = settings.language == "en",
                        onClick = { onLanguage("en") },
                        label = { Text("EN") }
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            ToggleRow(
                label = if (fa) "حالت تیره" else "Dark Mode",
                checked = settings.darkTheme,
                onCheckedChange = onDarkTheme
            )
            Text(if (fa) "تم ویژه موبایل (الهام‌گرفته از طراحی مدرن):" else "Featured Mobile Theme:", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = AirCyan)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SAYEBAN_AIR_PRESETS.forEach { preset ->
                    val sel = settings.themeId == preset.id
                    FilterChip(
                        selected = sel,
                        onClick = { onThemePreset(preset.id) },
                        leadingIcon = {
                            Box(
                                modifier = Modifier
                                    .size(12.dp)
                                    .clip(CircleShape)
                                    .background(preset.accent)
                                    .border(1.5.dp, preset.secondary, CircleShape)
                            )
                        },
                        label = { Text(if (fa) preset.labelFa else preset.labelEn, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                    )
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(if (fa) "سایر تم‌ها (${SAYEBAN_THEME_PRESETS.size} قالب کلاسیک)" else "Classic Presets (${SAYEBAN_THEME_PRESETS.size})", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                TextButton(onClick = onRandomTheme) {
                    Icon(Icons.Rounded.Shuffle, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "تصادفی" else "Random", fontSize = 12.sp)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SAYEBAN_THEME_PRESETS.forEach { preset ->
                    val sel = settings.themeId == preset.id
                    FilterChip(
                        selected = sel,
                        onClick = { onThemePreset(preset.id) },
                        leadingIcon = {
                            Box(
                                modifier = Modifier
                                    .size(12.dp)
                                    .clip(CircleShape)
                                    .background(preset.accent)
                                    .border(1.dp, preset.bg, CircleShape)
                            )
                        },
                        label = { Text(if (fa) preset.labelFa else preset.labelEn, fontSize = 11.sp) }
                    )
                }
            }
            Text(if (fa) "رنگ تاکیدی (Accent):" else "Accent Color:", style = MaterialTheme.typography.bodySmall)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = settings.customAccentHex.isBlank(),
                    onClick = { onCustomAccentHex("") },
                    label = { Text(if (fa) "پیش‌فرض" else "Auto", fontSize = 10.sp) }
                )
                ACCENT_SWATCHES.forEach { hex ->
                    val col = parseHexColor(hex) ?: TealAccent
                    val selected = settings.customAccentHex.equals(hex, true)
                    Box(
                        modifier = Modifier
                            .size(if (selected) 30.dp else 26.dp)
                            .clip(CircleShape)
                            .background(col)
                            .border(if (selected) 2.5.dp else 1.dp, if (selected) MaterialTheme.colorScheme.onSurface else Color.Transparent, CircleShape)
                            .clickable { onCustomAccentHex(hex) }
                    )
                }
            }
            Text(if (fa) "سبک کارت:" else "Card Style:", style = MaterialTheme.typography.bodySmall)
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("glass" to "Glass", "solid" to "Solid", "bordered" to "Bordered", "flat" to "Flat").forEach { (id, lbl) ->
                    FilterChip(selected = settings.cardStyle == id, onClick = { onCardStyle(id) }, label = { Text(lbl, fontSize = 11.sp) })
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (fa) "گوشه‌ها:" else "Corners:", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                        listOf("sharp" to (if (fa) "تیز" else "Sharp"), "balanced" to (if (fa) "متعادل" else "Mid"), "soft" to (if (fa) "نرم" else "Soft")).forEach { (id, lbl) ->
                            FilterChip(selected = settings.cornerStyle == id, onClick = { onCornerStyle(id) }, label = { Text(lbl, fontSize = 10.sp) })
                        }
                    }
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (fa) "چیدمان:" else "Density:", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                        listOf("compact" to (if (fa) "فشرده" else "Tight"), "normal" to (if (fa) "عادی" else "Norm"), "spacious" to (if (fa) "باز" else "Wide")).forEach { (id, lbl) ->
                            FilterChip(selected = settings.density == id, onClick = { onDensity(id) }, label = { Text(lbl, fontSize = 10.sp) })
                        }
                    }
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            Text(if (fa) "هسته انتخابی پیش‌فرض:" else "Preferred Core:", style = MaterialTheme.typography.bodySmall)
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                EngineCore.entries.forEach { c ->
                    FilterChip(selected = settings.activeCore == c, onClick = { onActiveCore(c) }, label = { Text(c.id, fontSize = 11.sp) })
                }
            }
        }

        // Routing & Custom Domains
        SettingsSection(if (fa) "مسیریابی و دامنه‌های سفارشی" else "Routing & Custom Domains") {
            Text(
                text = if (fa) "پیش‌تنظیم تک‌لمسی DNS و مسیریابی:" else "One-Tap DNS & Routing Presets:",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SAYEBAN_SCENARIO_PRESETS.forEach { preset ->
                    val isMatched = settings.dnsServer == preset.dnsServer &&
                        settings.domesticDns == preset.domesticDns &&
                        settings.routingMode == preset.routingMode &&
                        settings.fragmentEnabled == preset.fragmentEnabled
                    FilterChip(
                        selected = isMatched,
                        onClick = { onApplyScenarioPreset(preset.id) },
                        label = {
                            Text(
                                text = if (fa) preset.labelFa else preset.labelEn,
                                fontSize = 11.sp
                            )
                        }
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            listOf(
                RoutingMode.BYPASS_LAN_AND_IR to (if (fa) "عبور مستقیم LAN و دامنه‌های .ir" else "Bypass LAN & .ir domains"),
                RoutingMode.BYPASS_LAN to (if (fa) "فقط عبور مستقیم شبکه محلی" else "Bypass LAN only"),
                RoutingMode.ALL to (if (fa) "عبور همه ترافیک از VPN" else "Route all traffic through VPN")
            ).forEach { (mode, title) ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onRoutingMode(mode) }
                        .padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(selected = settings.routingMode == mode, onClick = { onRoutingMode(mode) })
                    Text(title, style = MaterialTheme.typography.bodyMedium)
                }
            }
            ToggleRow(
                label = if (fa) "استفاده از قوانین محلی GeoIP/GeoSite (.srs) و مسدودسازی تبلیغات" else "Enable offline GeoIP/GeoSite (.srs) & ad-block rule-sets",
                checked = settings.geoRulesEnabled,
                onCheckedChange = onGeoRulesEnabled
            )
            if (settings.geoRulesEnabled) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        srsCacheSummary.ifBlank {
                            if (fa) "کش محلی آماده نیست؛ VPN بدون خطای GitHub وصل می‌شود." else "Cache pending; VPN connects without GitHub errors."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    TextButton(onClick = onRefreshSrsRules) {
                        Text(if (fa) "دانلود / آپدیت .srs" else "Update .srs")
                    }
                }
            }
            ToggleRow(
                label = if (fa) "حالت FakeIP (کاهش تأخیر DNS و بهبود بازی)" else "Enable FakeIP (faster DNS & gaming latency)",
                checked = settings.fakeIpEnabled,
                onCheckedChange = onFakeIpEnabled
            )
            OutlinedButton(
                onClick = { showCustomDomainsDialog = true },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Public, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (fa) "مدیریت دامنه‌های مستقیم و پروکسی" else "Manage Custom Direct / Proxy Domains")
            }
        }

        // DNS & Presets
        SettingsSection(if (fa) "تنظیمات DNS" else "DNS Settings") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showDnsDialog = true }
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (fa) "DNS اصلی (DoH رمزنگاری‌شده)" else "Remote DNS (DoH)")
                    Text(
                        settings.dnsServer,
                        style = MaterialTheme.typography.bodySmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showDomesticDnsDialog = true }
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(20.dp), tint = CyanAccent)
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (fa) "DNS داخلی (دامنه‌های مستقیم)" else "Domestic DNS (Direct)")
                    Text(
                        settings.domesticDns,
                        style = MaterialTheme.typography.bodySmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            ToggleRow(
                label = if (fa) "Split-DNS هوشمند (AI / Streaming / Work)" else "Smart Split-DNS (AI / Streaming / Work)",
                checked = settings.splitDns.enabled,
                onCheckedChange = { onSplitDns(settings.splitDns.copy(enabled = it)) }
            )
            OutlinedButton(onClick = { showSplitDnsDialog = true }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "تنظیم سرورهای Split-DNS و Bootstrap" else "Configure Split-DNS & Bootstrap")
            }
        }

        // Network & Core Options
        SettingsSection(if (fa) "شبکه و ویژگی‌های پیشرفته" else "Network & Advanced") {
            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(if (fa) "اندازه بسته (MTU)" else "TUN MTU")
                    Text(
                        mtuSlider.roundToInt().toString(),
                        fontFamily = FontFamily.Monospace,
                        color = CyanAccent,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Slider(
                    value = mtuSlider,
                    onValueChange = { mtuSlider = it },
                    onValueChangeFinished = { onMtu(mtuSlider.roundToInt()) },
                    valueRange = 1200f..1500f
                )
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            ToggleRow(
                label = if (fa) "پروکسی محلی ترکیبی (SOCKS5 / HTTP)" else "Local Mixed Proxy (SOCKS5 / HTTP)",
                checked = settings.localProxyEnabled,
                onCheckedChange = onLocalProxyEnabled
            )
            if (settings.localProxyEnabled) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showPortDialog = true }
                        .padding(vertical = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(if (fa) "پورت پروکسی محلی" else "Local Proxy Port", style = MaterialTheme.typography.bodySmall)
                    Text(
                        "127.0.0.1:${settings.mixedPort}",
                        fontFamily = FontFamily.Monospace,
                        color = TealAccent,
                        fontSize = 12.sp
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            ToggleRow(
                label = if (fa) "TLS Fragment (نیازمند sing-box 1.12+)" else "TLS Fragment (requires sing-box 1.12+)",
                checked = settings.fragmentEnabled,
                onCheckedChange = onFragmentEnabled
            )
            ToggleRow(
                label = if (fa) "مسدودسازی QUIC (UDP 443) برای عبور از DPI" else "Block QUIC (UDP 443) for TCP+Fragment Fallback",
                checked = settings.blockQuic,
                onCheckedChange = onBlockQuic
            )
            ToggleRow(
                label = if (fa) "فعال‌سازی IPv6 در تونل" else "Enable IPv6 in Tunnel",
                checked = settings.ipv6Enabled,
                onCheckedChange = onIpv6
            )
            ToggleRow(
                label = if (fa) "اتصال خودکار پس از روشن شدن گوشی" else "Auto-connect on Boot",
                checked = settings.autoConnectOnBoot,
                onCheckedChange = onAutoBoot
            )
            ToggleRow(
                label = if (fa) "جابه‌جایی خودکار سرور (Auto-Failover)" else "Auto-Failover Watchdog",
                checked = settings.autoFailoverEnabled,
                onCheckedChange = onAutoFailover
            )
            OutlinedButton(onClick = onOpenVpnSettings, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.VpnKey, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "تنظیمات Always-on VPN / Kill Switch اندروید" else "Open Always-on VPN / Kill Switch")
            }
        }

        // Automation, Quotas & Operator Profiles
        SettingsSection(if (fa) "بروزرسانی خودکار، سقف مصرف و پروفایل اپراتور" else "Auto-Refresh, Quota & Operator Profiles") {
            Text(if (fa) "بروزرسانی خودکار اشتراک‌ها:" else "Subscription Auto-Refresh:", style = MaterialTheme.typography.bodySmall)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(0 to (if (fa) "خاموش" else "Off"), 6 to "6h", 12 to "12h", 24 to "24h").forEach { (h, lbl) ->
                    FilterChip(
                        selected = settings.subAutoRefreshHours == h,
                        onClick = { onSubAutoRefreshHours(h) },
                        label = { Text(lbl, fontSize = 11.sp) }
                    )
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            var dailyStr by remember(settings.dailyQuotaMb) { mutableStateOf(if (settings.dailyQuotaMb > 0) settings.dailyQuotaMb.toString() else "") }
            var monthlyStr by remember(settings.monthlyQuotaMb) { mutableStateOf(if (settings.monthlyQuotaMb > 0) settings.monthlyQuotaMb.toString() else "") }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = dailyStr,
                    onValueChange = {
                        dailyStr = it.filter(Char::isDigit)
                        onDailyQuotaMb(dailyStr.toIntOrNull() ?: 0)
                    },
                    label = { Text(if (fa) "سقف روزانه (MB)" else "Daily MB") },
                    placeholder = { Text("0") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = monthlyStr,
                    onValueChange = {
                        monthlyStr = it.filter(Char::isDigit)
                        onMonthlyQuotaMb(monthlyStr.toIntOrNull() ?: 0)
                    },
                    label = { Text(if (fa) "سقف ماهانه (MB)" else "Monthly MB") },
                    placeholder = { Text("0") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }
            ToggleRow(
                label = if (fa) "قطع خودکار VPN پس از رسیدن به سقف مصرف" else "Auto-disconnect when quota reached",
                checked = settings.quotaAutoDisconnect,
                onCheckedChange = onQuotaAutoDisconnect
            )
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            ToggleRow(
                label = if (fa) "سوئیچ خودکار پروفایل هنگام تغییر شبکه (Wi-Fi ↔ 4G/5G)" else "Auto-switch profile on Wi-Fi / Mobile Data change",
                checked = settings.autoSwitchOperatorProfile,
                onCheckedChange = onAutoSwitchOperatorProfile
            )
            Button(onClick = onSaveOperatorProfile, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(999.dp)) {
                Text(if (fa) "ذخیره تنظیمات فعلی برای شبکه/اپراتور کنونی" else "Save Profile for Current Network")
            }
            if (settings.operatorProfiles.isNotEmpty()) {
                settings.operatorProfiles.forEach { p ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(p.label, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text(
                                "Frag=${if (p.fragmentEnabled) "ON" else "OFF"} · ${routingShortLabel(p.routingMode, fa)}",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        TextButton(onClick = { onApplyOperatorProfile(p.key) }) {
                            Text(if (fa) "اعمال" else "Apply", fontSize = 12.sp)
                        }
                        IconButton(onClick = { onDeleteOperatorProfile(p.key) }, modifier = Modifier.size(32.dp)) {
                            Icon(Icons.Rounded.Delete, contentDescription = null, tint = RedErr, modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
        }

        // Split Tunneling
        SettingsSection(if (fa) "تونل تفکیکی برنامه‌ها (Split Tunnel)" else "Per-App Split Tunneling") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterChip(
                    selected = settings.splitTunnelMode == SplitTunnelMode.DISABLED,
                    onClick = { onSplitMode(SplitTunnelMode.DISABLED) },
                    label = { Text(if (fa) "خاموش" else "Off") }
                )
                FilterChip(
                    selected = settings.splitTunnelMode == SplitTunnelMode.BYPASS_SELECTED,
                    onClick = { onSplitMode(SplitTunnelMode.BYPASS_SELECTED) },
                    label = { Text(if (fa) "مستثنی" else "Bypass") }
                )
                FilterChip(
                    selected = settings.splitTunnelMode == SplitTunnelMode.ONLY_SELECTED,
                    onClick = { onSplitMode(SplitTunnelMode.ONLY_SELECTED) },
                    label = { Text(if (fa) "فقط انتخابی" else "Only") }
                )
            }
            OutlinedButton(
                onClick = {
                    onLoadApps()
                    showAppPicker = true
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Apps, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    if (fa) "انتخاب برنامه‌ها (${settings.splitTunnelApps.size})"
                    else "Select Apps (${settings.splitTunnelApps.size})"
                )
            }
        }

        // Backup & Restore + Engine + Updates
        SettingsSection(if (fa) "پشتیبان‌گیری، هسته و به‌روزرسانی" else "Backup, Core & Updates") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(onClick = onExportBackupFile, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Rounded.Upload, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(if (fa) "ذخیره فایل" else "Save File", fontSize = 12.sp)
                }
                OutlinedButton(onClick = onImportBackupFile, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(if (fa) "باز کردن فایل" else "Open File", fontSize = 12.sp)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    if (fa) "اسنپ‌شات‌های خودکار (۵ نسخه آخر)" else "Auto-Backups (last 5 snapshots)",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                TextButton(onClick = onCreateAutoBackup) {
                    Text(if (fa) "ذخیره فوری" else "Snapshot Now", fontSize = 11.sp)
                }
            }
            if (autoBackups.isNotEmpty()) {
                val snapFmt = remember { java.text.SimpleDateFormat("MM-dd HH:mm", java.util.Locale.US) }
                autoBackups.forEach { snap ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                snap.fileName.removePrefix("sayeban_").removeSuffix(".json"),
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                "${snapFmt.format(java.util.Date(snap.createdAtMs))} · ${snap.sizeBytes / 1024} KB",
                                fontSize = 10.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        TextButton(onClick = { onRestoreAutoBackup(snap.fileName) }) {
                            Text(if (fa) "بازیابی" else "Restore", fontSize = 11.sp)
                        }
                        IconButton(onClick = { onDeleteAutoBackup(snap.fileName) }, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Rounded.Delete, contentDescription = null, modifier = Modifier.size(15.dp))
                        }
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        val backup = onExportBackupJson()
                        clipboard.setText(AnnotatedString(backup))
                        onNotify(if (fa) "نسخه پشتیبان در کلیپ‌بورد کپی شد" else "Backup JSON copied")
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "کپی JSON" else "Copy JSON", fontSize = 11.sp)
                }
                OutlinedButton(
                    onClick = {
                        val clip = clipboard.getText()?.text.orEmpty()
                        if (clip.isBlank()) {
                            onNotify(if (fa) "کلیپ‌بورد خالی است" else "Clipboard is empty")
                        } else {
                            onImportBackupJson(clip)
                        }
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (fa) "بازیابی متن" else "Paste JSON", fontSize = 11.sp)
                }
            }
            OutlinedButton(
                onClick = { showEncryptedSyncDialog = true },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(17.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "همگام‌سازی رمزنگاری‌شده (AES-256-GCM)" else "Encrypted Sync (AES-256-GCM)")
            }
            OutlinedButton(
                onClick = {
                    val pm = context.getSystemService(PowerManager::class.java)
                    val pkg = context.packageName
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm?.isIgnoringBatteryOptimizations(pkg) == true) {
                        onNotify(if (fa) "معافیت بهینه‌سازی باتری از قبل فعال است" else "Battery optimization already ignored")
                    } else {
                        val launched = runCatching {
                            val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                data = Uri.parse("package:$pkg")
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            context.startActivity(i)
                        }.isSuccess
                        if (!launched) {
                            runCatching {
                                context.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                            }.onFailure {
                                onNotify(if (fa) "تنظیمات باتری باز نشد" else "Could not open battery settings")
                            }
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.BatteryChargingFull, contentDescription = null, modifier = Modifier.size(17.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "معافیت از بهینه‌سازی باتری (Doze)" else "Ignore Battery Optimizations (Doze)")
            }
            Button(onClick = onCheckUpdates, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.SystemUpdate, contentDescription = null, modifier = Modifier.size(17.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "بررسی نسخه جدید از GitHub" else "Check for Updates (GitHub)")
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(if (fa) "وضعیت هسته libbox" else "libbox Core Status")
                Text(
                    text = if (tunnel.engineAvailable) {
                        if (fa) "نصب‌شده (${tunnel.engineVersion})" else "Ready (${tunnel.engineVersion})"
                    } else {
                        if (fa) "موجود نیست" else "Missing AAR"
                    },
                    color = if (tunnel.engineAvailable) GreenOk else AmberWarn,
                    fontWeight = FontWeight.SemiBold
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(if (fa) "نسخه اندروید سایه‌بان" else "Sayeban Android Version")
                Text("v${BuildConfig.VERSION_NAME}", color = CyanAccent, fontWeight = FontWeight.SemiBold)
            }
            OutlinedButton(
                onClick = {
                    val json = onExportJson()
                    if (json != null) {
                        clipboard.setText(AnnotatedString(json))
                        onNotify(if (fa) "کانفیگ JSON کپی شد" else "sing-box JSON copied")
                    } else {
                        onNotify(if (fa) "ابتدا یک سرور انتخاب کنید" else "Select a server first")
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (fa) "کپی کانفیگ JSON هسته sing-box" else "Copy sing-box JSON Config")
            }
        }
    }

    if (showDnsDialog) {
        var dns by remember { mutableStateOf(settings.dnsServer) }
        AlertDialog(
            onDismissRequest = { showDnsDialog = false },
            title = { Text(if (fa) "DNS اصلی (DoH)" else "Remote DNS (DoH)") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = dns,
                        onValueChange = { dns = it },
                        singleLine = true,
                        placeholder = { Text("https://1.1.1.1/dns-query") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    listOf(
                        "Cloudflare" to "https://1.1.1.1/dns-query",
                        "Google" to "https://dns.google/dns-query",
                        "Quad9" to "https://dns.quad9.net/dns-query",
                        "AdGuard" to "https://dns.adguard-dns.com/dns-query"
                    ).forEach { (label, value) ->
                        FilterChip(
                            selected = dns.trim() == value,
                            onClick = { dns = value },
                            label = { Text("$label · $value", maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) }
                        )
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onDnsServer(dns)
                    showDnsDialog = false
                }) {
                    Text(if (fa) "ذخیره" else "Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDnsDialog = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    if (showDomesticDnsDialog) {
        var dns by remember { mutableStateOf(settings.domesticDns) }
        AlertDialog(
            onDismissRequest = { showDomesticDnsDialog = false },
            title = { Text(if (fa) "DNS داخلی" else "Domestic DNS") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = dns,
                        onValueChange = { dns = it },
                        singleLine = true,
                        placeholder = { Text("1.1.1.1") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "1.1.1.1" to "1.1.1.1",
                            "8.8.8.8" to "8.8.8.8",
                            "9.9.9.9" to "9.9.9.9",
                            "Shecan" to "178.22.122.100",
                            "403" to "10.202.10.202",
                            "AliDNS" to "223.5.5.5"
                        ).forEach { (label, value) ->
                            FilterChip(
                                selected = dns.trim() == value,
                                onClick = { dns = value },
                                label = { Text("$label · $value", fontSize = 11.sp) }
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    onDomesticDns(dns)
                    showDomesticDnsDialog = false
                }) {
                    Text(if (fa) "ذخیره" else "Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDomesticDnsDialog = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    if (showCustomDomainsDialog) {
        var direct by remember { mutableStateOf(settings.customDirectDomains) }
        var proxy by remember { mutableStateOf(settings.customProxyDomains) }
        var block by remember { mutableStateOf(settings.customBlockDomains) }
        AlertDialog(
            onDismissRequest = { showCustomDomainsDialog = false },
            title = { Text(if (fa) "دامنه‌های سفارشی و بلاک" else "Custom Domains & Block List") },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = direct,
                        onValueChange = { direct = it },
                        label = { Text(if (fa) "مستقیم (با کاما یا خط جدید)" else "Direct (comma/newline)") },
                        placeholder = { Text("digikala.com, aparat.com") },
                        modifier = Modifier.fillMaxWidth().height(80.dp)
                    )
                    OutlinedTextField(
                        value = proxy,
                        onValueChange = { proxy = it },
                        label = { Text(if (fa) "پروکسی (با کاما یا خط جدید)" else "Proxy (comma/newline)") },
                        placeholder = { Text("example.com") },
                        modifier = Modifier.fillMaxWidth().height(80.dp)
                    )
                    OutlinedTextField(
                        value = block,
                        onValueChange = { block = it },
                        label = { Text(if (fa) "بلاک / تبلیغات (Reject)" else "Block / Reject Domains") },
                        placeholder = { Text("ads.example.com") },
                        modifier = Modifier.fillMaxWidth().height(80.dp)
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    onCustomDirectDomains(direct)
                    onCustomProxyDomains(proxy)
                    onCustomBlockDomains(block)
                    showCustomDomainsDialog = false
                }) {
                    Text(if (fa) "ذخیره" else "Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCustomDomainsDialog = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    if (showSplitDnsDialog) {
        var boot by remember { mutableStateOf(settings.bootstrapDns) }
        var aiDns by remember { mutableStateOf(settings.splitDns.aiDns) }
        var streamDns by remember { mutableStateOf(settings.splitDns.streamingDns) }
        var workDns by remember { mutableStateOf(settings.splitDns.workDns) }
        var workDom by remember { mutableStateOf(settings.splitDns.workDomains) }
        AlertDialog(
            onDismissRequest = { showSplitDnsDialog = false },
            title = { Text(if (fa) "تنظیمات Split-DNS و Bootstrap" else "Split-DNS & Bootstrap") },
            text = {
                Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(boot, { boot = it }, singleLine = true, label = { Text("Bootstrap DNS IP") }, modifier = Modifier.fillMaxWidth())
                    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "1.1.1.1" to "1.1.1.1",
                            "8.8.8.8" to "8.8.8.8",
                            "9.9.9.9" to "9.9.9.9",
                            "Shecan" to "178.22.122.100",
                            "403" to "10.202.10.202",
                            "AliDNS" to "223.5.5.5"
                        ).forEach { (label, value) ->
                            FilterChip(selected = boot.trim() == value, onClick = { boot = value }, label = { Text(label, fontSize = 10.sp) })
                        }
                    }
                    OutlinedTextField(aiDns, { aiDns = it }, singleLine = true, label = { Text("AI DNS (DoH)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(streamDns, { streamDns = it }, singleLine = true, label = { Text("Streaming DNS (DoH)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(workDns, { workDns = it }, singleLine = true, label = { Text("Work DNS (DoH)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(workDom, { workDom = it }, label = { Text(if (fa) "دامنه‌های کاری (کاما)" else "Work Domains (comma)") }, modifier = Modifier.fillMaxWidth().height(72.dp))
                }
            },
            confirmButton = {
                Button(onClick = {
                    onBootstrapDns(boot)
                    onSplitDns(settings.splitDns.copy(aiDns = aiDns.trim(), streamingDns = streamDns.trim(), workDns = workDns.trim(), workDomains = workDom.trim()))
                    showSplitDnsDialog = false
                }) { Text(if (fa) "ذخیره" else "Save") }
            },
            dismissButton = {
                TextButton(onClick = { showSplitDnsDialog = false }) { Text(if (fa) "انصراف" else "Cancel") }
            }
        )
    }

    if (showPortDialog) {
        var portStr by remember { mutableStateOf(settings.mixedPort.toString()) }
        AlertDialog(
            onDismissRequest = { showPortDialog = false },
            title = { Text(if (fa) "پورت پروکسی محلی" else "Local Proxy Port") },
            text = {
                OutlinedTextField(
                    value = portStr,
                    onValueChange = { portStr = it.filter(Char::isDigit) },
                    singleLine = true,
                    placeholder = { Text("10808") }
                )
            },
            confirmButton = {
                Button(onClick = {
                    portStr.toIntOrNull()?.let { onMixedPort(it) }
                    showPortDialog = false
                }) {
                    Text(if (fa) "ذخیره" else "Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPortDialog = false }) {
                    Text(if (fa) "انصراف" else "Cancel")
                }
            }
        )
    }

    if (showAppPicker) {
        var search by remember { mutableStateOf("") }
        val filtered = installedApps.filter {
            val q = search.trim().lowercase()
            q.isEmpty() || it.label.lowercase().contains(q) || it.packageName.lowercase().contains(q)
        }
        AlertDialog(
            onDismissRequest = { showAppPicker = false },
            title = { Text(if (fa) "انتخاب برنامه‌ها" else "Select Applications") },
            text = {
                Column(modifier = Modifier.height(380.dp)) {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text(if (fa) "جستجو..." else "Search...") }
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        TextButton(onClick = onSelectIranBanksPreset) {
                            Text(if (fa) "بانک‌های ایرانی و داخلی" else "Iran Banks & Local", fontSize = 11.sp, color = CyanAccent)
                        }
                        TextButton(onClick = onSelectAllUserApps) {
                            Text(if (fa) "اپ‌های کاربری" else "User Apps", fontSize = 11.sp)
                        }
                        TextButton(onClick = onClearSplitApps) {
                            Text(if (fa) "پاک کردن" else "Clear All", fontSize = 11.sp, color = RedErr)
                        }
                    }
                    if (installedApps.isEmpty()) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    } else {
                        LazyColumn {
                            items(filtered, key = { it.packageName }) { app ->
                                val checked = settings.splitTunnelApps.contains(app.packageName)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onToggleSplitApp(app.packageName) }
                                        .padding(vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Checkbox(checked = checked, onCheckedChange = { onToggleSplitApp(app.packageName) })
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(app.label, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            app.packageName,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = { showAppPicker = false }) {
                    Text(if (fa) "تایید" else "Done")
                }
            }
        )
    }

    if (showEncryptedSyncDialog) {
        var pass by remember { mutableStateOf("") }
        var statusMsg by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showEncryptedSyncDialog = false },
            title = { Text(if (fa) "همگام‌سازی رمزنگاری‌شده" else "Encrypted Sync (AES-256-GCM)") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        if (fa) "یک گذرواژه حداقل ۶ کاراکتری برای رمزگذاری یا رمزگشایی نسخه پشتیبان کامل (نودها، اشتراک‌ها، قوانین و تم‌ها) وارد کنید."
                        else "Enter a passphrase (6+ chars) to encrypt or decrypt a full backup (nodes, subscriptions, rules, themes).",
                        style = MaterialTheme.typography.bodySmall
                    )
                    OutlinedTextField(
                        value = pass,
                        onValueChange = { pass = it },
                        singleLine = true,
                        label = { Text(if (fa) "گذرواژه رمزنگاری" else "Passphrase") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (statusMsg.isNotBlank()) {
                        Text(statusMsg, fontSize = 11.sp, color = CyanAccent)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                val res = onExportEncryptedSync?.invoke(pass)
                                if (res == null) {
                                    statusMsg = if (fa) "در دسترس نیست" else "Unavailable"
                                } else {
                                    res.onSuccess { enc ->
                                        clipboard.setText(AnnotatedString(enc))
                                        onNotify(if (fa) "پشتیبان رمزنگاری‌شده در کلیپ‌بورد کپی شد" else "Encrypted backup copied")
                                        showEncryptedSyncDialog = false
                                    }.onFailure { statusMsg = it.message ?: "Error" }
                                }
                            },
                            enabled = pass.length >= 6,
                            modifier = Modifier.weight(1f)
                        ) { Text(if (fa) "خروجی رمز‌شده" else "Export", fontSize = 11.sp) }
                        OutlinedButton(
                            onClick = {
                                val clip = clipboard.getText()?.text.orEmpty()
                                if (clip.isBlank()) {
                                    statusMsg = if (fa) "کلیپ‌بورد خالی است" else "Clipboard is empty"
                                } else {
                                    val res = onImportEncryptedSync?.invoke(clip, pass)
                                    res?.onSuccess {
                                        onNotify(if (fa) "پشتیبان رمزنگاری‌شده بازیابی شد" else "Encrypted backup restored")
                                        showEncryptedSyncDialog = false
                                    }?.onFailure { statusMsg = it.message ?: "Decrypt failed" }
                                }
                            },
                            enabled = pass.length >= 6,
                            modifier = Modifier.weight(1f)
                        ) { Text(if (fa) "بازیابی از حافظه" else "Restore", fontSize = 11.sp) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = {
                                val res = onExportEncryptedQrFrames?.invoke(pass)
                                if (res == null) {
                                    statusMsg = if (fa) "در دسترس نیست" else "Unavailable"
                                } else {
                                    res.onSuccess { (envelope, frames) ->
                                        onShowEncryptedQr?.invoke(envelope, frames)
                                        showEncryptedSyncDialog = false
                                    }.onFailure { statusMsg = it.message ?: "QR error" }
                                }
                            },
                            enabled = pass.length >= 6 && onExportEncryptedQrFrames != null,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (fa) "انتقال با QR" else "Show QR", fontSize = 11.sp)
                        }
                        OutlinedButton(
                            onClick = {
                                showEncryptedSyncDialog = false
                                onScanEncryptedQr?.invoke()
                            },
                            enabled = onScanEncryptedQr != null,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.QrCodeScanner, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (fa) "اسکن QR" else "Scan QR", fontSize = 11.sp)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showEncryptedSyncDialog = false }) {
                    Text(if (fa) "بستن" else "Close")
                }
            }
        )
    }
}

@Composable
private fun SettingsSection(title: String, content: @Composable () -> Unit) {
    val style = LocalSayebanStyle.current
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(style.cornerRadius),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)),
        border = if (style.borderWidth > 0.dp) {
            BorderStroke(style.borderWidth, MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha))
        } else null
    ) {
        Column(
            modifier = Modifier.padding(style.cardPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                title,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.primary,
                fontSize = 13.sp
            )
            content()
        }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

fun navIcon(tab: Int): ImageVector = when (tab) {
    0 -> Icons.Rounded.Home
    1 -> Icons.Rounded.Shield
    2 -> Icons.Rounded.Science
    3 -> Icons.Rounded.Build
    else -> Icons.Rounded.Settings
}

private fun routingShortLabel(mode: RoutingMode, fa: Boolean): String = when (mode) {
    RoutingMode.ALL -> if (fa) "همه ترافیک" else "Global"
    RoutingMode.BYPASS_LAN -> if (fa) "فقط LAN" else "LAN Bypass"
    RoutingMode.BYPASS_LAN_AND_IR -> if (fa) "LAN + .ir" else "LAN + .ir"
}

private fun pingBadgeColor(pingMs: Int?): Color = when {
    pingMs == null || pingMs <= 0 -> Color(0xFF64748B)
    pingMs < 200 -> GreenOk
    pingMs < 500 -> AmberWarn
    else -> RedErr
}

private fun formatDuration(totalSec: Long): String {
    val h = totalSec / 3600
    val m = (totalSec % 3600) / 60
    val s = totalSec % 60
    return if (h > 0) String.format(Locale.US, "%02d:%02d:%02d", h, m, s)
    else String.format(Locale.US, "%02d:%02d", m, s)
}

private fun formatBytes(bytes: Long): String {
    val gb = bytes / (1024.0 * 1024.0 * 1024.0)
    return if (gb >= 1.0) String.format(Locale.US, "%.2f GB", gb)
    else String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
}

private fun formatSpeedBps(bytesPerSec: Long): String {
    val v = bytesPerSec.coerceAtLeast(0L).toDouble()
    return when {
        v >= 1024.0 * 1024.0 -> String.format(Locale.US, "%.2f MB/s", v / (1024.0 * 1024.0))
        v >= 1024.0 -> String.format(Locale.US, "%.1f KB/s", v / 1024.0)
        else -> "${v.toLong()} B/s"
    }
}
