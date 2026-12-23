package ir.sayeban.vpn

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import ir.sayeban.vpn.data.SayebanStore

class SayebanApp : Application() {

    lateinit var store: SayebanStore
        private set

    override fun onCreate() {
        super.onCreate()
        store = SayebanStore(this)
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            val vpnChannel = NotificationChannel(
                CHANNEL_VPN,
                getString(R.string.notif_channel_vpn),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                setShowBadge(false)
                description = getString(R.string.notif_channel_vpn_desc)
            }
            nm.createNotificationChannel(vpnChannel)
        }
    }

    companion object {
        const val CHANNEL_VPN = "sayeban_vpn_status"
    }
}
