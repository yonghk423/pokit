package expo.modules.pokitnetworkcache

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PokitNetworkCacheModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PokitNetworkCache")
    AsyncFunction("diskUsage") { NetworkCache.cache.size().toDouble() }
    AsyncFunction("clear") { NetworkCache.cache.evictAll() }
  }
}
