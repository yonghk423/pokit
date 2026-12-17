import UIKit
import SwiftUI
import UniformTypeIdentifiers
import LinkPresentation
import OSLog

private let log = Logger(subsystem: "com.yonghee.pokit.DaylightShare", category: "Share")

final class ShareViewController: UIViewController {
  private let loader = ShareLinkLoader()

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    let root = ShareRoot(loader: loader, retry: { [weak self] in self?.loadLink() },
      cancel: { [weak self] in
        self?.loader.stop()
        self?.extensionContext?.cancelRequest(withError: CocoaError(.userCancelled))
      }, finish: { [weak self] in
        self?.extensionContext?.completeRequest(returningItems: nil)
      })
    let host = UIHostingController(rootView: root)
    addChild(host)
    host.view.frame = view.bounds
    host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(host.view)
    host.didMove(toParent: self)
    log.info("Share interface ready")
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if case .idle = loader.state { loadLink() }
  }

  private func loadLink() {
    loader.load(extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? [])
  }
}

@MainActor
final class ShareLinkLoader: ObservableObject {
  enum State {
    case idle, loading, failed
    case ready(URL)
  }

  @Published private(set) var state: State = .idle
  private var request: UUID?
  private var timeout: DispatchWorkItem?
  private var remaining = 0
  private var fallback: URL?

  func stop() {
    timeout?.cancel()
    timeout = nil
    request = nil
    fallback = nil
    remaining = 0
  }

  func load(_ items: [NSExtensionItem]) {
    stop()
    state = .loading
    let id = UUID()
    request = id
    let deadline = DispatchWorkItem { [weak self] in
      guard let self, self.request == id else { return }
      log.error("Share attachment timed out")
      self.complete(self.fallback)
    }
    timeout = deadline
    DispatchQueue.main.asyncAfter(deadline: .now() + 6, execute: deadline)

    let attachments = items.flatMap { $0.attachments ?? [] }
    var sources: [(NSItemProvider, String)] = []
    for provider in attachments {
      if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
        sources.append((provider, UTType.url.identifier))
      }
      // Some sharing apps provide a caption and a product link as a single text item.
      if let type = [UTType.plainText, .text].first(where: { provider.hasItemConformingToTypeIdentifier($0.identifier) }) {
        sources.append((provider, type.identifier))
      }
    }
    fallback = items.lazy.compactMap { Self.webURL($0.attributedContentText) }.first
    log.info("Reading share from \(sources.count) representations")
    guard !sources.isEmpty else { complete(fallback); return }

    // Prefer the actual attachment over any URLs in accompanying text.
    remaining = sources.count
    for (provider, type) in sources {
      let work = DispatchWorkItem { [weak self] in
        provider.loadItem(forTypeIdentifier: type) { [weak self] item, _ in
          let link = Self.webURL(item)
          DispatchQueue.main.async { [weak self] in
            guard let self, self.request == id else { return }
            self.remaining -= 1
            if let link, type == UTType.url.identifier {
              self.complete(link)
              return
            }
            if let link { self.fallback = link }
            if self.remaining == 0 { self.complete(self.fallback) }
          }
        }
      }
      DispatchQueue.global(qos: .userInitiated).async(execute: work)
    }
  }

  private func complete(_ url: URL?) {
    stop()
    if let url {
      log.info("Share URL accepted")
      state = .ready(url)
    } else {
      log.error("No supported share URL")
      state = .failed
    }
  }

  nonisolated static func webURL(_ item: Any?) -> URL? {
    if let url = item as? URL { return validated(url) }
    let text: String
    switch item {
    case let value as NSAttributedString:
      var link: URL?
      value.enumerateAttribute(.link, in: NSRange(location: 0, length: value.length)) { attribute, _, stop in
        if let url = attribute as? URL { link = validated(url) }
        if let string = attribute as? String, let url = URL(string: string) { link = validated(url) }
        if link != nil { stop.pointee = true }
      }
      if let link { return link }
      text = value.string
    case let value as String: text = value
    case let data as Data where data.count <= 32768:
      // Providers can serialize public.url as a binary plist instead of passing NSURL.
      if let url = try? NSURL.object(withItemProviderData: data, typeIdentifier: UTType.url.identifier) {
        return validated(url as URL)
      }
      let encoding: String.Encoding = data.starts(with: [0xff, 0xfe]) || data.starts(with: [0xfe, 0xff]) ? .utf16 : .utf8
      guard let decoded = String(data: data, encoding: encoding) else { return nil }
      text = decoded
    default: return nil
    }
    guard text.utf8.count <= 32768 else { return nil }
    // A detector can truncate a long URL. Validate standalone addresses in full.
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.range(of: #"^https?://\S+$"#, options: [.regularExpression, .caseInsensitive]) != nil {
      guard let url = URL(string: trimmed) else { return nil }
      return validated(url)
    }
    let range = NSRange(text.startIndex..., in: text)
    for match in linkDetector?.matches(in: text, range: range) ?? [] {
      guard let url = match.url, let span = Range(match.range, in: text),
            text[span].lowercased().hasPrefix("http"), let valid = validated(url) else { continue }
      return valid
    }
    return nil
  }

  nonisolated private static let linkDetector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

  nonisolated private static func validated(_ url: URL) -> URL? {
    guard ["https", "http"].contains(url.scheme?.lowercased() ?? ""),
          let host = url.host, !host.isEmpty, url.user == nil, url.password == nil,
          url.absoluteString.utf8.count <= 8192 else { return nil }
    return url
  }
}

