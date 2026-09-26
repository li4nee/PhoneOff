package com.phoneoff.notify

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.provider.Settings
import android.util.Log
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.text.TextUtils
import androidx.core.content.ContextCompat
import com.phoneoff.session.SessionStore

/**
 * Hides blocked apps' notifications while a focus phase runs. Uses the same
 * [SessionStore.currentlyBlocked] gate as the app blocker, so silencing is
 * only ever active mid-focus and lifts itself the moment the session ends.
 *
 * Cancelled alerts are gone for good — they do not reappear after focus.
 * Our own timer notifications are never touched.
 */
class PhoneOffNotifierService : NotificationListenerService() {

    companion object {
        private const val TAG = "PhoneOffNotifier"
        const val ACTION_SWEEP = "com.phoneoff.action.SWEEP_NOTIFICATIONS"

        @Volatile
        var connected = false

        /**
         * Android does not always re-bind a notification listener after an app
         * update, a reboot or an OEM cleanup. If access is granted but we are not
         * connected, ask the system to bind us again. Safe to call any time.
         */
        fun rebindIfNeeded(ctx: Context) {
            try {
                if (connected || !isEnabled(ctx)) return
                if (android.os.Build.VERSION.SDK_INT >= 24) {
                    requestRebind(ComponentName(ctx, PhoneOffNotifierService::class.java))
                }
            } catch (_: Exception) {
            }
        }

        fun isEnabled(ctx: Context): Boolean {
            return try {
                val expected = ComponentName(ctx, PhoneOffNotifierService::class.java)
                val enabled = Settings.Secure.getString(
                    ctx.contentResolver,
                    "enabled_notification_listeners",
                ) ?: return false
                val colonSplitter = TextUtils.SimpleStringSplitter(':')
                colonSplitter.setString(enabled)
                while (colonSplitter.hasNext()) {
                    if (ComponentName.unflattenFromString(colonSplitter.next()) == expected) return true
                }
                false
            } catch (_: Exception) {
                false
            }
        }
    }

    private val sweepReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent?.action == ACTION_SWEEP) sweep()
        }
    }
    private var receiverRegistered = false

    override fun onListenerConnected() {
        connected = true
        if (!receiverRegistered) {
            try {
                ContextCompat.registerReceiver(
                    this,
                    sweepReceiver,
                    IntentFilter(ACTION_SWEEP),
                    ContextCompat.RECEIVER_NOT_EXPORTED,
                )
                receiverRegistered = true
            } catch (_: Exception) {
            }
        }
        sweep()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        if (pkg == packageName) return
        Log.d(TAG, "posted $pkg id=${sbn.id}")
        val blocked = try {
            SessionStore.currentlyBlocked(this)
        } catch (_: Exception) {
            return
        }
        if (!blocked.contains(pkg)) return
        dismiss(sbn)
        // Chat apps post per-chat children under a summary; clear siblings too
        // so the summary cannot resurface as a banner.
        sweep()
    }

    private fun dismiss(sbn: StatusBarNotification) {
        try {
            if (sbn.isClearable) {
                cancelNotification(sbn.key)
                Log.d(TAG, "cancelled ${sbn.packageName} id=${sbn.id}")
            } else {
                // Ongoing alerts cannot be cancelled; hide them until focus ends.
                val end = SessionStore.load(this)?.endsAt ?: return
                val ms = (end - System.currentTimeMillis()).coerceAtLeast(1_000L)
                snoozeNotification(sbn.key, ms)
                Log.d(TAG, "snoozed ${sbn.packageName} id=${sbn.id}")
            }
        } catch (e: Exception) {
            Log.w(TAG, "could not hide ${sbn.packageName}", e)
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {}

    /** Android sometimes drops the binding (OEM cleaners, updates). Ask for it back. */
    override fun onListenerDisconnected() {
        connected = false
        try {
            if (android.os.Build.VERSION.SDK_INT >= 24) {
                requestRebind(ComponentName(this, PhoneOffNotifierService::class.java))
            }
        } catch (_: Exception) {
        }
    }

    override fun onDestroy() {
        connected = false
        if (receiverRegistered) {
            try {
                unregisterReceiver(sweepReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
        super.onDestroy()
    }

    /** Clear already-posted alerts from blocked apps (e.g. present at session start). */
    private fun sweep() {
        val blocked = try {
            SessionStore.currentlyBlocked(this)
        } catch (_: Exception) {
            return
        }
        if (blocked.isEmpty()) return
        val actives = try {
            activeNotifications
        } catch (_: Exception) {
            return
        } ?: return
        for (sbn in actives) {
            val pkg = sbn.packageName ?: continue
            if (pkg == packageName) continue
            if (!blocked.contains(pkg)) continue
            dismiss(sbn)
        }
    }
}
