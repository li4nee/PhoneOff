package com.phoneoff.bridge

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.util.Base64
import android.util.LruCache
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import java.io.ByteArrayOutputStream

@ReactModule(name = "PhoneOffApps")
class AppsModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "PhoneOffApps"

    private val iconCache = LruCache<String, String>(120)

    /** All user-launchable apps (labels only — icons load lazily per row). */
    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        Thread {
            try {
                val pm = reactContext.packageManager
                val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                val infos = if (Build.VERSION.SDK_INT >= 33) {
                    pm.queryIntentActivities(main, PackageManager.ResolveInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(main, 0)
                }
                val seen = HashSet<String>()
                val arr = Arguments.createArray()
                for (ri in infos) {
                    val pkg = ri.activityInfo?.packageName ?: continue
                    if (pkg == reactContext.packageName || !seen.add(pkg)) continue
                    val label = try {
                        ri.loadLabel(pm).toString()
                    } catch (_: Exception) {
                        pkg
                    }
                    arr.pushMap(Arguments.createMap().apply {
                        putString("packageName", pkg)
                        putString("label", label)
                    })
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                promise.reject("APPS_FAILED", e.message ?: "Could not list apps.")
            }
        }.start()
    }

    /** 96px PNG data-uri for one package, cached in memory. */
    @ReactMethod
    fun getAppIcon(packageName: String, promise: Promise) {
        Thread {
            try {
                iconCache.get(packageName)?.let {
                    promise.resolve(it)
                    return@Thread
                }
                val pm = reactContext.packageManager
                val drawable = try {
                    pm.getApplicationIcon(packageName)
                } catch (_: Exception) {
                    promise.resolve(null)
                    return@Thread
                }
                val bitmap = drawableToBitmap(drawable, 96) ?: run {
                    promise.resolve(null)
                    return@Thread
                }
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
                val uri = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                iconCache.put(packageName, uri)
                promise.resolve(uri)
            } catch (_: Exception) {
                promise.resolve(null)
            }
        }.start()
    }

    private fun drawableToBitmap(d: Drawable, size: Int): Bitmap? {
        return try {
            if (d is BitmapDrawable && d.bitmap != null) {
                Bitmap.createScaledBitmap(d.bitmap, size, size, true)
            } else {
                val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bmp)
                if (d is AdaptiveIconDrawable) {
                    d.setBounds(0, 0, size, size)
                    d.draw(canvas)
                } else {
                    d.setBounds(0, 0, size, size)
                    d.draw(canvas)
                }
                bmp
            }
        } catch (_: Exception) {
            null
        }
    }
}
