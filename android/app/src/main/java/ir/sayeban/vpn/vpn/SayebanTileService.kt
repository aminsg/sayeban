package ir.sayeban.vpn.vpn

import android.net.VpnService
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import ir.sayeban.vpn.MainActivity
import ir.sayeban.vpn.SayebanApp
import ir.sayeban.vpn.model.TunnelPhase
import android.content.Intent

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
        tile.state = when (st.phase) {
            TunnelPhase.CONNECTED, TunnelPhase.CONNECTING -> Tile.STATE_ACTIVE
            else -> Tile.STATE_INACTIVE
        }
        tile.label = if (st.activeNodeName.isNotBlank() && st.phase == TunnelPhase.CONNECTED) {
            st.activeNodeName
        } else {
            "Sayeban"
        }
        tile.updateTile()
    }
}
