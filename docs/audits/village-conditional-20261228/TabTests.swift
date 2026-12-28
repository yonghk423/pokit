import XCTest
class TabTests: XCTestCase {
  func testTabs() throws {
    continueAfterFailure=false
    let app=XCUIApplication(bundleIdentifier:"com.daylight.local.vtab1228")
    let folder=FileManager.default.urls(for:.documentDirectory,in:.userDomainMask)[0]
    let input=folder.appendingPathComponent("plan")
    let output=folder.appendingPathComponent("progress")
    func signal(_ s:String) {
      try? s.write(to:output,atomically:true,encoding:.utf8)
      print("VTAB",s)
    }
    signal("waiting")
    for _ in 0..<15000 {
      guard let value=try? String(contentsOf:input,encoding:.utf8).trimmingCharacters(in:.whitespacesAndNewlines), !value.isEmpty else { Thread.sleep(forTimeInterval:0.2);continue }
      if value=="end" {return}
      try? "".write(to:input,atomically:true,encoding:.utf8)
      for run in value.split(separator:" ").map(String.init) {
        signal("launch "+run)
        app.launchArguments=["-VTabRun",run,"-AppleLanguages","(ko)","-AppleLocale","ko_KR"]
        app.launch()
        if run.contains("setup") {
          let cancel=app.alerts.buttons["취소"].firstMatch
          if cancel.waitForExistence(timeout:15) {cancel.tap()}
        }
        let v=app.descendants(matching:.any)["hero-tab-village"].firstMatch
        let l=app.descendants(matching:.any)["hero-tab-library"].firstMatch
        guard v.waitForExistence(timeout:35) else {
          signal("no-tab "+run)
          print(app.debugDescription.prefix(1000))
          return
        }
        let pos=v.frame, pos2=l.frame
        func tap(_ f:CGRect) {
          app.coordinate(withNormalizedOffset:CGVector(dx:0,dy:0)).withOffset(CGVector(dx:f.midX,dy:f.midY)).tap()
        }
        signal("home "+run+" "+String(describing:pos))
        let start=folder.appendingPathComponent(run+".start")
        for _ in 0..<1550 {
          if FileManager.default.fileExists(atPath:start.path){break}
          Thread.sleep(forTimeInterval:0.02)
        }
        if run.dropFirst().first=="I" {
          signal("done "+run)
          app.terminate()
          continue
        }
        tap(pos)
        signal("first "+run)
        let marker=folder.appendingPathComponent(run+".shown")
        for _ in 0..<410 {
          if FileManager.default.fileExists(atPath:marker.path) {break}
          Thread.sleep(forTimeInterval:0.05)
        }
        Thread.sleep(forTimeInterval:1.15)
        tap(pos2)
        signal("library "+run)
        Thread.sleep(forTimeInterval:2.0)
        tap(pos)
        signal("return "+run)
        Thread.sleep(forTimeInterval:1.7)
        signal("done "+run)
        app.terminate()
      }
      signal("waiting")
    }
  }
}
