package ir.sayeban.vpn.vpn

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService
import ir.sayeban.vpn.SayebanApp

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val app = context.applicationContext as? SayebanApp ?: return
        val settings = app.store.settings.value
        if (!settings.autoConnectOnBoot) return
        if (VpnService.prepare(context) != null) return
        val node = app.store.selectedNode() ?: return
        SayebanVpnService.start(context, node.id)
    }
}
