package com.phoneoff.session

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/** After a reboot: resume the timer if time remains, otherwise close the
 *  session out honestly with a completion notice. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_BOOT_COMPLETED &&
            intent?.action != "android.intent.action.QUICKBOOT_POWERON"
        ) return
        val state = SessionStore.load(context) ?: return
        Notify.ensureChannels(context)
        if (state.remainingSec <= 0) {
            SessionStore.clear(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            try {
                nm.notify(Notify.ID_DONE, Notify.done(context, true, true, "Your session ended while the phone was off."))
            } catch (_: Exception) {
            }
            return
        }
        try {
            val svc = Intent(context, FocusSessionService::class.java).apply {
                action = FocusSessionService.ACTION_START
            }
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(svc)
            else context.startService(svc)
        } catch (_: Exception) {
            // System refused a background start — end the session rather than
            // pretending it is still enforced.
            SessionStore.clear(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            try {
                nm.notify(Notify.ID_DONE, Notify.done(context, true, true, "Your session was interrupted by the restart."))
            } catch (_: Exception) {
            }
        }
    }
}
