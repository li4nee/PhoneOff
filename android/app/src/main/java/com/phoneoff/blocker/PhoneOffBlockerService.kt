package com.phoneoff.blocker

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.phoneoff.MainActivity
import com.phoneoff.session.Notify
import com.phoneoff.session.SessionStore

/**
 * Platform-supported app blocking: when a blocked app comes to the foreground
 * during a focus phase, we step back out of it and cover the screen with a calm
 * full-screen overlay until the user leaves. Uses TYPE_ACCESSIBILITY_OVERLAY,
 * which needs no extra permission beyond the accessibility service itself.
 */
class PhoneOffBlockerService : AccessibilityService() {

    companion object {
        fun isEnabled(ctx: Context): Boolean {
            return try {
                val expected = ComponentName(ctx, PhoneOffBlockerService::class.java)
                val enabled = Settings.Secure.getString(
                    ctx.contentResolver,
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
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

    private var overlay: FrameLayout? = null
    private var remainingView: TextView? = null
    private var appView: TextView? = null
    private val handler = Handler(Looper.getMainLooper())

    private val overlayTicker = object : Runnable {
        override fun run() {
            val state = SessionStore.load(this@PhoneOffBlockerService)
            if (state == null || state.phaseType != "focus") {
                hideOverlay()
                return
            }
            remainingView?.text = Notify.formatDuration(state.remainingSec)
            handler.postDelayed(this, 1000)
        }
    }

    override fun onServiceConnected() {}

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) {
            // Our own overlay/activity — leave it alone.
            return
        }
        val blocked = SessionStore.currentlyBlocked(this)
        if (!blocked.contains(pkg)) return
        // Cover the blocked app immediately, then send it to the background.
        showOverlay(pkg)
        try {
            performGlobalAction(GLOBAL_ACTION_HOME)
        } catch (_: Exception) {
        }
    }

    override fun onInterrupt() {
        hideOverlay()
    }

    override fun onUnbind(intent: Intent?): Boolean {
        hideOverlay()
        return super.onUnbind(intent)
    }

    private fun showOverlay(pkg: String) {
        // Re-verify: session may have ended in the meantime.
        val state = SessionStore.load(this)
        if (state == null || state.phaseType != "focus") return
        if (!state.blockedApps.contains(pkg)) return
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        if (overlay == null) {
            overlay = buildOverlay(wm)
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                    or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                android.graphics.PixelFormat.TRANSLUCENT,
            )
            try {
                wm.addView(overlay, params)
            } catch (_: Exception) {
                overlay = null
                return
            }
        }
        val label = try {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
            pkg
        }
        appView?.text = "$label is off limits"
        remainingView?.text = Notify.formatDuration(state.remainingSec)
        handler.removeCallbacks(overlayTicker)
        handler.post(overlayTicker)
    }

    private fun hideOverlay() {
        handler.removeCallbacks(overlayTicker)
        val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager
        val view = overlay
        overlay = null
        remainingView = null
        appView = null
        if (wm != null && view != null) {
            try {
                wm.removeView(view)
            } catch (_: Exception) {
            }
        }
    }

    private fun displayTypeface(): Typeface {
        return try {
            Typeface.createFromAsset(assets, "fonts/SpaceMono-Bold.ttf")
        } catch (_: Exception) {
            Typeface.MONOSPACE
        }
    }

    private fun buildOverlay(wm: WindowManager): FrameLayout {
        val ctx = this
        val ink = Color.parseColor("#BBBBC7")
        val muted = Color.parseColor("#807F8B")
        val accent = Color.parseColor("#00FF3C")

        val root = FrameLayout(ctx).apply {
            setBackgroundColor(Color.parseColor("#08080A"))
            isClickable = true
            isFocusable = true
        }
        val column = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(64, 64, 64, 64)
        }
        val eyebrow = TextView(ctx).apply {
            text = "PHONE OFF"
            setTextColor(muted)
            textSize = 13f
            typeface = displayTypeface()
            gravity = Gravity.CENTER
            letterSpacing = 0.35f
        }
        val timer = TextView(ctx).apply {
            text = "--:--"
            setTextColor(ink)
            textSize = 84f
            typeface = displayTypeface()
            gravity = Gravity.CENTER
            setPadding(0, 32, 0, 8)
        }
        val app = TextView(ctx).apply {
            text = ""
            setTextColor(muted)
            textSize = 16f
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, 64)
        }
        val focusBtn = Button(ctx).apply {
            text = "BACK TO FOCUS"
            setTextColor(Color.parseColor("#08080A"))
            textSize = 15f
            typeface = displayTypeface()
            setBackgroundColor(ink)
            setPadding(48, 28, 48, 28)
            isAllCaps = false
            letterSpacing = 0.15f
            setOnClickListener {
                try {
                    performGlobalAction(GLOBAL_ACTION_HOME)
                } catch (_: Exception) {
                }
                hideOverlay()
            }
        }
        val endBtn = Button(ctx).apply {
            text = "GO BACK TO END SESSION"
            setTextColor(muted)
            textSize = 13f
            typeface = displayTypeface()
            setBackgroundColor(Color.TRANSPARENT)
            isAllCaps = false
            letterSpacing = 0.15f
            setPadding(0, 32, 0, 0)
            setOnClickListener {
                hideOverlay()
                try {
                    val i = Intent(ctx, MainActivity::class.java).apply {
                        action = Intent.ACTION_MAIN
                        addCategory(Intent.CATEGORY_LAUNCHER)
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    }
                    startActivity(i)
                } catch (_: Exception) {
                }
            }
        }
        column.addView(eyebrow)
        column.addView(timer)
        column.addView(app)
        column.addView(focusBtn)
        column.addView(endBtn)
        root.addView(column, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER,
        ))
        remainingView = timer
        appView = app
        return root
    }
}
