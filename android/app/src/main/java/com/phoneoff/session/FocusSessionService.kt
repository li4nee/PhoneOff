package com.phoneoff.session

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
            try {
                tick()
            } catch (_: Exception) {
            }
            handler.postDelayed(this, 1000)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    /**
     * Must run first whenever we were started with startForegroundService, even
     * if the session turns out to be over, or Android kills the app for it.
     */
    private fun enterForeground(): Boolean {
        return try {
            Notify.ensureChannels(this)
            val state = SessionStore.load(this)
            val notification = if (state != null) Notify.ongoing(this, state) else Notify.placeholder(this)
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(Notify.ID_ONGOING, notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            } else {
                startForeground(Notify.ID_ONGOING, notification)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                SessionEngine.stop(this)
                try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_SKIP -> {
                enterForeground()
                if (SessionStore.advance(this)) {
                    val next = SessionStore.load(this)
                    if (next != null) {
                        SessionEngine.scheduleAlarm(this, next.endsAt)
                        refreshOngoing(next)
                        emit(this, EVENT_PHASE, statePayload(next))
                        SessionEngine.sweepNotifications(this)
                        startTicker()
                        return START_STICKY
                    }
                }
                SessionEngine.complete(this, "skipped")
                try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                // START, or the alarm (ACTION_COMPLETE): both mean "check the clock".
                val foreground = enterForeground()
                val r = SessionEngine.reconcile(this)
                if (r == null) {
                    try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
                    stopSelf()
                    return START_NOT_STICKY
                }
                if (!foreground) {
                    // Could not go foreground. The session is clock-driven, so it
                    // still stands; this service just cannot show the countdown.
                    stopSelf()
                    return START_NOT_STICKY
                }
                SessionEngine.sweepNotifications(this)
                startTicker()
                return START_STICKY
            }
        }
    }

    private fun startTicker() {
        handler.removeCallbacks(ticker)
        tickCount = 0
        handler.post(ticker)
    }

    private fun tick() {
        val r = SessionEngine.reconcile(this, reschedule = false)
        if (r == null) {
            try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) { }
            stopSelf()
            return
        }
        tickCount++
        emit(this, EVENT_TICK, statePayload(r.state))
        if (tickCount % 5 == 0) fallbackNudge(r.state)
        if (tickCount % 15 == 0 && r.state.blockedApps.isNotEmpty()) {
            com.phoneoff.notify.PhoneOffNotifierService.rebindIfNeeded(this)
        }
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

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }
}
