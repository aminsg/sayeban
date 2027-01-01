package ir.sayeban.vpn.vpn

import android.app.PendingIntent
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import ir.sayeban.vpn.MainActivity
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.model.TunnelPhase

class SayebanTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        syncTile()
    }

    override fun onClick() {
        super.onClick()
        val phase = SayebanVpnService.state.value.phase
        if (phase == TunnelPhase.CONNECTED || phase == TunnelPhase.CONNECTING) {
            SayebanVpnService.stop(this)
        } else {
            val prepare = VpnService.prepare(this)
            if (prepare != null) {
                openMainActivity()
                return
            }
            val node = (application as SayebanApp).store.selectedNode()
            if (node != null) {
                SayebanVpnService.start(this, node.id)
            } else {
                openMainActivity()
            }
        }
        syncTile()
    }

    private fun openMainActivity() {
        val launch = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pi = PendingIntent.getActivity(
                this,
                0,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            startActivityAndCollapse(pi)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(launch)
        }
    }

    private fun syncTile() {
        val tile = qsTile ?: return
        val st = SayebanVpnService.state.value
        val fa = (application as? SayebanApp)?.store?.settings?.value?.language == "fa"
        tile.state = when (st.phase) {
            TunnelPhase.CONNECTED, TunnelPhase.CONNECTING -> Tile.STATE_ACTIVE
            else -> Tile.STATE_INACTIVE
        }
        tile.label = if (st.activeNodeName.isNotBlank() && st.phase == TunnelPhase.CONNECTED) {
            st.activeNodeName
        } else {
            if (fa) "سایه‌بان" else "Sayeban"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            tile.subtitle = when (st.phase) {
                TunnelPhase.CONNECTED -> st.realDelayMs?.let { "${it}ms" } ?: (if (fa) "متصل" else "Connected")
                TunnelPhase.CONNECTING -> if (fa) "در حال اتصال..." else "Connecting..."
                TunnelPhase.ERROR -> if (fa) "خطا" else "Error"
                TunnelPhase.DISCONNECTED -> if (fa) "قطع" else "Off"
            }
        }
        tile.updateTile()
    }

    companion object {
        fun requestUpdate(context: android.content.Context) {
            runCatching {
                val cn = android.content.ComponentName(context, SayebanTileService::class.java)
                requestListeningState(context, cn)
            }
        }
    }
}
