package com.phoneoff.session

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class Phase(val type: String, val seconds: Int, val apps: List<String>)

data class SessionState(
    val active: Boolean,
    val phaseIndex: Int,
    val phaseCount: Int,
    val phaseType: String,
    val phaseTotalSec: Int,
    val endsAt: Long,
    val remainingSec: Long,
    val blockedApps: List<String>,
    val sound: Boolean,
    val vibration: Boolean,
)

/**
 * Single source of truth for the active session. Backed by SharedPreferences so
 * the session survives process death and reboot. The blocker service, the timer
 * service and the JS bridge all read from here.
 */
object SessionStore {
    private const val PREFS = "phoneoff_session"
    private const val K_ACTIVE = "active"
    private const val K_PLAN = "plan"
    private const val K_INDEX = "index"
    private const val K_ENDS_AT = "ends_at"
    private const val K_PHASE_TOTAL = "phase_total_sec"
    private const val K_SOUND = "sound"
    private const val K_VIBRATION = "vibration"
    private const val K_DONE_SUMMARY = "done_summary"
    private const val K_DONE_AT = "done_at"

    private fun prefs(ctx: Context) =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun save(
        ctx: Context,
        planJson: String,
        index: Int,
        endsAt: Long,
        phaseTotalSec: Int,
        sound: Boolean,
        vibration: Boolean,
    ) {
        prefs(ctx.applicationContext).edit()
            .putBoolean(K_ACTIVE, true)
            .putString(K_PLAN, planJson)
            .putInt(K_INDEX, index)
            .putLong(K_ENDS_AT, endsAt)
            .putInt(K_PHASE_TOTAL, phaseTotalSec)
            .putBoolean(K_SOUND, sound)
            .putBoolean(K_VIBRATION, vibration)
            .apply()
    }

    fun clear(ctx: Context) {
        prefs(ctx.applicationContext).edit().putBoolean(K_ACTIVE, false).apply()
    }

    fun isActive(ctx: Context): Boolean =
        prefs(ctx.applicationContext).getBoolean(K_ACTIVE, false)

    fun phases(ctx: Context): List<Phase> {
        val raw = prefs(ctx.applicationContext).getString(K_PLAN, null) ?: return emptyList()
        return try {
            val phases = JSONObject(raw).getJSONArray("phases")
            List(phases.length()) { i ->
                val o = phases.getJSONObject(i)
                val apps = o.optJSONArray("apps") ?: JSONArray()
                Phase(
                    type = o.optString("type", "focus"),
                    seconds = o.optInt("seconds", 0),
                    apps = List(apps.length()) { j -> apps.optString(j) },
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    /**
     * The session as it is *right now*, computed from the clock rather than from
     * whatever a service last wrote. Phases whose end time has passed are
     * skipped (chained end to end, so no drift), which means blocking and the
     * UI stay correct even if the timer service was killed. Returns null when
     * idle or when every phase has already run out (see [isExpired]).
     */
    fun load(ctx: Context): SessionState? {
        val p = prefs(ctx.applicationContext)
        if (!p.getBoolean(K_ACTIVE, false)) return null
        val list = phases(ctx)
        if (list.isEmpty()) return null
        val now = System.currentTimeMillis()
        var index = p.getInt(K_INDEX, 0).coerceIn(0, list.size - 1)
        var endsAt = p.getLong(K_ENDS_AT, 0L)
        var total = p.getInt(K_PHASE_TOTAL, list[index].seconds)
        while (now >= endsAt) {
            if (index + 1 >= list.size) return null
            index++
            total = list[index].seconds
            endsAt += total * 1000L
        }
        val phase = list[index]
        val remaining = ((endsAt - now) / 1000L).coerceAtLeast(0L)
        return SessionState(
            active = true,
            phaseIndex = index,
            phaseCount = list.size,
            phaseType = phase.type,
            phaseTotalSec = total,
            endsAt = endsAt,
            remainingSec = remaining,
            blockedApps = if (phase.type == "focus") phase.apps else emptyList(),
            sound = p.getBoolean(K_SOUND, true),
            vibration = p.getBoolean(K_VIBRATION, true),
        )
    }

    /** A session was started and its last phase has run out, but nobody has closed it out yet. */
    fun isExpired(ctx: Context): Boolean =
        isActive(ctx) && phases(ctx).isNotEmpty() && load(ctx) == null

    fun storedIndex(ctx: Context): Int =
        prefs(ctx.applicationContext).getInt(K_INDEX, 0)

    fun soundOn(ctx: Context): Boolean =
        prefs(ctx.applicationContext).getBoolean(K_SOUND, true)

    fun vibrationOn(ctx: Context): Boolean =
        prefs(ctx.applicationContext).getBoolean(K_VIBRATION, true)

    /** Write the clock-derived phase back to storage. True when the phase moved on. */
    fun normalize(ctx: Context): Boolean {
        val state = load(ctx) ?: return false
        val p = prefs(ctx.applicationContext)
        if (p.getInt(K_INDEX, 0) == state.phaseIndex) return false
        p.edit()
            .putInt(K_INDEX, state.phaseIndex)
            .putLong(K_ENDS_AT, state.endsAt)
            .putInt(K_PHASE_TOTAL, state.phaseTotalSec)
            .apply()
        return true
    }

    /** Move to the next phase. Returns false when there are no more phases. */
    fun advance(ctx: Context): Boolean {
        val p = prefs(ctx.applicationContext)
        val list = phases(ctx)
        val next = p.getInt(K_INDEX, 0) + 1
        if (next >= list.size) return false
        val phase = list[next]
        val endsAt = System.currentTimeMillis() + phase.seconds * 1000L
        p.edit()
            .putInt(K_INDEX, next)
            .putLong(K_ENDS_AT, endsAt)
            .putInt(K_PHASE_TOTAL, phase.seconds)
            .apply()
        return true
    }

    /** Packages currently off-limits. Empty when idle or on a break. */
    fun currentlyBlocked(ctx: Context): Set<String> {
        val state = load(ctx) ?: return emptySet()
        if (state.phaseType != "focus") return emptySet()
        return state.blockedApps.toSet()
    }

    /** Completion handoff for the JS UI (shown when the app reopens). */
    fun saveLastResult(ctx: Context, summary: String) {
        prefs(ctx.applicationContext).edit()
            .putString(K_DONE_SUMMARY, summary)
            .putLong(K_DONE_AT, System.currentTimeMillis())
            .apply()
    }

    fun readLastResult(ctx: Context): Pair<String, Long>? {
        val p = prefs(ctx.applicationContext)
        val summary = p.getString(K_DONE_SUMMARY, null) ?: return null
        return summary to p.getLong(K_DONE_AT, 0L)
    }

    fun clearLastResult(ctx: Context) {
        prefs(ctx.applicationContext).edit()
            .remove(K_DONE_SUMMARY)
            .remove(K_DONE_AT)
            .apply()
    }
}
