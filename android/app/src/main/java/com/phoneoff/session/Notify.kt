package com.phoneoff.session

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import com.phoneoff.MainActivity
import com.phoneoff.R

object Notify {
    const val CH_ONGOING = "phoneoff_session"
    const val CH_DONE_SOUND = "phoneoff_done_sound"
    const val CH_DONE_QUIET = "phoneoff_done_quiet"
    const val CH_NUDGE = "phoneoff_nudge"

    const val ID_ONGOING = 101
    const val ID_DONE = 102
    const val ID_NUDGE = 103

    fun ensureChannels(ctx: Context) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ongoing = NotificationChannel(CH_ONGOING, "Focus session", NotificationManager.IMPORTANCE_LOW).apply {
            description = "Shows the remaining time while a session is active."
            setShowBadge(false)
        }
        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val doneSound = NotificationChannel(CH_DONE_SOUND, "Session complete", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Played when a focus session finishes."
            setSound(soundUri, AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build())
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 400, 200, 400, 200, 800)
        }
        val doneQuiet = NotificationChannel(CH_DONE_QUIET, "Session complete (silent)", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Session completion without sound."
            setSound(null, null)
            enableVibration(false)
        }
        val nudge = NotificationChannel(CH_NUDGE, "Gentle reminders", NotificationManager.IMPORTANCE_DEFAULT).apply {
            description = "Quiet reminders when a blocked app is opened."
            setSound(null, null)
        }
        nm.createNotificationChannels(listOf(ongoing, doneSound, doneQuiet, nudge))
    }

    private fun openAppIntent(ctx: Context): PendingIntent {
        val intent = Intent(ctx, MainActivity::class.java).apply {
            action = Intent.ACTION_MAIN
            addCategory(Intent.CATEGORY_LAUNCHER)
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(ctx, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun formatDuration(totalSec: Long): String {
        val h = totalSec / 3600
        val m = (totalSec % 3600) / 60
        val s = totalSec % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
    }

    /** The countdown is drawn by the system (chronometer), so it keeps running
     *  even if the timer service is frozen or killed. */
    fun ongoing(ctx: Context, state: SessionState): Notification {
        val focus = state.phaseType == "focus"
        val n = state.blockedApps.size
        val text = when {
            !focus -> "Break. Everything is available."
            n == 0 -> "Timer only"
            n == 1 -> "1 app off"
            else -> "$n apps off"
        }
        return NotificationCompat.Builder(ctx, CH_ONGOING)
            .setContentTitle(if (focus) "Phone Off · Focus" else "Phone Off · Break")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_stat_phoneoff)
            .setContentIntent(openAppIntent(ctx))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setWhen(state.endsAt)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()
    }

    /** Shown for the instant between starting the service and reading the session. */
    fun placeholder(ctx: Context): Notification {
        return NotificationCompat.Builder(ctx, CH_ONGOING)
            .setContentTitle("Phone Off")
            .setContentText("Checking your session…")
            .setSmallIcon(R.drawable.ic_stat_phoneoff)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
    }

    fun done(ctx: Context, sound: Boolean, vibration: Boolean, summary: String): Notification {
        val channel = if (sound) CH_DONE_SOUND else CH_DONE_QUIET
        val builder = NotificationCompat.Builder(ctx, channel)
            .setContentTitle("Session complete")
            .setContentText(summary.ifBlank { "Your phone is yours again." })
            .setSmallIcon(R.drawable.ic_stat_phoneoff)
            .setContentIntent(openAppIntent(ctx))
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        if (!sound && vibration) builder.setVibrate(longArrayOf(0, 400, 200, 400))
        if (!vibration) builder.setVibrate(longArrayOf(0))
        return builder.build()
    }

    fun nudge(ctx: Context, appLabel: String, left: String): Notification {
        return NotificationCompat.Builder(ctx, CH_NUDGE)
            .setContentTitle("$appLabel stays off")
            .setContentText("Back in $left. Your phone can wait.")
            .setSmallIcon(R.drawable.ic_stat_phoneoff)
            .setContentIntent(openAppIntent(ctx))
            .setAutoCancel(true)
            .setTimeoutAfter(15_000)
            .build()
    }
}
