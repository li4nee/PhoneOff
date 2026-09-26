package com.phoneoff.session

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import com.facebook.react.bridge.Arguments
import com.phoneoff.notify.PhoneOffNotifierService

/**
 * Everything that must happen on a phase boundary or at the end of a session,
 * callable from anywhere (timer service, alarm, boot, app open) and safe to
 * call twice. No caller depends on the timer service being alive.
 */
object SessionEngine {

    data class Reconciled(val state: SessionState, val phaseChanged: Boolean)

    /**
     * Bring stored state in line with the clock. Finishes the session if time
     * is up (returns null), otherwise returns the live state. [reschedule]
     * re-arms the backup alarm; pass false from the per-second tick.
     */
    fun reconcile(ctx: Context, reschedule: Boolean = true): Reconciled? {
        val app = ctx.applicationContext
        if (!SessionStore.isActive(app)) return null
        val state = SessionStore.load(app)
        if (state == null) {
            complete(app, "finished")
            return null
        }
        val changed = SessionStore.normalize(app)
        if (changed || reschedule) scheduleAlarm(app, state.endsAt)
        if (changed) {
            refreshOngoing(app, state)
            FocusSessionService.emit(app, FocusSessionService.EVENT_PHASE, FocusSessionService.statePayload(state))
            sweepNotifications(app)
        }
        return Reconciled(state, changed)
    }

    /** Best effort: keep the countdown notification service running. */
    fun ensureService(ctx: Context): Boolean {
        PhoneOffNotifierService.rebindIfNeeded(ctx)
        return try {
            val svc = Intent(ctx, FocusSessionService::class.java).apply {
                action = FocusSessionService.ACTION_START
            }
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(svc) else ctx.startService(svc)
            true
        } catch (_: Exception) {
            // The system refused a background start. Blocking and the end alarm
            // are clock-driven and do not need the service, so the session stands.
            false
        }
    }

    fun complete(ctx: Context, reason: String) {
        val app = ctx.applicationContext
        if (!SessionStore.isActive(app)) return
        val summary = summary(app)
        val sound = SessionStore.soundOn(app)
        val vibration = SessionStore.vibrationOn(app)
        SessionStore.clear(app)
        SessionStore.saveLastResult(app, summary)
        cancelAlarm(app)
        var shown = false
        try {
            Notify.ensureChannels(app)
            val nm = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(Notify.ID_ONGOING)
            nm.cancel(Notify.ID_NUDGE)
            val channelId = if (sound) Notify.CH_DONE_SOUND else Notify.CH_DONE_QUIET
            val channelOff = Build.VERSION.SDK_INT >= 26 &&
                nm.getNotificationChannel(channelId)?.importance == NotificationManager.IMPORTANCE_NONE
            if (nm.areNotificationsEnabled() && !channelOff) {
                nm.notify(Notify.ID_DONE, Notify.done(app, sound, vibration, summary))
                shown = true
            }
        } catch (_: Exception) {
        }
        // Notifications are off: still tell the person their time is up.
        if (!shown) alertDirectly(app, sound, vibration)
        FocusSessionService.emit(app, FocusSessionService.EVENT_COMPLETE, Arguments.createMap().apply {
            putString("reason", reason)
            putString("summary", summary)
        })
        try {
            app.stopService(Intent(app, FocusSessionService::class.java))
        } catch (_: Exception) {
        }
    }

    /** User ended the session: nothing to announce, just tidy everything. */
    fun stop(ctx: Context) {
        val app = ctx.applicationContext
        SessionStore.clear(app)
        cancelAlarm(app)
        try {
            val nm = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(Notify.ID_ONGOING)
            nm.cancel(Notify.ID_NUDGE)
        } catch (_: Exception) {
        }
        try {
            app.stopService(Intent(app, FocusSessionService::class.java))
        } catch (_: Exception) {
        }
    }

    fun summary(ctx: Context): String {
        val phases = SessionStore.phases(ctx)
        val focusTotal = phases.filter { it.type == "focus" }.sumOf { it.seconds }
        if (focusTotal <= 0) return "Your phone is yours again."
        val h = focusTotal / 3600
        val m = (focusTotal % 3600) / 60
        val dur = if (h > 0 && m > 0) "${h}h ${m}m" else if (h > 0) "${h}h" else "$m min"
        return "$dur complete. Your phone is yours again."
    }

    // ---------- alarm ----------

    private fun alarmIntent(ctx: Context): PendingIntent {
        val intent = Intent(ctx, SessionAlarmReceiver::class.java).apply {
            action = FocusSessionService.ACTION_COMPLETE
        }
        return PendingIntent.getBroadcast(
            ctx, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /** Wake the phone at the next phase boundary, whatever it takes. */
    fun scheduleAlarm(ctx: Context, endsAt: Long) {
        val app = ctx.applicationContext
        val at = endsAt + 300
        try {
            val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = alarmIntent(app)
            val exactOk = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
            if (exactOk) {
                try {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                    return
                } catch (_: SecurityException) {
                    // fall through to the permission-free path
                }
            }
            // Exempt from exact-alarm permission and from Doze/OEM throttling.
            val show = PendingIntent.getActivity(
                app, 1,
                Intent(app, com.phoneoff.MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), pi)
        } catch (_: Exception) {
        }
    }

    fun cancelAlarm(ctx: Context) {
        try {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            am.cancel(alarmIntent(ctx))
        } catch (_: Exception) {
        }
    }

    // ---------- helpers ----------

    private fun refreshOngoing(ctx: Context, state: SessionState) {
        try {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            Notify.ensureChannels(ctx)
            nm.notify(Notify.ID_ONGOING, Notify.ongoing(ctx, state))
        } catch (_: Exception) {
        }
    }

    fun sweepNotifications(ctx: Context) {
        try {
            ctx.sendBroadcast(
                Intent(PhoneOffNotifierService.ACTION_SWEEP).setPackage(ctx.packageName),
            )
        } catch (_: Exception) {
        }
    }

    /** Sound and vibration without a notification, for people who turned notifications off. */
    private fun alertDirectly(ctx: Context, sound: Boolean, vibration: Boolean) {
        if (vibration) {
            try {
                @Suppress("DEPRECATION")
                val v = ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                val pattern = longArrayOf(0, 400, 200, 400, 200, 800)
                if (Build.VERSION.SDK_INT >= 26) {
                    v?.vibrate(VibrationEffect.createWaveform(pattern, -1))
                } else {
                    @Suppress("DEPRECATION")
                    v?.vibrate(pattern, -1)
                }
            } catch (_: Exception) {
            }
        }
        if (sound) {
            try {
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                val tone = RingtoneManager.getRingtone(ctx, uri) ?: return
                if (Build.VERSION.SDK_INT >= 28) {
                    tone.audioAttributes = AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                }
                tone.play()
                Handler(Looper.getMainLooper()).postDelayed({
                    try { tone.stop() } catch (_: Exception) { }
                }, 4000)
            } catch (_: Exception) {
            }
        }
    }
}
