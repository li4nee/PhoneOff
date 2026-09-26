package com.phoneoff.session

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/** Backup path: fires when the exact alarm goes off, completing the session
 *  even if the process was killed. */
class SessionAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val state = SessionStore.load(context) ?: return
        if (state.remainingSec > 5) {
            // Alarm fired early (inexact fallback) — make sure the service is alive.
            try {
                val svc = Intent(context, FocusSessionService::class.java).apply {
                    action = FocusSessionService.ACTION_START
                }
                if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(svc)
                else context.startService(svc)
            } catch (_: Exception) {
            }
            return
        }
        try {
            val svc = Intent(context, FocusSessionService::class.java).apply {
                action = FocusSessionService.ACTION_COMPLETE
            }
            context.startService(svc)
        } catch (_: Exception) {
            // Last resort: complete inline so the user is still notified.
            SessionStore.clear(context)
            Notify.ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            try {
                nm.notify(Notify.ID_DONE, Notify.done(context, true, true, "Your phone is yours again."))
            } catch (_: Exception) {
            }
        }
    }
}
