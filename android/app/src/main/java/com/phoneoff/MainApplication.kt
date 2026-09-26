package com.phoneoff

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.phoneoff.bridge.PhoneOffPackage
import com.phoneoff.session.Notify

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(PhoneOffPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    Notify.ensureChannels(this)
    com.phoneoff.notify.PhoneOffNotifierService.rebindIfNeeded(this)
    loadReactNative(this)
  }
}
