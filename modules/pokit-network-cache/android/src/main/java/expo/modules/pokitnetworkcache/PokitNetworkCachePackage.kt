package expo.modules.pokitnetworkcache

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import okhttp3.Cache

// Use RN's existing http-cache directory and capacity. All clients need the same
// live Cache instance so eviction also updates OkHttp's in-memory journal.
internal object NetworkCache : ApplicationLifecycleListener {
  lateinit var cache: Cache
    private set

  override fun onCreate(application: Application) {
    cache = requireNotNull(OkHttpClientProvider.createClientBuilder(application).build().cache)
    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder().cache(cache).build()
    }
  }
}

class PokitNetworkCachePackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(NetworkCache)
}
