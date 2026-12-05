import ExpoModulesCore
import Foundation

public class PokitNetworkCacheModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PokitNetworkCache")

    AsyncFunction("diskUsage") {
      URLCache.shared.currentDiskUsage
    }

    AsyncFunction("clear") {
      URLCache.shared.removeAllCachedResponses()
    }
  }
}
