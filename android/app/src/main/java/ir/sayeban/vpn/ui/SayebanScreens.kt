package ir.sayeban.vpn.ui

import androidx.compose.animation.animateColorAsState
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ContentPaste
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.NetworkCheck
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RssFeed
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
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
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.sayeban.vpn.BuildConfig
import ir.sayeban.vpn.model.InstalledAppInfo
import ir.sayeban.vpn.model.NodeItem
import ir.sayeban.vpn.model.ProtocolType
import ir.sayeban.vpn.model.RoutingMode
import ir.sayeban.vpn.model.SayebanSettings
import ir.sayeban.vpn.model.SplitTunnelMode
import ir.sayeban.vpn.model.SubscriptionItem
import ir.sayeban.vpn.model.TunnelPhase
import ir.sayeban.vpn.model.TunnelState
import ir.sayeban.vpn.ui.theme.AmberWarn
import ir.sayeban.vpn.ui.theme.CyanAccent
import ir.sayeban.vpn.ui.theme.GreenOk
import ir.sayeban.vpn.ui.theme.RedErr
import ir.sayeban.vpn.ui.theme.TealAccent
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HomeScreen(
    tunnel: TunnelState,
    selectedNode: NodeItem?,
    nodeCount: Int,
    fa: Boolean,
    onToggleConnect: () -> Unit,
    onPingSelected: () -> Unit,
    onImportClipboard: () -> Unit,
    onGoNodes: () -> Unit,
    onGoSubs: () -> Unit
) {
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
        label = "ring"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Engine readiness banner if libbox.aar is not embedded yet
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
                            "برای اتصال واقعی تونل، APK را با GitHub Actions بسازید یا فایل libbox.aar را در app/libs/ قرار دهید."
                        } else {
                            "Build via GitHub Actions or place libbox.aar in app/libs/ to enable real tunneling."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
            Spacer(Modifier.height(16.dp))
        }

        // Status pill
        Surface(
            shape = RoundedCornerShape(50),
            color = ringColor.copy(alpha = 0.14f),
            border = BorderStroke(1.dp, ringColor.copy(alpha = 0.45f))
        ) {
            Text(
                text = when (tunnel.phase) {
                    TunnelPhase.CONNECTED -> if (fa) "متصل و رمزنگاری‌شده" else "Connected & Encrypted"
                    TunnelPhase.CONNECTING -> if (fa) "در حال اتصال..." else "Connecting..."
                    TunnelPhase.ERROR -> if (fa) "خطای اتصال" else "Connection Error"
                    TunnelPhase.DISCONNECTED -> if (fa) "آماده اتصال" else "Ready to Connect"
                },
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
                color = ringColor,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp
            )
        }

        Spacer(Modifier.height(28.dp))

        // Animated circular power core
        Box(
            modifier = Modifier
                .size(188.dp)
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        listOf(ringColor.copy(alpha = 0.24f), MaterialTheme.colorScheme.surface)
                    )
                )
                .border(3.dp, ringColor.copy(alpha = 0.72f), CircleShape)
                .clickable(onClick = onToggleConnect),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                if (tunnel.phase == TunnelPhase.CONNECTING) {
                    CircularProgressIndicator(
                        color = ringColor,
                        strokeWidth = 3.dp,
                        modifier = Modifier.size(48.dp)
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.PowerSettingsNew,
                        contentDescription = null,
                        tint = ringColor,
                        modifier = Modifier.size(56.dp)
                    )
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = when (tunnel.phase) {
                        TunnelPhase.CONNECTED -> if (fa) "قطع اتصال" else "Disconnect"
                        TunnelPhase.CONNECTING -> if (fa) "صبر کنید" else "Wait"
                        else -> if (fa) "اتصال" else "Connect"
                    },
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    color = MaterialTheme.colorScheme.onSurface
                )
                if (tunnel.phase == TunnelPhase.CONNECTED && tunnel.connectedSinceMs > 0L) {
                    Text(
                        text = formatDuration((nowMs - tunnel.connectedSinceMs).coerceAtLeast(0L) / 1000L),
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        if (tunnel.message.isNotBlank() && tunnel.phase == TunnelPhase.ERROR) {
            Spacer(Modifier.height(14.dp))
            Text(
                text = tunnel.message,
                color = RedErr,
                style = MaterialTheme.typography.bodySmall
            )
        }

        Spacer(Modifier.height(28.dp))

        // Active server card
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(onClick = onGoNodes),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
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
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = if (selectedNode != null) {
                            "${selectedNode.protocol.label} · ${selectedNode.server}:${selectedNode.port}"
                        } else {
                            if (fa) "برای افزودن یا انتخاب سرور بزنید" else "Tap to add or select a server"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (selectedNode != null) {
                    val pingText = selectedNode.pingMs?.let { "${it}ms" } ?: "—"
                    val pingColor = pingBadgeColor(selectedNode.pingMs)
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = pingColor.copy(alpha = 0.14f)
                    ) {
                        Text(
                            text = pingText,
                            color = pingColor,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        // Quick action row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onImportClipboard,
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Rounded.ContentPaste, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "از کلیپ‌بورد" else "Clipboard", maxLines = 1)
            }
            OutlinedButton(
                onClick = onPingSelected,
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(12.dp),
                enabled = selectedNode != null
            ) {
                Icon(Icons.Rounded.NetworkCheck, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(if (fa) "تست پینگ" else "Ping", maxLines = 1)
            }
        }

        Spacer(Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "سرورهای ذخیره‌شده" else "Saved Servers",
                value = nodeCount.toString(),
                onClick = onGoNodes
            )
            StatCard(
                modifier = Modifier.weight(1f),
                title = if (fa) "مدیریت اشتراک" else "Subscriptions",
                value = if (fa) "به‌روزرسانی" else "Manage",
                onClick = onGoSubs
            )
        }
    }
}