private struct ShareRoot: View {
  @ObservedObject var loader: ShareLinkLoader
  let retry: () -> Void
  let cancel: () -> Void
  let finish: () -> Void
  private let ko = Locale.preferredLanguages.first?.hasPrefix("ko") == true

  var body: some View {
    if case let .ready(url) = loader.state,
       let defaults = UserDefaults(suiteName: PokitAppGroup.identifier) {
      SharePicker(url: url, defaults: defaults, cancel: cancel, finish: finish)
    } else {
      NavigationStack {
        VStack(spacing: 16) {
          switch loader.state {
          case .idle, .loading:
            ProgressView(ko ? "링크를 불러오는 중…" : "Loading link…")
          case .ready, .failed:
            Text(ko ? "링크를 불러오지 못했어요." : "Couldn’t load the link.")
            Button(ko ? "다시 시도" : "Try again", action: retry)
          }
        }
        .navigationTitle("Daylight")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) { Button(ko ? "취소" : "Cancel", action: cancel) }
        }
      }
    }
  }
}

func youtubeThumbnailURL(for url: URL) -> URL? {
  guard let host = url.host?.lowercased(),
        let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
  let parts = components.path.split(separator: "/")
  let id: String?
  if host == "youtu.be" || host == "www.youtu.be" {
    id = parts.first.map(String.init)
  } else if host == "youtube.com" || host.hasSuffix(".youtube.com") {
    switch parts.first {
    case "watch":
      id = components.queryItems?.first(where: { $0.name == "v" })?.value
    case "shorts", "live", "embed":
      id = parts.dropFirst().first.map(String.init)
    default:
      return nil
    }
  } else {
    return nil
  }
  guard let id, id.utf8.count == 11, id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil
  else { return nil }
  return URL(string: "https://i.ytimg.com/vi/\(id)/hqdefault.jpg")
}

private struct SharePicker: View {
  let url: URL
  let defaults: UserDefaults
  let cancel: () -> Void
  let finish: () -> Void
  @State private var selected = ""
  @State private var title = ""
  @State private var metadata: LPLinkMetadata?
  @State private var failed = false
  @State private var shareID = UUID().uuidString
  @State private var saving = false
  @State private var provider: LPMetadataProvider?
  private let ko = Locale.preferredLanguages.first?.hasPrefix("ko") == true

