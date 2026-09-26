package com.phoneoff.blocker

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.text.format.DateFormat
import android.util.TypedValue
import java.util.Date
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
    private var untilView: TextView? = null
    private val handler = Handler(Looper.getMainLooper())

    private val overlayTicker = object : Runnable {
        override fun run() {
            try {
                val state = SessionStore.load(this@PhoneOffBlockerService)
                if (state == null || state.phaseType != "focus") {
                    hideOverlay()
                    return
                }
                setRemaining(state.remainingSec)
                handler.postDelayed(this, 1000)
            } catch (_: Throwable) {
                hideOverlay()
            }
        }
    }

    override fun onServiceConnected() {}

    private var shownAt = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // An uncaught exception here marks the whole service "crashed" and Android
        // stops delivering events until the person toggles it off and on.
        try {
            handleEvent(event)
        } catch (_: Throwable) {
        }
    }

    private fun handleEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) {
            // Our own overlay/activity — leave it alone.
            return
        }
        val blocked = SessionStore.currentlyBlocked(this)
        if (!blocked.contains(pkg)) {
            // The person moved on (recents, another app) after the overlay had
            // its moment: never leave a screen-covering view with no way out.
            if (overlay != null && System.currentTimeMillis() - shownAt > 1500 && !isSystemChrome(pkg)) {
                hideOverlay()
            }
            return
        }
        // Cover the blocked app immediately, then send it to the background.
        showOverlay(pkg)
        try {
            performGlobalAction(GLOBAL_ACTION_HOME)
        } catch (_: Exception) {
        }
    }

    /** Status bar, keyboard and pop-ups report their own package; they are not "leaving". */
    private fun isSystemChrome(pkg: String): Boolean =
        pkg == "com.android.systemui" || pkg == "android" ||
            pkg.contains("inputmethod") || pkg.contains("keyboard")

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
            overlay = try {
                buildOverlay(wm)
            } catch (_: Throwable) {
                return
            }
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
        appView?.text = "$label stays off."
        untilView?.text = "until " + DateFormat.getTimeFormat(this).format(Date(state.endsAt))
        setRemaining(state.remainingSec)
        shownAt = System.currentTimeMillis()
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
        untilView = null
        if (wm != null && view != null) {
            try {
                wm.removeView(view)
            } catch (_: Exception) {
            }
        }
    }

    private fun setRemaining(sec: Long) {
        val text = Notify.formatDuration(sec)
        remainingView?.text = text
        remainingView?.contentDescription = "$text remaining"
    }

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            v.toFloat(),
            resources.displayMetrics,
        ).toInt()

    private fun font(file: String, fallback: Typeface): Typeface {
        return try {
            Typeface.createFromAsset(assets, "fonts/$file")
        } catch (_: Exception) {
            fallback
        }
    }

    /** The app's top-edge phosphor glow (components/ambient.tsx) on true black. */
    private fun ambientBackground(bg: Int): LayerDrawable {
        val glow = GradientDrawable().apply {
            gradientType = GradientDrawable.RADIAL_GRADIENT
            setGradientCenter(0.5f, 0f)
            gradientRadius = dp(380).toFloat()
            colors = intArrayOf(
                Color.parseColor("#34EDE9DE"),
                Color.parseColor("#16EDE9DE"),
                Color.parseColor("#00EDE9DE"),
            )
        }
        return LayerDrawable(arrayOf(ColorDrawable(bg), glow))
    }

    /** Same tokens as the app's dark theme (src/theme.tsx DARK). */
    private fun buildOverlay(wm: WindowManager): FrameLayout {
        val ctx = this
        val bg = Color.parseColor("#060606")
        val ink = Color.parseColor("#E9E7E0")
        val muted = Color.parseColor("#8C8C87")
        val accent = Color.parseColor("#00FF3C")
        val mono = font("SpaceMono_bold.ttf", Typeface.MONOSPACE)
        val display = font("SpaceGrotesk.ttf", Typeface.DEFAULT)

        val root = FrameLayout(ctx).apply {
            background = ambientBackground(bg)
            isClickable = true
            isFocusable = true
            accessibilityPaneTitle = "Phone Off. This app is blocked during focus."
            accessibilityLiveRegion = android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val column = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(28), dp(24), dp(28), dp(24))
        }
        val brand = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        val dot = android.view.View(ctx).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(accent)
            }
        }
        brand.addView(dot, LinearLayout.LayoutParams(dp(8), dp(8)).apply { rightMargin = dp(12) })
        brand.addView(TextView(ctx).apply {
            text = "PHONE OFF"
            setTextColor(muted)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = mono
            letterSpacing = 0.3f
        })
        val timer = TextView(ctx).apply {
            text = "--:--"
            setTextColor(ink)
            typeface = mono
            gravity = Gravity.CENTER
            maxLines = 1
            setPadding(0, dp(28), 0, dp(4))
            setAutoSizeTextTypeUniformWithConfiguration(
                40, 88, 2, TypedValue.COMPLEX_UNIT_SP,
            )
        }
        val app = TextView(ctx).apply {
            setTextColor(ink)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = display
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, 0)
        }
        val until = TextView(ctx).apply {
            setTextColor(muted)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            setPadding(0, dp(4), 0, dp(48))
        }
        val focusBtn = Button(ctx).apply {
            text = "Back to focus"
            isAllCaps = false
            setTextColor(Color.parseColor("#0A0A09"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            typeface = display
            stateListAnimator = null
            minHeight = dp(56)
            minimumHeight = dp(56)
            background = GradientDrawable().apply {
                cornerRadius = dp(8).toFloat()
                setColor(ink)
            }
            setOnClickListener {
                try {
                    performGlobalAction(GLOBAL_ACTION_HOME)
                } catch (_: Exception) {
                }
                hideOverlay()
            }
        }
        val endBtn = Button(ctx).apply {
            text = "Go back to end session"
            isAllCaps = false
            setTextColor(muted)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = display
            stateListAnimator = null
            setBackgroundColor(Color.TRANSPARENT)
            minHeight = dp(48)
            minimumHeight = dp(48)
            setPadding(dp(16), 0, dp(16), 0)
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
        column.addView(brand)
        column.addView(timer, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(150)))
        column.addView(app, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        column.addView(until, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        column.addView(focusBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        column.addView(endBtn, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(8) })
        root.addView(column, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER,
        ))
        remainingView = timer
        appView = app
        untilView = until
        return root
    }
}
