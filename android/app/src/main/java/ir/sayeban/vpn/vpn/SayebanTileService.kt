package ir.sayeban.vpn.vpn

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
                val launch = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivityAndCollapse(launch)
                return
            }
            val node = (application as SayebanApp).store.selectedNode()
            if (node != null) {
                SayebanVpnService.start(this, node.id)
            } else {
                val launch = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivityAndCollapse(launch)
            }
        }
        syncTile()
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
}
