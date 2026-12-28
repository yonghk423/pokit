import UIKit
import UIKit.UIGestureRecognizerSubclass
import WebKit
class Probe: UIGestureRecognizer {
  static let folder = FileManager.default.urls(for:.documentDirectory, in:.userDomainMask)[0]
  static var t0: Double { Date().timeIntervalSince1970 - ProcessInfo.processInfo.systemUptime }
  static func start() {
    let run = UserDefaults.standard.string(forKey: "VTabRun") ?? "test"
    let pid = ProcessInfo.processInfo.processIdentifier
    let now = Date().timeIntervalSince1970 * 1000
    try? "\(run) \(pid) \(now)".write(to:folder.appendingPathComponent("launch"),atomically:true,encoding:.utf8)
    let _ = NotificationCenter.default.addObserver(forName:UIWindow.didBecomeKeyNotification,object:nil,queue:.main) { note in
      guard let w = note.object as? UIWindow, !(w.gestureRecognizers ?? []).contains(where:{$0 is Probe}) else{return}
      let p=Probe(target:nil,action:nil)
      p.cancelsTouchesInView=false
      p.delaysTouchesBegan=false
      p.delaysTouchesEnded=false
      w.addGestureRecognizer(p)
    }
  }
  static var taps = [[Double]]()
  func note(_ touches:Set<UITouch>,_ type:Double) {
    guard let t = touches.first else {return}
    let xy = t.location(in:view)
    Probe.taps.append([type,(Probe.t0+t.timestamp)*1000,Double(xy.x),Double(xy.y)])
    let copy = Probe.taps
    DispatchQueue.global(qos:.utility).asyncAfter(deadline:.now()+0.07) {
      if let data=try? JSONSerialization.data(withJSONObject:copy) {
        try? data.write(to:Probe.folder.appendingPathComponent("touches.json"),options:.atomic)
      }
    }
  }
  override func touchesBegan(_ touches:Set<UITouch>, with event:UIEvent){note(touches,0)}
  override func touchesEnded(_ touches:Set<UITouch>, with event:UIEvent){note(touches,1);state = .failed}
}
