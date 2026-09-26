package com.phoneoff.bridge

import android.Manifest
import android.app.AlarmManager
import android.app.AppOpsManager
import android.content.Context
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.phoneoff.blocker.PhoneOffBlockerService
import com.phoneoff.notify.PhoneOffNotifierService
import com.phoneoff.session.FocusSessionService
import com.phoneoff.session.SessionEngine
import com.phoneoff.session.SessionStore

@ReactModule(name = "PhoneOffSession")
class SessionModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "PhoneOffSession"

    // ---------- session control ----------

    /** Restart the timer service if a session is active but the service died
     *  (process kill, reinstall, update). Safe to call any time the app is
     *  in the foreground. */
    @ReactMethod
    fun ensureService(promise: Promise) {
        try {
            // Also revive the notification silencer if Android dropped its binding.
            try {
                if (PhoneOffNotifierService.isEnabled(reactContext) && Build.VERSION.SDK_INT >= 24) {
                    android.service.notification.NotificationListenerService.requestRebind(
                        ComponentName(reactContext, PhoneOffNotifierService::class.java),
                    )
                }
            } catch (_: Exception) {
            }
            if (!SessionStore.isActive(reactContext)) {
                promise.resolve(false)
                return
            }
            // Closes out a session whose time ran out while the app was away.
            val live = SessionEngine.reconcile(reactContext)
            if (live == null) {
                promise.resolve(false)
                return
            }
            promise.resolve(SessionEngine.ensureService(reactContext))
        } catch (e: Exception) {
            promise.reject("ENSURE_FAILED", e.message ?: "Could not start service.")
        }
    }

    @ReactMethod
    fun startSession(planJson: String, sound: Boolean, vibration: Boolean, promise: Promise) {
        try {
            // Validate JSON shape quickly
            val arr = org.json.JSONObject(planJson).getJSONArray("phases")
            if (arr.length() == 0) {
                promise.reject("BAD_PLAN", "Session plan is empty.")
                return
            }
            val first = arr.getJSONObject(0)
            val firstSec = first.optInt("seconds", 0)
            if (firstSec <= 0) {
                promise.reject("BAD_PLAN", "Session duration must be positive.")
                return
            }
            val endsAt = System.currentTimeMillis() + firstSec * 1000L
            SessionStore.save(reactContext, planJson, 0, endsAt, firstSec, sound, vibration)
            // Alarm first: the session ends on time even if the service never starts.
            SessionEngine.scheduleAlarm(reactContext, endsAt)
            SessionEngine.ensureService(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("START_FAILED", e.message ?: "Could not start session.")
        }
    }
    @ReactMethod
    fun endSession(promise: Promise) {
        try {
            SessionEngine.stop(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_FAILED", e.message ?: "Could not stop session.")
        }
    }

    @ReactMethod
    fun skipPhase(promise: Promise) {
        try {
            if (!SessionStore.isActive(reactContext)) {
                promise.resolve(false)
                return
            }
            val svc = Intent(reactContext, FocusSessionService::class.java).apply {
                action = FocusSessionService.ACTION_SKIP
            }
            if (Build.VERSION.SDK_INT >= 26) {
                reactContext.startForegroundService(svc)
            } else {
                reactContext.startService(svc)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SKIP_FAILED", e.message ?: "Could not skip phase.")
        }
    }

    @ReactMethod
    fun getLastResult(promise: Promise) {
        try {
            val result = SessionStore.readLastResult(reactContext)
            if (result == null) {
                promise.resolve(null)
            } else {
                SessionStore.clearLastResult(reactContext)
                promise.resolve(Arguments.createMap().apply {
                    putString("summary", result.first)
                    putDouble("at", result.second.toDouble())
                })
            }
        } catch (e: Exception) {
            promise.reject("RESULT_FAILED", e.message ?: "Could not read result.")
        }
    }

    @ReactMethod
    fun getSessionState(promise: Promise) {
        try {
            // Clock first: finishes an expired session and advances stale phases.
            SessionEngine.reconcile(reactContext, reschedule = false)
            val state = SessionStore.load(reactContext)
            if (state == null) {
                promise.resolve(Arguments.createMap().apply { putBoolean("active", false) })
            } else {
                promise.resolve(FocusSessionService.statePayload(state))
            }
        } catch (e: Exception) {
            promise.reject("STATE_FAILED", e.message ?: "Could not read session state.")
        }
    }

    // ---------- capability checks ----------

    @ReactMethod
    fun hasUsageAccess(promise: Promise) {
        try {
            val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= 29) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    reactContext.applicationInfo.uid,
                    reactContext.packageName,
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    reactContext.applicationInfo.uid,
                    reactContext.packageName,
                )
            }
            promise.resolve(mode == AppOpsManager.MODE_ALLOWED)
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun isAccessibilityEnabled(promise: Promise) {
        promise.resolve(PhoneOffBlockerService.isEnabled(reactContext))
    }

    @ReactMethod
    fun isNotificationAccessEnabled(promise: Promise) {
        promise.resolve(PhoneOffNotifierService.isEnabled(reactContext))
    }

    /** Access is granted AND Android has actually bound the silencer to us. */
    @ReactMethod
    fun isNotificationSilencerConnected(promise: Promise) {
        PhoneOffNotifierService.rebindIfNeeded(reactContext)
        promise.resolve(PhoneOffNotifierService.connected)
    }

    @ReactMethod
    fun canScheduleExactAlarms(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                val am = reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
                promise.resolve(am.canScheduleExactAlarms())
            } else {
                promise.resolve(true)
            }
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun hasOverlayPermission(promise: Promise) {
        try {
            promise.resolve(Settings.canDrawOverlays(reactContext))
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun isBatteryExempt(promise: Promise) {
        try {
            val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
            promise.resolve(pm.isIgnoringBatteryOptimizations(reactContext.packageName))
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun hasPostNotifications(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                promise.resolve(
                    ContextCompat.checkSelfPermission(reactContext, Manifest.permission.POST_NOTIFICATIONS) ==
                        PackageManager.PERMISSION_GRANTED,
                )
            } else {
                val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
                promise.resolve(nm.areNotificationsEnabled())
            }
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun requestPostNotifications(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < 33) {
                promise.resolve(true)
                return
            }
            val activity: android.app.Activity? = getCurrentActivity()
            if (activity == null) {
                promise.resolve(false)
                return
            }
            if (activity is PermissionAwareActivity) {
                val listener = PermissionListener { _, _, grantResults ->
                    promise.resolve(grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED)
                    true
                }
                activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 9001, listener)
            } else {
                ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 9001)
                promise.resolve(false)
            }
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    // ---------- system bars ----------

    /** Match status/nav icon contrast to the JS theme (edge-to-edge ignores
     *  manifest bar colors, so this must be set at runtime). */
    @ReactMethod
    fun setSystemBars(darkIcons: Boolean) {
        try {
            val activity = getCurrentActivity() ?: return
            activity.runOnUiThread {
                try {
                    val controller = androidx.core.view.WindowInsetsControllerCompat(
                        activity.window,
                        activity.window.decorView,
                    )
                    controller.isAppearanceLightStatusBars = darkIcons
                    controller.isAppearanceLightNavigationBars = darkIcons
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
        }
    }

    // ---------- settings shortcuts (never hide why) ----------

    private fun openIntent(intent: Intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun openUsageAccessSettings(promise: Promise) {
        try {
            openIntent(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    @ReactMethod
    fun openAccessibilitySettings(promise: Promise) {
        try {
            // Best case: land on Phone Off's own switch. Many phones honour this
            // details intent; the rest throw and we fall back to the full list.
            val service = ComponentName(
                reactContext.packageName,
                "com.phoneoff.blocker.PhoneOffBlockerService",
            ).flattenToString()
            try {
                openIntent(Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS").apply {
                    putExtra(Intent.EXTRA_COMPONENT_NAME, service)
                })
            } catch (_: Exception) {
                openIntent(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    /** Phone Off's App info page: where Android 13+ hides "Allow restricted settings". */
    @ReactMethod
    fun openAppInfo(promise: Promise) {
        try {
            openIntent(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${reactContext.packageName}")
            })
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    @ReactMethod
    fun openNotificationAccessSettings(promise: Promise) {
        try {
            openIntent(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    @ReactMethod
    fun openExactAlarmSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                openIntent(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                    data = Uri.parse("package:${reactContext.packageName}")
                })
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    @ReactMethod
    fun openBatterySettings(promise: Promise) {
        // The settings list, not the one-tap request: that needs a restricted permission.
        try {
            openIntent(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    @ReactMethod
    fun openNotificationSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                openIntent(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
                })
            } else {
                openIntent(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${reactContext.packageName}")
                })
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }

    // ---------- vendor battery / autostart pages ----------

    /** Lowercase maker name, so the UI can say whether a vendor page exists. */
    @ReactMethod
    fun getManufacturer(promise: Promise) {
        promise.resolve(Build.MANUFACTURER.lowercase())
    }

    /**
     * Opens the maker's own "autostart" / "app launch" page where one exists
     * (Xiaomi, Oppo, Realme, Vivo, Huawei, Honor, Samsung, OnePlus, Asus).
     * Falls back to Phone Off's App info page. Never throws.
     */
    @ReactMethod
    fun openAutostartSettings(promise: Promise) {
        val candidates = listOf(
            "com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity",
            "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
            "com.coloros.safecenter" to "com.coloros.safecenter.startupapp.StartupAppListActivity",
            "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity",
            "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity",
            "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
            "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
            "com.huawei.systemmanager" to "com.huawei.systemmanager.optimize.process.ProtectActivity",
            "com.samsung.android.lool" to "com.samsung.android.sm.battery.ui.BatteryActivity",
            "com.oneplus.security" to "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity",
            "com.asus.mobilemanager" to "com.asus.mobilemanager.autostart.AutoStartActivity",
        )
        for ((pkg, cls) in candidates) {
            try {
                val intent = Intent().setComponent(ComponentName(pkg, cls))
                if (intent.resolveActivity(reactContext.packageManager) != null) {
                    openIntent(intent)
                    promise.resolve(true)
                    return
                }
            } catch (_: Exception) {
            }
        }
        try {
            openIntent(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${reactContext.packageName}")
            })
            promise.resolve(false)
        } catch (e: Exception) {
            promise.reject("OPEN_FAILED", e.message)
        }
    }
}
