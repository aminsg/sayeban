package ir.sayeban.vpn.vpn

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.widget.RemoteViews
import ir.sayeban.vpn.MainActivity
import ir.sayeban.vpn.R
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.model.TunnelPhase

class SayebanWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            appWidgetManager.updateAppWidget(id, buildViews(context))
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_TOGGLE) {
            val phase = SayebanVpnService.state.value.phase
            if (phase == TunnelPhase.CONNECTED || phase == TunnelPhase.CONNECTING) {
                SayebanVpnService.stop(context)
            } else {
                val prep = VpnService.prepare(context)
                if (prep != null) {
                    val launch = Intent(context, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launch)
                } else {
                    val node = (context.applicationContext as? SayebanApp)?.store?.selectedNode()
                    if (node != null) {
                        SayebanVpnService.start(context, node.id)
                    } else {
                        val launch = Intent(context, MainActivity::class.java)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(launch)
                    }
                }
            }
            updateAll(context)
        }
    }

    companion object {
        const val ACTION_TOGGLE = "ir.sayeban.vpn.WIDGET_TOGGLE"

        fun updateAll(context: Context) {
            runCatching {
                val mgr = AppWidgetManager.getInstance(context)
                val cn = ComponentName(context, SayebanWidgetProvider::class.java)
                val ids = mgr.getAppWidgetIds(cn)
                if (ids.isNotEmpty()) {
                    val views = buildViews(context)
                    for (id in ids) {
                        mgr.updateAppWidget(id, views)
                    }
                }
            }
        }

        private fun buildViews(context: Context): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_sayeban)
            val st = SayebanVpnService.state.value
            val selected = (context.applicationContext as? SayebanApp)?.store?.selectedNode()
            val fa = ((context.applicationContext as? SayebanApp)?.store?.settings?.value?.language ?: "fa") == "fa"

            val statusText = when (st.phase) {
                TunnelPhase.CONNECTED -> {
                    val ping = st.realDelayMs?.let { " · ${it}ms" } ?: ""
                    "· " + (if (fa) "متصل" else "Connected") + ping
                }
                TunnelPhase.CONNECTING -> "· " + (if (fa) "در حال اتصال..." else "Connecting...")
                TunnelPhase.ERROR -> "· " + (if (fa) "خطای اتصال" else "Error")
                TunnelPhase.DISCONNECTED -> "· " + (if (fa) "قطع" else "Disconnected")
            }

            val metaText = when {
                st.phase == TunnelPhase.CONNECTED && st.activeNodeName.isNotBlank() -> st.activeNodeName
                selected != null -> {
                    val p = selected.pingMs?.takeIf { it > 0 }?.let { " · ${it}ms" } ?: ""
                    selected.name + p
                }
                else -> if (fa) "سرور انتخاب نشده" else "No server selected"
            }

            val speedText = if (st.phase == TunnelPhase.CONNECTED) {
                "↓ ${formatRate(st.rxSpeedBps)}  ↑ ${formatRate(st.txSpeedBps)}"
            } else {
                if (fa) "برای اتصال روی دکمه بزنید" else "Tap button to connect"
            }

            val btnLabel = when (st.phase) {
                TunnelPhase.CONNECTED, TunnelPhase.CONNECTING -> if (fa) "قطع" else "Stop"
                else -> if (fa) "اتصال" else "Connect"
            }

            val statusColor = when (st.phase) {
                TunnelPhase.CONNECTED -> 0xFF2CC990.toInt()
                TunnelPhase.CONNECTING -> 0xFFF7A11A.toInt()
                TunnelPhase.ERROR -> 0xFFEF4444.toInt()
                TunnelPhase.DISCONNECTED -> 0xFF94A3B8.toInt()
            }

            views.setTextViewText(R.id.widget_title, if (fa) "سایه‌بان" else "Sayeban")
            views.setTextViewText(R.id.widget_status, statusText)
            views.setTextColor(R.id.widget_status, statusColor)
            views.setTextViewText(R.id.widget_meta, metaText)
            views.setTextViewText(R.id.widget_speed, speedText)
            views.setTextColor(
                R.id.widget_speed,
                if (st.phase == TunnelPhase.CONNECTED) 0xFF22D3EE.toInt() else 0xFF64748B.toInt()
            )
            views.setTextViewText(R.id.widget_toggle_btn, btnLabel)

            val openIntent = PendingIntent.getActivity(
                context,
                10,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openIntent)

            val toggleIntent = PendingIntent.getBroadcast(
                context,
                11,
                Intent(context, SayebanWidgetProvider::class.java).apply { action = ACTION_TOGGLE },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_toggle_btn, toggleIntent)
            return views
        }

        private fun formatRate(bps: Long): String = when {
            bps >= 1_048_576L -> String.format(java.util.Locale.US, "%.1f MB/s", bps / 1_048_576.0)
            bps >= 1_024L -> String.format(java.util.Locale.US, "%.0f KB/s", bps / 1_024.0)
            else -> "${bps.coerceAtLeast(0L)} B/s"
        }
    }
}