@Composable
private fun StatCard(
    modifier: Modifier = Modifier,
    title: String,
    value: String,
    onClick: () -> Unit
) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(title, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(4.dp))
            Text(value, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
        }
    }
}

@Composable
fun NodesScreen(
    nodes: List<NodeItem>,
    selectedNodeId: String?,
    busyTesting: Boolean,
    fa: Boolean,
    onSelect: (String) -> Unit,
    onDelete: (String) -> Unit,
    onPingAll: () -> Unit,
    onImportText: (String) -> Unit
) {
    var query by remember { mutableStateOf("") }
    var protoFilter by remember { mutableStateOf<ProtocolType?>(null) }
    var showAddDialog by remember { mutableStateOf(false) }

    val filtered = remember(nodes, query, protoFilter) {
        nodes.filter { n ->
            val matchProto = protoFilter == null || n.protocol == protoFilter
            val q = query.trim().lowercase()
            val matchQ = q.isEmpty() || n.name.lowercase().contains(q) || n.server.lowercase().contains(q)
            matchProto && matchQ
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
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
                placeholder = { Text(if (fa) "جستجوی سرور..." else "Search servers...") },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                shape = RoundedCornerShape(12.dp)
            )
            IconButton(onClick = onPingAll, enabled = !busyTesting && nodes.isNotEmpty()) {
                if (busyTesting) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Rounded.NetworkCheck, contentDescription = null)
                }
            }
            IconButton(onClick = { showAddDialog = true }) {
                Icon(Icons.Rounded.Add, contentDescription = null)
            }
        }

        // Protocol filter row
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterChip(
                selected = protoFilter == null,
                onClick = { protoFilter = null },
                label = { Text(if (fa) "همه (${nodes.size})" else "All (${nodes.size})") }
            )
            listOf(
                ProtocolType.VLESS,
                ProtocolType.VMESS,
                ProtocolType.TROJAN,
                ProtocolType.SHADOWSOCKS,
                ProtocolType.HYSTERIA2,
                ProtocolType.TUIC,
                ProtocolType.WIREGUARD
            ).forEach { proto ->
                val count = nodes.count { it.protocol == proto }
                if (count > 0) {
                    FilterChip(
                        selected = protoFilter == proto,
                        onClick = { protoFilter = if (protoFilter == proto) null else proto },
                        label = { Text("${proto.label} ($count)") }
                    )
                }
            }
        }

        Spacer(Modifier.height(6.dp))

        if (filtered.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = if (fa) "سروری ثبت نشده است" else "No servers yet",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(10.dp))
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
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (selected) {
                                MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                            } else {
                                MaterialTheme.colorScheme.surface
                            }
                        ),
                        border = BorderStroke(
                            if (selected) 1.5.dp else 1.dp,
                            if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
                        )
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            if (selected) {
                                Icon(
                                    Icons.Rounded.CheckCircle,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(Modifier.width(10.dp))
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = node.name,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${node.protocol.label} · ${node.server}:${node.port}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            val pColor = pingBadgeColor(node.pingMs)
                            Text(
                                text = node.pingMs?.let { "${it}ms" } ?: "—",
                                color = pColor,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                modifier = Modifier.padding(horizontal = 8.dp)
                            )
                            IconButton(onClick = { onDelete(node.id) }) {
                                Icon(
                                    Icons.Rounded.Delete,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp)
                                )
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
                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(160.dp),
                    placeholder = {
                        Text("vless://  vmess://  trojan://  ss://  hy2://  tuic://  WireGuard INI")
                    }
                )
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
}

