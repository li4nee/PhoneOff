package com.phoneoff.session

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Backup path: fires at every phase boundary and at the end, even if the
 *  process was killed. Does the work itself; the timer service is optional. */
class SessionAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        try {
            val r = SessionEngine.reconcile(context)
            // Session continues (next phase): bring the countdown notification back.
            if (r != null) SessionEngine.ensureService(context)
        } catch (_: Exception) {
        }
    }
}
