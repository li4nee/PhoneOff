package com.phoneoff.session

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.phoneoff.MainApplication
import com.phoneoff.notify.PhoneOffNotifierService

/**
 * Owns the countdown. Runs as a foreground service so the timer survives the app
 * being backgrounded, the screen locking, and (usually) process death. A backup
 * exact alarm guarantees completion is delivered even if the process is killed.
 */
class FocusSessionService : Service() {

    companion object {
        const val ACTION_START = "com.phoneoff.action.START"
        const val ACTION_STOP = "com.phoneoff.action.STOP"
        const val ACTION_COMPLETE = "com.phoneoff.action.COMPLETE"
        const val ACTION_SKIP = "com.phoneoff.action.SKIP"

        const val EVENT_TICK = "PhoneOffTick"
        const val EVENT_PHASE = "PhoneOffPhase"
        const val EVENT_COMPLETE = "PhoneOffComplete"

        fun emit(ctx: Context, event: String, params: Any?) {
            try {
                val app = ctx.applicationContext as? MainApplication ?: return
                val reactContext = app.reactHost.currentReactContext ?: return
                if (!reactContext.hasActiveReactInstance()) return
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    ?.emit(event, params)
            } catch (_: Exception) {
            }
        }

        fun statePayload(state: SessionState) = Arguments.createMap().apply {
            putBoolean("active", true)
            putString("phaseType", state.phaseType)
            putInt("phaseIndex", state.phaseIndex)
            putInt("phaseCount", state.phaseCount)
            putInt("remainingSec", state.remainingSec.toInt())
            putInt("totalSec", state.phaseTotalSec)
            putLong("endsAt", state.endsAt)
            val apps = Arguments.createArray()
            state.blockedApps.forEach { apps.pushString(it) }
            putArray("blockedApps", apps)
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var lastNudgePkg: String? = null
    private var lastNudgeAt = 0L
    private var tickCount = 0

    private val ticker = object : Runnable {
        override fun run() {
            tick()
            handler.postDelayed(this, 1000)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    /** Tell the notification silencer to clear already-posted blocked alerts. */
    private fun sweepNotifications() {
        try {
            sendBroadcast(
                Intent(PhoneOffNotifierService.ACTION_SWEEP).setPackage(packageName),
            )
        } catch (_: Exception) {
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_COMPLETE -> {
                // From the backup alarm: finish without needing the foreground state.
                complete(reason = "alarm")
                return START_NOT_STICKY
            }
            ACTION_STOP -> {
                stopSession()
                return START_NOT_STICKY
            }
            ACTION_SKIP -> {
                if (SessionStore.advance(this)) {
                    val next = SessionStore.load(this)
                    if (next == null) {
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    scheduleBackupAlarm(next.endsAt)
                    refreshOngoing(next)
                    emit(this, EVENT_PHASE, statePayload(next))
                    sweepNotifications()
                } else {
                    complete(reason = "skipped")
                }
                return START_STICKY
            }
            else -> {
                val state = SessionStore.load(this)
                if (state == null) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                Notify.ensureChannels(this)
                try {
                    if (Build.VERSION.SDK_INT >= 29) {
                        startForeground(Notify.ID_ONGOING, Notify.ongoing(this, state),
                            android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
                    } else {
                        startForeground(Notify.ID_ONGOING, Notify.ongoing(this, state))
                    }
                } catch (_: Exception) {
                    // Could not go foreground (e.g. background start after reboot).
                    stopSelf()
                    return START_NOT_STICKY
                }
                scheduleBackupAlarm(state.endsAt)
                handler.removeCallbacks(ticker)
                tickCount = 0
                handler.post(ticker)
                sweepNotifications()
                return START_STICKY
            }
        }
    }

    private fun tick() {
        val state = SessionStore.load(this) ?: run { stopSelf(); return }
        tickCount++
        if (state.remainingSec <= 0) {
            if (SessionStore.advance(this)) {
                val next = SessionStore.load(this) ?: run { stopSelf(); return }
                scheduleBackupAlarm(next.endsAt)
                refreshOngoing(next)
                emit(this, EVENT_PHASE, statePayload(next))
                sweepNotifications()
            } else {
                complete(reason = "finished")
            }
            return
        }
        if (tickCount % 1 == 0) {
            refreshOngoing(state)
            emit(this, EVENT_TICK, statePayload(state))
        }
        if (tickCount % 5 == 0) fallbackNudge(state)
    }

    private fun refreshOngoing(state: SessionState) {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            nm.notify(Notify.ID_ONGOING, Notify.ongoing(this, state))
        } catch (_: Exception) {
        }
    }

    /**
     * Honest fallback: when the accessibility blocker is off but usage access is
     * granted, still notice blocked apps and post a quiet nudge. Never pretends
     * to enforce what it cannot.
     */
    private fun fallbackNudge(state: SessionState) {
        try {
            if (state.phaseType != "focus" || state.blockedApps.isEmpty()) return
            if (com.phoneoff.blocker.PhoneOffBlockerService.isEnabled(this)) return
            val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return
            val now = System.currentTimeMillis()
            val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 10_000, now)
                ?: return
            val foreground = stats.maxByOrNull { it.lastTimeUsed }?.packageName ?: return
            if (!state.blockedApps.contains(foreground)) {
                lastNudgePkg = null
                return
            }
            if (foreground == lastNudgePkg && now - lastNudgeAt < 60_000) return
            lastNudgePkg = foreground
            lastNudgeAt = now
            val label = try {
                packageManager.getApplicationLabel(packageManager.getApplicationInfo(foreground, 0)).toString()
            } catch (_: Exception) { foreground }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            nm.notify(Notify.ID_NUDGE, Notify.nudge(this, label, Notify.formatDuration(state.remainingSec)))
        } catch (_: SecurityException) {
            // Usage access revoked — stay quiet and keep the timer running.
        } catch (_: Exception) {
        }
    }

    private fun scheduleBackupAlarm(endsAt: Long) {
        try {
            val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(this, SessionAlarmReceiver::class.java).apply { action = ACTION_COMPLETE }
            val pi = PendingIntent.getBroadcast(this, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            if (Build.VERSION.SDK_INT >= 31 && am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt + 1_500, pi)
            } else {
                try {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt + 1_500, pi)
                } catch (_: SecurityException) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt + 1_500, pi)
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun cancelBackupAlarm() {
        try {
            val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(this, SessionAlarmReceiver::class.java).apply { action = ACTION_COMPLETE }
            val pi = PendingIntent.getBroadcast(this, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            am.cancel(pi)
        } catch (_: Exception) {
        }
    }

    private fun sessionSummary(): String {
        val phases = SessionStore.phases(this)
        val focusTotal = phases.filter { it.type == "focus" }.sumOf { it.seconds }
        if (focusTotal <= 0) return "Your phone is yours again."
        val h = focusTotal / 3600
        val m = (focusTotal % 3600) / 60
        val dur = if (h > 0 && m > 0) "${h}h ${m}m" else if (h > 0) "${h}h" else "${m} min"
        return "$dur complete. Your phone is yours again."
    }

    private fun complete(reason: String) {
        val summary = sessionSummary()
        val state = SessionStore.load(this)
        val sound = state?.sound ?: true
        val vibration = state?.vibration ?: true
        SessionStore.clear(this)
        SessionStore.saveLastResult(this, summary)
        cancelBackupAlarm()
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            nm.cancel(Notify.ID_ONGOING)
            nm.cancel(Notify.ID_NUDGE)
            nm.notify(Notify.ID_DONE, Notify.done(this, sound, vibration, summary))
        } catch (_: Exception) {
        }
        emit(this, EVENT_COMPLETE, Arguments.createMap().apply {
            putString("reason", reason)
            putString("summary", summary)
        })
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
        stopSelf()
    }

    private fun stopSession() {
        SessionStore.clear(this)
        cancelBackupAlarm()
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            nm.cancel(Notify.ID_ONGOING)
            nm.cancel(Notify.ID_NUDGE)
        } catch (_: Exception) {
        }
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
        stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }
}