@Composable
fun SubscriptionsScreen(
    subscriptions: List<SubscriptionItem>,
    busySubs: Boolean,
    fa: Boolean,
    onAdd: (name: String, url: String) -> Unit,
    onRefresh: (SubscriptionItem) -> Unit,
    onRefreshAll: () -> Unit,
    onDelete: (String) -> Unit
) {
    var showAdd by remember { mutableStateOf(false) }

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
            IconButton(onClick = { showAdd = true }) {
                Icon(Icons.Rounded.Add, contentDescription = null)
            }
        }

        if (subscriptions.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        if (fa) "هنوز اشتراکی اضافه نشده است" else "No subscriptions added",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(10.dp))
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
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(sub.name, fontWeight = FontWeight.Bold)
                                    Text(
                                        text = if (fa) "${sub.nodeCount} سرور" else "${sub.nodeCount} servers",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                IconButton(onClick = { onRefresh(sub) }, enabled = !busySubs) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = null)
                                }
                                IconButton(onClick = { onDelete(sub.id) }) {
                                    Icon(Icons.Rounded.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            if (sub.totalBytes > 0L) {
                                Spacer(Modifier.height(8.dp))
                                LinearProgressIndicator(
                                    progress = { ratio },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(4.dp)),
                                    color = if (ratio > 0.9f) RedErr else TealAccent
                                )
                                Spacer(Modifier.height(4.dp))
                                val exp = if (sub.expireUnixSec > 0L) {
                                    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(sub.expireUnixSec * 1000L))
                                } else "∞"
                                Text(
                                    text = "${formatBytes(usedBytes)} / ${formatBytes(sub.totalBytes)}  ·  Exp: $exp",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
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
}

@Composable
fun SettingsScreen(
    settings: SayebanSettings,
    tunnel: TunnelState,
    installedApps: List<InstalledAppInfo>,
    fa: Boolean,
    onLanguage: (String) -> Unit,
    onDarkTheme: (Boolean) -> Unit,
    onRoutingMode: (RoutingMode) -> Unit,
    onDnsServer: (String) -> Unit,
    onIpv6: (Boolean) -> Unit,
    onAutoBoot: (Boolean) -> Unit,
    onSplitMode: (SplitTunnelMode) -> Unit,
    onToggleSplitApp: (String) -> Unit,
    onLoadApps: () -> Unit,
    onExportJson: () -> String?
) {
    val clipboard = LocalClipboardManager.current
    var showAppPicker by remember { mutableStateOf(false) }
    var showDnsDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Appearance & Language
        SettingsSection(if (fa) "ظاهر و زبان" else "Appearance & Language") {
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
                label = if (fa) "تم تیره (Midnight Teal)" else "Dark Theme (Midnight Teal)",
                checked = settings.darkTheme,
                onCheckedChange = onDarkTheme
            )
        }

        // Routing & DNS
        SettingsSection(if (fa) "مسیریابی و DNS" else "Routing & DNS") {
            listOf(
                RoutingMode.BYPASS_LAN_AND_IR to (if (fa) "عبور مستقیم LAN و دامنه‌های .ir" else "Bypass LAN & .ir domains"),
                RoutingMode.BYPASS_LAN to (if (fa) "فقط عبور مستقیم شبکه محلی" else "Bypass LAN only"),
                RoutingMode.ALL to (if (fa) "عبور همه ترافیک از VPN" else "Route all traffic through VPN")
            ).forEach { (mode, title) ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onRoutingMode(mode) }
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(selected = settings.routingMode == mode, onClick = { onRoutingMode(mode) })
                    Text(title, style = MaterialTheme.typography.bodyMedium)
                }
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.25f))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showDnsDialog = true }
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(if (fa) "سرور DNS رمزنگاری‌شده (DoH)" else "Encrypted DNS (DoH)")
                    Text(
                        settings.dnsServer,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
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

        // Engine & Export
        SettingsSection(if (fa) "هسته و اطلاعات" else "Engine & About") {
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
                    if (json != null) clipboard.setText(AnnotatedString(json))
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
            title = { Text(if (fa) "آدرس DoH DNS" else "DoH DNS URL") },
            text = {
                OutlinedTextField(
                    value = dns,
                    onValueChange = { dns = it },
                    singleLine = true,
                    placeholder = { Text("https://1.1.1.1/dns-query") }
                )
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
                Column(modifier = Modifier.height(360.dp)) {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text(if (fa) "جستجو..." else "Search...") }
                    )
                    Spacer(Modifier.height(8.dp))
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
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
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

fun navIcon(tab: Int) = when (tab) {
    0 -> Icons.Rounded.Home
    1 -> Icons.Rounded.Shield
    2 -> Icons.Rounded.RssFeed
    else -> Icons.Rounded.Settings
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
