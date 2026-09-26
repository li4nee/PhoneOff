package com.phoneoff.session

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Picks a session back up whenever Android may have dropped it: after a reboot,
 * after Phone Off is updated or reinstalled, and when the clock is changed.
 * Time that passed meanwhile is honoured, phase by phase.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        when (intent?.action) {
            Intent.ACTION_BOOT_COMPLETED,
            "android.intent.action.QUICKBOOT_POWERON",
            "com.htc.intent.action.QUICKBOOT_POWERON",
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED -> Unit
            else -> return
        }
        // Even with no session running: an update or reboot may have dropped the binding.
        com.phoneoff.notify.PhoneOffNotifierService.rebindIfNeeded(context)
        try {
            if (!SessionStore.isActive(context)) return
            val r = SessionEngine.reconcile(context)
            if (r != null) SessionEngine.ensureService(context)
        } catch (_: Exception) {
        }
    }
}