  private var notes: [[String: String]] {
    let saved = defaults.array(forKey: PokitAppGroup.shareNotesKey) as? [[String: String]] ?? []
    // A second share can target a new note before the app has been opened.
    let pending = defaults.dictionaryRepresentation().compactMap { key, value -> [String: String]? in
      guard key.hasPrefix(PokitAppGroup.shareLinkPrefix), let item = value as? [String: Any],
            item["noteId"] as? String == "", let shareID = item["id"] as? String else { return nil }
      let id = "shared-" + shareID
      guard !saved.contains(where: { $0["id"] == id }) else { return nil }
      let text = (item["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      return ["id": id, "title": text.isEmpty ? (item["pageTitle"] as? String ?? "") : text]
    }
    return pending + saved
  }

  var body: some View {
    NavigationStack {
      List {
        Section {
          if let thumbnail = youtubeThumbnailURL(for: url) {
            HStack(spacing: 12) {
              AsyncImage(url: thumbnail) { phase in
                switch phase {
                case .success(let image): image.resizable().scaledToFill()
                case .failure: Image(systemName: "play.rectangle").foregroundStyle(.secondary)
                default: ProgressView()
                }
              }
              .frame(width: 128, height: 72)
              .background(Color.secondary.opacity(0.08))
              .clipShape(RoundedRectangle(cornerRadius: 6))
              .accessibilityHidden(true)
              Text(metadata?.title ?? "YouTube").font(.subheadline.weight(.medium)).lineLimit(3)
            }
          } else if let metadata {
            Preview(metadata: metadata).frame(height: 112).allowsHitTesting(false)
          }
          Text(url.absoluteString).font(.footnote).foregroundStyle(.secondary).lineLimit(2)
        }
        Section(ko ? "저장할 노트" : "Save to note") {
          choice("", ko ? "새 노트" : "New note")
          if selected.isEmpty {
            TextField(ko ? "노트 제목 (선택)" : "Note title (optional)", text: $title)
          }
          ForEach(notes, id: \.self) { note in
            if let id = note["id"], let name = note["title"] {
              choice(id, name.isEmpty ? (ko ? "제목 없음" : "Untitled") : name)
            }
          }
        }
      }
      .navigationTitle("Daylight")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button(ko ? "취소" : "Cancel", action: cancel) }
        ToolbarItem(placement: .confirmationAction) {
          Button(ko ? "저장" : "Save", action: save).disabled(saving)
        }
      }
      .alert(ko ? "저장하지 못했어요." : "Unable to save link", isPresented: $failed) {
        Button("OK", role: .cancel) {}
      }
    }
    .onAppear {
      guard provider == nil else { return }
      let provider = LPMetadataProvider()
      self.provider = provider
      provider.timeout = 6
      // Load only the video thumbnail above, keeping the system preview lightweight.
      let host = url.host?.lowercased() ?? ""
      provider.shouldFetchSubresources = !["youtube.com", "youtu.be"].contains {
        host == $0 || host.hasSuffix("." + $0)
      }
      provider.startFetchingMetadata(for: url) { result, _ in
        DispatchQueue.main.async { metadata = result }
      }
    }
    .onDisappear { provider?.cancel() }
  }

  private func choice(_ id: String, _ name: String) -> some View {
    Button { selected = id } label: {
      HStack {
        Label(name, systemImage: id.isEmpty ? "plus" : "note.text").lineLimit(2)
        Spacer()
        if id == selected { Image(systemName: "checkmark") }
      }.contentShape(Rectangle())
    }.accessibilityAddTraits(id == selected ? .isSelected : [])
  }

  private func save() {
    guard !saving else { return }
    saving = true
    let key = PokitAppGroup.shareLinkPrefix + shareID
    let data: [String: Any] = [
      "id": shareID, "url": url.absoluteString, "noteId": selected,
      "title": String(title.prefix(120)), "createdAt": Date().timeIntervalSince1970 * 1000,
      "pageTitle": String((metadata?.title ?? url.host ?? "").prefix(240))
    ]
    // synchronize() reports a suite-wide flush, not whether this share was accepted.
    defaults.set(data, forKey: key)
    guard let saved = defaults.dictionary(forKey: key),
          saved["id"] as? String == shareID,
          saved["url"] as? String == url.absoluteString,
          saved["noteId"] as? String == selected else {
      saving = false
      failed = true
      return
    }
    finish()
  }
}

private struct Preview: UIViewRepresentable {
  let metadata: LPLinkMetadata
  func makeUIView(context: Context) -> LPLinkView { LPLinkView(metadata: metadata) }
  func updateUIView(_ view: LPLinkView, context: Context) {}
}
