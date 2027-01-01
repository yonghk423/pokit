import ExpoModulesCore
import StoreKit

public class DaylightPurchaseProofModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DaylightPurchaseProof")
    // A purchase history entry can survive a refund. Read only current, verified rights.
    AsyncFunction("getOwnedItemProducts") { () async -> [String] in
      var products: [String] = []
      for await result in Transaction.currentEntitlements {
        guard case .verified(let transaction) = result,
              transaction.productType == .nonConsumable,
              transaction.productID.hasPrefix("daylight.item."),
              transaction.revocationDate == nil,
              !transaction.isUpgraded else { continue }
        products.append(transaction.productID)
      }
      return products
    }
    AsyncFunction("getSignedTransactions") { (product: String) async -> [String] in
      var proofs: [String] = []
      guard product.hasPrefix("daylight.item.") else { return proofs }
      for await result in Transaction.currentEntitlements {
        guard case .verified(let transaction) = result,
              transaction.productType == .nonConsumable,
              transaction.productID == product,
              transaction.revocationDate == nil,
              !transaction.isUpgraded else { continue }
        proofs.append(result.jwsRepresentation)
      }
      return proofs
    }
  }
}
