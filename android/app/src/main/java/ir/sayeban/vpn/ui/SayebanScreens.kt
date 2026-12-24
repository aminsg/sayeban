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
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RssFeed
import androidx.compose.material.icons.rounded.Science
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material.icons.rounded.VpnKey
import androidx.compose.material.icons.rounded.WarningAmber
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
import ir.sayeban.vpn.model.TunnelState
import ir.sayeban.vpn.ui.theme.ACCENT_SWATCHES
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.LocalSayebanStyle
import ir.sayeban.vpn.ui.theme.RedErr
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
    fa: Boolean,
    onToggleConnect: () -> Unit,
    onPingSelected: () -> Unit,
    onSelectFastest: () -> Unit,
    onImportClipboard: () -> Unit,
    onGoNodes: () -> Unit,
    onGoSubs: () -> Unit,
    onGoLogs: () -> Unit,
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

        // Top status strip: connection badge + libbox version
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = ringColor.copy(alpha = 0.14f),
                border = BorderStroke(1.dp, ringColor.copy(alpha = 0.45f))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(ringColor)
                    )
                    Text(
                        text = when (tunnel.phase) {
                            TunnelPhase.CONNECTED -> if (fa) "متصل" else "Connected"
                            TunnelPhase.CONNECTING -> if (fa) "در حال اتصال" else "Connecting"
                            TunnelPhase.ERROR -> if (fa) "خطای اتصال" else "Error"
                            TunnelPhase.DISCONNECTED -> if (fa) "آماده اتصال" else "Ready"
                        },
                        color = ringColor,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.sp
                    )
                }
            }

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)),
                modifier = Modifier.clickable(onClick = onGoLogs)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        Icons.Rounded.Terminal,
                        contentDescription = null,
                        tint = if (tunnel.engineAvailable) CyanAccent else AmberWarn,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = if (tunnel.engineAvailable) tunnel.engineVersion.ifBlank { "libbox" } else "No Core",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
        }

        Spacer(Modifier.height(22.dp))

        // Glowing multi-ring animated power button
        Box(
            modifier = Modifier.size(220.dp),
            contentAlignment = Alignment.Center
        ) {
            Box(
                modifier = Modifier
                    .size(204.dp)
                    .graphicsLayer {
                        scaleX = pulseScale
                        scaleY = pulseScale
                        alpha = pulseAlpha
                    }
                    .clip(CircleShape)
                    .background(ringColor)
            )
            Box(
                modifier = Modifier
                    .size(182.dp)
                    .clip(CircleShape)
                    .border(1.5.dp, ringColor.copy(alpha = 0.35f), CircleShape)
            )
            Box(
                modifier = Modifier
                    .size(164.dp)
                    .clip(CircleShape)
                    .background(
                        Brush.radialGradient(
                            listOf(
                                ringColor.copy(alpha = 0.28f),
                                MaterialTheme.colorScheme.surface
                            )
                        )
                    )
                    .border(3.dp, ringColor.copy(alpha = 0.8f), CircleShape)
                    .clickable(onClick = onToggleConnect),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    if (tunnel.phase == TunnelPhase.CONNECTING) {
                        CircularProgressIndicator(
                            color = ringColor,
                            strokeWidth = 3.dp,
                            modifier = Modifier.size(44.dp)
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.PowerSettingsNew,
                            contentDescription = null,
                            tint = ringColor,
                            modifier = Modifier.size(52.dp)
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = when (tunnel.phase) {
                            TunnelPhase.CONNECTED -> if (fa) "قطع اتصال" else "Disconnect"
                            TunnelPhase.CONNECTING -> if (fa) "صبر کنید" else "Connecting"
                            else -> if (fa) "اتصال" else "Connect"
                        },
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (tunnel.phase == TunnelPhase.CONNECTED && tunnel.connectedSinceMs > 0L) {
                        Text(
                            text = formatDuration((nowMs - tunnel.connectedSinceMs).coerceAtLeast(0L) / 1000L),
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            color = GreenOk
                        )
                    }
                }
            }
        }

        // Live real delay & exit IP readout when connected
        if (tunnel.phase == TunnelPhase.CONNECTED && (tunnel.realDelayMs != null || tunnel.exitIp.isNotBlank())) {
            Spacer(Modifier.height(8.dp))
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (tunnel.realDelayMs != null) {
                    InfoTag(
                        label = "${tunnel.realDelayMs} ms",
                        color = pingBadgeColor(tunnel.realDelayMs),
                        icon = Icons.Rounded.Speed
                    )
                }
                if (tunnel.exitIp.isNotBlank()) {
                    InfoTag(
                        label = tunnel.exitIp,
                        color = CyanAccent,
                        icon = Icons.Rounded.Public
                    )
                }
            }
        }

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

        Spacer(Modifier.height(14.dp))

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

        // Quick Actions 2x2 Grid
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.ContentPaste,
                label = if (fa) "وارد کردن" else "Paste URI",
                onClick = onImportClipboard
            )
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.NetworkCheck,
                label = if (fa) "تست پینگ" else "Ping Node",
                enabled = selectedNode != null,
                onClick = onPingSelected
            )
        }
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            QuickActionButton(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.Bolt,
                label = if (fa) "انتخاب سریع‌ترین" else "Smart Best",
                enabled = nodeCount > 0 && !busyTesting,
                onClick = onSelectFastest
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
    busyTesting: Boolean,
    fa: Boolean,
    onSelect: (String) -> Unit,
    onSelectAndConnect: (String) -> Unit,
    onRename: (id: String, name: String) -> Unit,
    onUpsertNode: (NodeItem) -> Unit,
    onDelete: (String) -> Unit,
    onRemoveDead: () -> Unit,
    onSelectFastest: () -> Unit,
    onPingAll: () -> Unit,
    onImportText: (String) -> Unit,
    onExportNodeJson: (NodeItem) -> String,
    onShowQr: (title: String, payload: String) -> Unit = { _, _ -> },
    onScanQr: () -> Unit = {},
    onTrimTop: (Int) -> Unit = {},
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val style = LocalSayebanStyle.current
    var query by remember { mutableStateOf("") }
    var protoFilter by remember { mutableStateOf<ProtocolType?>(null) }
    var sortByPing by remember { mutableStateOf(true) }
    var showAddDialog by remember { mutableStateOf(false) }
    var detailNode by remember { mutableStateOf<NodeItem?>(null) }
    var confirmDeleteNode by remember { mutableStateOf<NodeItem?>(null) }

    val deadCount = remember(nodes) { nodes.count { it.pingMs != null && it.pingMs <= 0 } }

    val filtered = remember(nodes, query, protoFilter, sortByPing) {
        val base = nodes.filter { n ->
            val matchProto = protoFilter == null || n.protocol == protoFilter
            val q = query.trim().lowercase()
            val matchQ = q.isEmpty() || n.name.lowercase().contains(q) || n.server.lowercase().contains(q)
            matchProto && matchQ
        }
        if (sortByPing) {
            base.sortedWith(
                compareBy<NodeItem> { it.pingMs == null || it.pingMs <= 0 }
                    .thenBy { it.pingMs ?: Int.MAX_VALUE }
                    .thenBy { it.name.lowercase() }
            )
        } else {
            base.sortedBy { it.name.lowercase() }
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
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text(if (fa) "نگهداری ۱۰ برتر" else "Keep Top 10", fontSize = 12.sp)
                }
            }
            if (deadCount > 0) {
                OutlinedButton(
                    onClick = onRemoveDead,
                    shape = RoundedCornerShape(10.dp),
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

        // Protocol Filter chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterChip(
                selected = protoFilter == null,
                onClick = { protoFilter = null },
                label = { Text(if (fa) "همه (${nodes.size})" else "All (${nodes.size})", fontSize = 12.sp) }
            )
            ProtocolType.entries.forEach { proto ->
                val count = nodes.count { it.protocol == proto }
                if (count > 0) {
                    FilterChip(
                        selected = protoFilter == proto,
                        onClick = { protoFilter = if (protoFilter == proto) null else proto },
                        label = { Text("${proto.label} ($count)", fontSize = 12.sp) }
                    )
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
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onSelect(node.id) },
                        shape = RoundedCornerShape(style.cornerRadius),
                        colors = CardDefaults.cardColors(
                            containerColor = if (selected) {
                                MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                            } else {
                                MaterialTheme.colorScheme.surface.copy(alpha = style.surfaceAlpha)
                            }
                        ),
                        border = if (selected || style.borderWidth > 0.dp) {
                            BorderStroke(
                                if (selected) 1.5.dp else style.borderWidth,
                                if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = style.borderAlpha)
                            )
                        } else null
                    ) {
                        Column(modifier = Modifier.padding(horizontal = style.cardPadding, vertical = 12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (selected) {
                                    Icon(
                                        Icons.Rounded.CheckCircle,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = node.name,
                                        fontWeight = FontWeight.SemiBold,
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
                                PingBadge(node.pingMs)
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
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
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
                Button(onClick = {
                    val edited = buildEditedNode()
                    onUpsertNode(edited)
                    onSelectAndConnect(edited.id)
                    detailNode = null
                }) {
                    Text(if (fa) "ذخیره و اتصال" else "Save & Connect")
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
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = if (fa) "گزارش زنده هسته (${logs.size})" else "Core Logs (${logs.size})",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                modifier = Modifier.weight(1f)
            )
            OutlinedButton(
                onClick = {
                    if (logs.isNotEmpty()) {
                        clipboard.setText(AnnotatedString(logs.joinToString("\n")))
                        onNotify(if (fa) "تمام گزارش‌ها کپی شد" else "Logs copied")
                    }
                },
                enabled = logs.isNotEmpty(),
                contentPadding = PaddingValues(horizontal = 10.dp)
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (fa) "کپی" else "Copy", fontSize = 12.sp)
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
    onNotify: (String) -> Unit
) {
    val clipboard = LocalClipboardManager.current
    val style = LocalSayebanStyle.current
    var showAppPicker by remember { mutableStateOf(false) }
    var showDnsDialog by remember { mutableStateOf(false) }
    var showDomesticDnsDialog by remember { mutableStateOf(false) }
    var showSplitDnsDialog by remember { mutableStateOf(false) }
    var showCustomDomainsDialog by remember { mutableStateOf(false) }
    var showPortDialog by remember { mutableStateOf(false) }
    var mtuSlider by remember(settings.mtu) { mutableFloatStateOf(settings.mtu.toFloat()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(style.sectionGap)
    ) {
        // Appearance, 20-Theme Studio & Language
        SettingsSection(if (fa) "استودیو ظاهر (۲۰ تم) و زبان" else "20-Theme Studio & Language") {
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(if (fa) "انتخاب تم (${SAYEBAN_THEME_PRESETS.size} قالب)" else "Theme Preset (${SAYEBAN_THEME_PRESETS.size})", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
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
            Button(onClick = onSaveOperatorProfile, modifier = Modifier.fillMaxWidth()) {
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
                        placeholder = { Text("223.5.5.5") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    listOf(
                        "AliDNS (پایدار)" to "223.5.5.5",
                        "Shecan IP" to "178.22.122.100",
                        "403 IP" to "10.202.10.202",
                        "Radar Game" to "10.202.10.10"
                    ).forEach { (label, value) ->
                        FilterChip(
                            selected = dns.trim() == value,
                            onClick = { dns = value },
                            label = { Text("$label · $value", fontSize = 11.sp) }
                        )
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
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        TextButton(onClick = onSelectAllUserApps) {
                            Text(if (fa) "انتخاب اپ‌های کاربری" else "User Apps", fontSize = 12.sp)
                        }
                        TextButton(onClick = onClearSplitApps) {
                            Text(if (fa) "پاک کردن همه" else "Clear All", fontSize = 12.sp, color = RedErr)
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
