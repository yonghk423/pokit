import StoreKit
import StoreKitTest
import XCTest

// Hosted by the Daylight app. The StoreKit configuration belongs to the test bundle only.
@MainActor
final class DaylightStoreKitTests: XCTestCase {
  private struct Catalog: Decodable {
    struct Item: Decodable { let productID: String }
    let products: [Item]
  }

  private func localProduct(_ id: String) async throws -> Product {
    let products = try await Product.products(for: [id])
    let product = try XCTUnwrap(products.first)
    let localDescriptions = ["한 번 구매하면 계속 사용할 수 있어요.", "Unlock this item with a one-time purchase."]
    return try XCTUnwrap(localDescriptions.contains(product.description) &&
      product.priceFormatStyle.currencyCode == "KRW" && product.price == 500 ? product : nil,
      "Local Korean StoreKit catalog is not active")
  }

  private func listenForUpdates(allowed: Set<String>) -> Task<Void, Never> {
    Task {
      for await result in Transaction.updates {
        guard !Task.isCancelled else { return }
        if case .verified(let tx) = result, tx.revocationDate == nil, tx.productID.hasPrefix("daylight.item.") {
          XCTAssertEqual(tx.environment, .xcode)
          XCTAssertTrue(allowed.contains(tx.productID), "Unexpected purchase: \(tx.productID)")
        }
      }
    }
  }

  private func session() throws -> SKTestSession {
    let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Daylight", withExtension: "storekit"))
    let store = try SKTestSession(contentsOf: url)
    store.resetToDefaultState()
    store.storefront = "KOR"
    store.locale = Locale(identifier: "ko_KR")
    store.disableDialogs = true
    return store
  }

  private func owned() async -> Set<String> {
    var ids = Set<String>()
    for await entry in Transaction.currentEntitlements {
      if case .verified(let tx) = entry, tx.environment == .xcode,
         tx.productType == .nonConsumable, tx.revocationDate == nil, tx.productID.hasPrefix("daylight.item.") {
        ids.insert(tx.productID)
      }
    }
    return ids
  }

  // StoreKit may post the entitlement update after a successful refund returns.
  private func checkEntitlements(_ expected: Set<String>) async throws {
    let deadline = ContinuousClock.now + .seconds(5)
    var current = await owned()
    while current != expected && ContinuousClock.now < deadline {
      try await Task.sleep(for: .milliseconds(100))
      current = await owned()
    }
    XCTAssertEqual(current, expected)
  }

  func testKoreanCatalog() async throws {
    let store = try session()
    defer { store.resetToDefaultState() }
    let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Daylight", withExtension: "storekit"))
    let catalog = try JSONDecoder().decode(Catalog.self, from: Data(contentsOf: url))
    let ids = Set(catalog.products.map(\.productID))
    _ = try await localProduct("daylight.item.film_rose")
    XCTAssertEqual(ids.count, 215)
    XCTAssertFalse(ids.contains { $0.contains("poster") || $0.contains("-") })
    let products = try await Product.products(for: ids)
    XCTAssertEqual(Set(products.map(\.id)), ids)
    for product in products {
      XCTAssertEqual(product.type, .nonConsumable, product.id)
      XCTAssertEqual(product.price, 500, product.id)
      XCTAssertEqual(product.priceFormatStyle.currencyCode, "KRW", product.id)
      XCTAssertFalse(product.displayName.isEmpty, product.id)
    }
  }

  func testPurchaseRestoreAndRefund() async throws {
    let store = try session()
    defer { store.resetToDefaultState() }
    let samples = ["daylight.item.daylight_cafe", "daylight.item.pack_season_spring",
                   "daylight.item.film_rose", "daylight.item.tab_label_berry"]
    let film = try await localProduct("daylight.item.film_rose")
    let before = await owned()
    try XCTSkipUnless(before.isDisjoint(with: samples), "Use a simulator without existing sample purchases")
    let listener = listenForUpdates(allowed: before.union(samples))
    defer { listener.cancel() }
    var purchased = [Transaction]()
    var refunded = Set<UInt64>()
    defer {
      for tx in purchased where tx.environment == .xcode && !refunded.contains(tx.id) {
        try? store.refundTransaction(identifier: UInt(tx.id))
      }
    }
    for id in samples {
      let tx: Transaction
      if id == "daylight.item.film_rose" {
        guard case .success(.verified(let purchase)) = try await film.purchase()
          else { return XCTFail("Expected a verified film purchase") }
        tx = purchase
      } else {
        tx = try await store.buyProduct(identifier: id)
      }
      XCTAssertEqual(tx.environment, .xcode)
      XCTAssertEqual(tx.productID, id)
      purchased.append(tx)
      await tx.finish()
      try await checkEntitlements(before.union(purchased.map(\.productID)))
    }
    try await AppStore.sync()
    var expected = before.union(samples)
    try await checkEntitlements(expected)
    for tx in purchased {
      try store.refundTransaction(identifier: UInt(tx.id))
      refunded.insert(tx.id)
      expected.remove(tx.productID)
      try await checkEntitlements(expected)
    }
    let after = await owned()
    XCTAssertEqual(after, before)
  }

  func testSimulatedCancellationDoesNotCreateAPurchase() async throws {
    let store = try session()
    defer { store.resetToDefaultState() }
    let before = await owned()
    let film = try await localProduct("daylight.item.film_cool")
    try XCTSkipIf(before.contains(film.id), "Use a simulator without an existing Cool film purchase")
    let priorTransactions = store.allTransactions().filter { $0.productIdentifier == film.id }.map(\.identifier)
    let listener = listenForUpdates(allowed: before)
    defer { listener.cancel() }
    try await store.setSimulatedError(.generic(.userCancelled), forAPI: .purchase)
    let injected = await store.simulatedError(forAPI: .purchase)
    guard case .generic(.userCancelled) = injected else { return XCTFail("Could not inject cancellation") }
    do {
      guard case .userCancelled = try await film.purchase() else { return XCTFail("Expected cancellation") }
    } catch StoreKitError.userCancelled {
      // Some SDKs throw the cancellation instead of returning it.
    } catch StoreKitError.unknown {
      // iOS 27 StoreKitTest returns ASDServerErrorDomain 907 for the injected cancellation.
      // Check the effect on the ledger and entitlements independently of its error mapping.
      guard #available(iOS 27.0, *) else { throw StoreKitError.unknown }
      print("StoreKitTest returned unknown for the injected cancellation")
    }
    try await store.setSimulatedError(nil, forAPI: .purchase)
    XCTAssertEqual(store.allTransactions().filter { $0.productIdentifier == film.id }.map(\.identifier),
                   priorTransactions)
    let after = await owned()
    XCTAssertEqual(after, before)
  }
}
