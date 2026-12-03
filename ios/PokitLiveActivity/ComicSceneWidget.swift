import AppIntents
import SwiftUI
import WidgetKit
import UIKit
import CoreText
import ImageIO

private enum ComicWidgetFonts {
  // Register in the extension process as well as declaring UIAppFonts.
  static let register: Void = {
    for filename in ["Ownglyph_corncorn-Rg.ttf", "HiMelody_400Regular.ttf", "Cafe24Shiningstar-v2.0.otf", "Cafe24Syongsyong-v2.0.otf"] {
      guard let url = Bundle.main.url(forResource: filename, withExtension: nil) else { continue }
      CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
    }
  }()
}

private struct ComicSceneWidgetTodo: Decodable, Identifiable {
  let id: String
  let text: String
  let completed: Bool
}

private struct ComicSceneWidgetSnapshot: Decodable {
  let id: String?
  let diaryTitle: String?
  let dateKey: String?
  let title: String?
  let artworkFile: String?
  let imageId: String?
  let index: Int?
  let total: Int?
  let memo: String?
  let todos: [ComicSceneWidgetTodo]?
  let paper: String?
  let pen: String?
}

private struct ComicSceneWidgetBundle: Decodable {
  let fallbackSceneId: String?
  let scenes: [ComicSceneWidgetSnapshot]?
}

private struct ComicWeatherWidgetSnapshot: Decodable {
  let temperature: Int?
  let description: String?
  let city: String?
  let icon: String?
  let fetchedAt: Double?
}

private struct ComicWeatherBadge {
  let temperature: Int
  let iconCode: String
  let description: String
  let city: String
}

private struct ComicSceneWidgetModel {
  let id: String
  let diaryTitle: String
  let title: String
  let artworkFile: String?
  let imageId: String
  let index: Int
  let total: Int
  let memo: String
  let todos: [ComicSceneWidgetTodo]
  let paper: String
  let pen: String
  let weather: ComicWeatherBadge?

  static let empty = ComicSceneWidgetModel(
    id: "",
    diaryTitle: "",
    title: "",
    artworkFile: nil,
    imageId: "",
    index: 0,
    total: 0,
    memo: "",
    todos: [],
    paper: "#FFFEFA",
    pen: "#202020",
    weather: nil
  )
}

private let comicWeatherMaxAgeMs: Double = 6 * 60 * 60 * 1000

private func loadComicWeatherBadge() -> ComicWeatherBadge? {
  guard let defaults = UserDefaults(suiteName: PokitAppGroup.identifier),
        let raw = PokitAppGroup.readWeatherWidgetJson(from: defaults),
        let data = raw.data(using: .utf8),
        let snapshot = try? JSONDecoder().decode(ComicWeatherWidgetSnapshot.self, from: data),
        let temperature = snapshot.temperature
  else { return nil }
  let fetchedAt = snapshot.fetchedAt ?? 0
  if fetchedAt > 0, Date().timeIntervalSince1970 * 1000 - fetchedAt > comicWeatherMaxAgeMs {
    return nil
  }
  return ComicWeatherBadge(
    temperature: temperature,
    iconCode: snapshot.icon ?? "",
    description: snapshot.description ?? "",
    city: snapshot.city?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
  )
}

/// 앱 `WeatherMark`와 같은 24칸 선 아이콘.
private struct ComicWeatherMark: View {
  var color: Color
  var size: CGFloat

  var body: some View {
    Canvas { context, _ in
      let scale = size / 24
      var sun = Path()
      sun.addEllipse(in: CGRect(x: 5.5 * scale, y: 5.5 * scale, width: 7 * scale, height: 7 * scale))
      var rays = Path()
      func ray(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat) {
        rays.move(to: CGPoint(x: x1 * scale, y: y1 * scale))
        rays.addLine(to: CGPoint(x: x2 * scale, y: y2 * scale))
      }
      ray(9, 1.5, 9, 3)
      ray(9, 15, 9, 16.5)
      ray(1.5, 9, 3, 9)
      ray(15, 9, 16.5, 9)
      var cloud = Path()
      cloud.move(to: CGPoint(x: 7.5 * scale, y: 19.2 * scale))
      cloud.addLine(to: CGPoint(x: 17.7 * scale, y: 19.2 * scale))
      addSvgArc(&cloud, rx: 3.3 * scale, ry: 3.3 * scale, large: false, sweep: false, to: CGPoint(x: 17.9 * scale, y: 12.6 * scale))
      addSvgArc(&cloud, rx: 4.6 * scale, ry: 4.6 * scale, large: false, sweep: false, to: CGPoint(x: 9.2 * scale, y: 13.2 * scale))
      addSvgArc(&cloud, rx: 3 * scale, ry: 3 * scale, large: false, sweep: false, to: CGPoint(x: 7.5 * scale, y: 19.2 * scale))
      cloud.closeSubpath()
      let round = StrokeStyle(lineWidth: 1.25 * scale, lineCap: .round, lineJoin: .round)
      context.stroke(sun, with: .color(color), style: round)
      context.stroke(rays, with: .color(color), style: StrokeStyle(lineWidth: 1.1 * scale, lineCap: .round, lineJoin: .round))
      context.stroke(cloud, with: .color(color), style: round)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

private func addSvgArc(_ path: inout Path, rx rxIn: CGFloat, ry ryIn: CGFloat, large: Bool, sweep: Bool, to end: CGPoint) {
  guard let start = path.currentPoint else { return }
  var rx = abs(rxIn)
  var ry = abs(ryIn)
  if rx == 0 || ry == 0 {
    path.addLine(to: end)
    return
  }
  let dx = (start.x - end.x) / 2
  let dy = (start.y - end.y) / 2
  var rxsq = rx * rx
  var rysq = ry * ry
  let lambda = (dx * dx) / rxsq + (dy * dy) / rysq
  if lambda > 1 {
    let fit = sqrt(lambda)
    rx *= fit
    ry *= fit
    rxsq = rx * rx
    rysq = ry * ry
  }
  let sign: CGFloat = large == sweep ? -1 : 1
  let numerator = max(0, rxsq * rysq - rxsq * dy * dy - rysq * dx * dx)
  let coef = sign * sqrt(numerator / max(rxsq * dy * dy + rysq * dx * dx, 0.000_001))
  let cxp = coef * rx * dy / ry
  let cyp = coef * -ry * dx / rx
  let cx = cxp + (start.x + end.x) / 2
  let cy = cyp + (start.y + end.y) / 2
  func angle(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
    let dot = ux * vx + uy * vy
    let length = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy)
    var turn = acos(min(1, max(-1, dot / max(length, 0.000_001))))
    if ux * vy - uy * vx < 0 { turn = -turn }
    return turn
  }
  let theta = angle(1, 0, (dx - cxp) / rx, (dy - cyp) / ry)
  var delta = angle((dx - cxp) / rx, (dy - cyp) / ry, (-dx - cxp) / rx, (-dy - cyp) / ry)
  if !sweep && delta > 0 { delta -= 2 * .pi }
  if sweep && delta < 0 { delta += 2 * .pi }
  let steps = max(8, Int(abs(delta) / (.pi / 8)))
  for step in 1...steps {
    let t = theta + delta * CGFloat(step) / CGFloat(steps)
    path.addLine(to: CGPoint(x: cx + rx * cos(t), y: cy + ry * sin(t)))
  }
}

private func loadComicSceneWidgetModel(sceneId: String?, dateKey: String? = nil) -> ComicSceneWidgetModel {
  let weather = loadComicWeatherBadge()
  guard let defaults = UserDefaults(suiteName: PokitAppGroup.identifier),
        let raw = PokitAppGroup.readComicSceneWidgetJson(from: defaults),
        let data = raw.data(using: .utf8),
        let bundle = try? JSONDecoder().decode(ComicSceneWidgetBundle.self, from: data)
  else { return .empty }

  let selectedId = sceneId?.isEmpty == false ? sceneId : bundle.fallbackSceneId
  let scenes = (bundle.scenes ?? []).filter { dateKey == nil || ($0.dateKey ?? "undated") == dateKey }
  guard let row = scenes.first(where: { $0.id == selectedId }) ?? scenes.first,
        let imageId = row.imageId,
        !imageId.isEmpty
  else { return .empty }

  return ComicSceneWidgetModel(
    id: row.id ?? "",
    diaryTitle: row.diaryTitle ?? "",
    title: row.title ?? "",
    artworkFile: row.artworkFile,
    imageId: imageId,
    index: max(1, row.index ?? 1),
    total: max(1, row.total ?? 1),
    memo: row.memo ?? "",
    todos: (row.todos ?? []).filter { !$0.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty },
    paper: row.paper ?? "#FFFEFA",
    pen: row.pen ?? "#202020",
    weather: weather
  )
}

private struct ComicSceneWidgetEntry: TimelineEntry {
  let date: Date
  let model: ComicSceneWidgetModel
}

@available(iOS 17.0, *)
private struct ComicSceneWidgetProvider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> ComicSceneWidgetEntry {
    ComicSceneWidgetEntry(date: .now, model: .empty)
  }

  func snapshot(for configuration: SelectComicSceneIntent, in context: Context) async -> ComicSceneWidgetEntry {
    let model = loadComicSceneWidgetModel(sceneId: configuration.scene?.id, dateKey: configuration.date?.id)
    return ComicSceneWidgetEntry(date: .now, model: model)
  }

  func timeline(for configuration: SelectComicSceneIntent, in context: Context) async -> Timeline<ComicSceneWidgetEntry> {
    let entry = ComicSceneWidgetEntry(
      date: .now,
      model: loadComicSceneWidgetModel(sceneId: configuration.scene?.id, dateKey: configuration.date?.id)
    )
    return Timeline(entries: [entry], policy: .never)
  }
}

// Normalized top-left coordinates, reviewed against every bundled scene.
// Protect the whole head (hair/ears included), not just the face's center.
private enum ComicSceneWidgetCrop {
  static let faceCenters: [String: CGPoint] = [
    "01-exercise": CGPoint(x: 0.49, y: 0.25),
    "02-study": CGPoint(x: 0.52, y: 0.31),
    "03-meeting": CGPoint(x: 0.51, y: 0.30),
    "04-laundry": CGPoint(x: 0.42, y: 0.22),
    "05-work": CGPoint(x: 0.42, y: 0.25),
    "06-reading": CGPoint(x: 0.60, y: 0.36),
    "07-movie-home": CGPoint(x: 0.72, y: 0.37),
    "08-study-hoodie": CGPoint(x: 0.51, y: 0.29),
    "09-coffee-tablet": CGPoint(x: 0.43, y: 0.29),
    "10-park-walk": CGPoint(x: 0.47, y: 0.25),
    "11-photography": CGPoint(x: 0.47, y: 0.25),
    "12-weights": CGPoint(x: 0.42, y: 0.32),
    "13-yoga": CGPoint(x: 0.46, y: 0.25),
    "14-headphone-run": CGPoint(x: 0.48, y: 0.25),
    "15-eating": CGPoint(x: 0.50, y: 0.29),
    "16-cinema": CGPoint(x: 0.43, y: 0.30),
    "17-web-browsing": CGPoint(x: 0.50, y: 0.33),
    "18-shopping": CGPoint(x: 0.50, y: 0.24),
    "19-hiking": CGPoint(x: 0.50, y: 0.25),
    "20-swimming": CGPoint(x: 0.49, y: 0.45),
    "21-airport-travel": CGPoint(x: 0.50, y: 0.29),
    "22-driving": CGPoint(x: 0.33, y: 0.30),
    "23-morning-stretch": CGPoint(x: 0.48, y: 0.22),
    "24-making-bed": CGPoint(x: 0.50, y: 0.22),
    "25-skincare": CGPoint(x: 0.48, y: 0.18),
    "26-getting-dressed": CGPoint(x: 0.45, y: 0.24),
    "27-breakfast": CGPoint(x: 0.48, y: 0.20),
    "28-cooking": CGPoint(x: 0.50, y: 0.22),
    "29-dishes": CGPoint(x: 0.49, y: 0.18),
    "30-vacuuming": CGPoint(x: 0.52, y: 0.21),
    "31-organizing-closet": CGPoint(x: 0.44, y: 0.22),
    "32-watering-plants": CGPoint(x: 0.48, y: 0.23),
    "33-grocery-shopping": CGPoint(x: 0.50, y: 0.19),
    "34-subway-commute": CGPoint(x: 0.46, y: 0.20),
    "35-bus-ride": CGPoint(x: 0.42, y: 0.23),
    "36-cycling": CGPoint(x: 0.45, y: 0.30),
    "37-journaling": CGPoint(x: 0.47, y: 0.27),
    "38-listening-music": CGPoint(x: 0.46, y: 0.28),
    "39-piano-practice": CGPoint(x: 0.43, y: 0.28),
    "40-video-call": CGPoint(x: 0.50, y: 0.37),
    "41-pet-walk": CGPoint(x: 0.34, y: 0.23),
    "42-meditation": CGPoint(x: 0.49, y: 0.41),
    "43-sketching": CGPoint(x: 0.47, y: 0.28),
    "44-baking": CGPoint(x: 0.48, y: 0.19),
    "45-board-game": CGPoint(x: 0.55, y: 0.30),
    "46-camping": CGPoint(x: 0.38, y: 0.35),
    "47-fold-laundry": CGPoint(x: 0.48, y: 0.19),
    "48-recycling": CGPoint(x: 0.47, y: 0.20),
    "49-guitar": CGPoint(x: 0.48, y: 0.31),
    "50-nap": CGPoint(x: 0.30, y: 0.45),
    "51-sleeping-in-bed": CGPoint(x: 0.58, y: 0.36),
    "52-reading-cafe": CGPoint(x: 0.46, y: 0.26),
    "53-diary-in-bed": CGPoint(x: 0.38, y: 0.31),
    "54-seaside-trip": CGPoint(x: 0.56, y: 0.26),
    "55-window-magazine": CGPoint(x: 0.55, y: 0.29),
    "56-bookstore": CGPoint(x: 0.50, y: 0.34),
    "breakfast": CGPoint(x: 0.48, y: 0.20),
    "focus": CGPoint(x: 0.42, y: 0.25),
    "read": CGPoint(x: 0.60, y: 0.36),
    "wake": CGPoint(x: 0.48, y: 0.22),
    "walk": CGPoint(x: 0.47, y: 0.25),
  ]

  static func protectedBounds(for imageId: String) -> CGRect {
    if imageId == "23-morning-stretch" || imageId == "wake" {
      // Keep the raised hands as well as the head in the morning stretch.
      return CGRect(x: 0.33, y: 0.01, width: 0.30, height: 0.31)
    }
    if imageId == "45-board-game" {
      return CGRect(x: 0.30, y: 0.20, width: 0.59, height: 0.22)
    }
    let center = faceCenters[imageId] ?? CGPoint(x: 0.5, y: 0.28)
    let radius: CGFloat = 0.09
    return CGRect(x: max(0, center.x - radius), y: max(0, center.y - radius),
                  width: radius * 2, height: radius * 2)
  }

  static func origin(imageSize: CGSize, viewport: CGSize, imageId: String) -> CGPoint {
    let bounds = protectedBounds(for: imageId)
    let scale = max(viewport.width / imageSize.width, viewport.height / imageSize.height)
    let rendered = CGSize(width: imageSize.width * scale, height: imageSize.height * scale)

    func offset(length: CGFloat, visible: CGFloat, headStart: CGFloat, headEnd: CGFloat, placement: CGFloat) -> CGFloat {
      let excess = max(0, length - visible)
      // A little breathing room also keeps hair away from the widget's rounded corners.
      let padding = min(12, visible * 0.08)
      let preferred = (headStart + headEnd) * length / 2 - visible * placement
      let lower = max(0, headEnd * length + padding - visible)
      let upper = min(excess, headStart * length - padding)
      if lower <= upper { return min(upper, max(lower, preferred)) }
      return min(excess, max(0, (headStart + headEnd) * length / 2 - visible / 2))
    }

    return CGPoint(
      x: offset(length: rendered.width, visible: viewport.width, headStart: bounds.minX, headEnd: bounds.maxX, placement: 0.5),
      y: offset(length: rendered.height, visible: viewport.height, headStart: bounds.minY, headEnd: bounds.maxY, placement: 0.36)
    )
  }
}

@available(iOS 17.0, *)
private struct ComicSceneWidgetEntryView: View {
  private func diaryFont(_ size: CGFloat) -> Font {
    _ = ComicWidgetFonts.register
    let fontId = UserDefaults(suiteName: PokitAppGroup.identifier)?.string(forKey: PokitAppGroup.appFontIdKey) ?? "corncorn"
    let name: String
    switch fontId {
    case "hiMelody": name = "HiMelody-Regular"
    case "cafe24ShiningStar": name = "Cafe24Shiningstar OTF"
    case "cafe24Syongsyong": name = "Cafe24SyongsyongOTF"
    default: name = "Ownglyph_corncorn-Rg"
    }
    return .custom(name, size: size, relativeTo: .body)
  }

  @Environment(\.widgetFamily) private var family
  let entry: ComicSceneWidgetEntry

  private var model: ComicSceneWidgetModel { entry.model }
  private var ink: Color { dayPlanWidgetColor(hex: model.pen, fallback: .black) }

  private var isCompactWeather: Bool { family == .systemSmall }

  private func artwork(width: CGFloat, height: CGFloat) -> some View {

    let viewport = CGSize(width: max(1, width), height: max(1, height))
    let sharedImage: UIImage? = {
      guard let file = model.artworkFile, file == (file as NSString).lastPathComponent,
            let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: PokitAppGroup.identifier)
      else { return nil }
      return UIImage(contentsOfFile: container.appendingPathComponent("ComicArtwork").appendingPathComponent(file).path)
    }()
    let artwork = sharedImage
    let sourceSize = artwork?.size ?? CGSize(width: 720, height: 960)
    let scale = max(viewport.width / sourceSize.width, viewport.height / sourceSize.height)
    let origin = ComicSceneWidgetCrop.origin(imageSize: sourceSize, viewport: viewport, imageId: model.imageId)
    return Image(uiImage: artwork ?? UIImage())
      .resizable()
      .frame(width: sourceSize.width * scale, height: sourceSize.height * scale)
      .offset(x: -origin.x, y: -origin.y)
      .frame(width: viewport.width, height: viewport.height, alignment: .topLeading)
      .clipped()
      .accessibilityHidden(true)
  }

  @ViewBuilder
  private func weatherOverlay() -> some View {
    if let weather = model.weather {
      let iconSize: CGFloat = isCompactWeather ? 18 : 22
      let textSize: CGFloat = isCompactWeather ? 13 : 15
      let inset: CGFloat = isCompactWeather ? 8 : 12
      let label = weather.city.isEmpty ? "\(weather.temperature)°" : "\(weather.temperature)° · \(weather.city)"
      HStack(spacing: 6) {
        ComicWeatherMark(color: ink.opacity(0.72), size: iconSize)
        Text(label)
          .font(diaryFont(textSize))
          .foregroundStyle(ink)
          .lineLimit(1)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(weather.description.isEmpty ? label : "\(label), \(weather.description)")
      .padding(inset)
    }
  }

  private var caption: some View {
    HStack(alignment: .firstTextBaseline, spacing: 5) {
      Text(model.title.isEmpty ? String(localized: "widget.comic.name") : model.title)
        .font(diaryFont(17))
        .lineLimit(1).minimumScaleFactor(0.75)
    }
  }

  private func memo(lines: Int) -> some View {
    Text(model.memo)
      .font(diaryFont(12))
      .lineLimit(lines).truncationMode(.tail)
      .frame(maxWidth: .infinity, alignment: .topLeading)
  }

  var body: some View {
    GeometryReader { proxy in
      if model.id.isEmpty {
        VStack(alignment: .leading, spacing: 6) {
          Image(systemName: "photo").resizable().scaledToFit()
            .frame(width: 44, height: 44).clipShape(ContainerRelativeShape())
            .accessibilityHidden(true)
          Text("widget.comic.name").font(diaryFont(17))
          Text("widget.comic.emptyMessage").font(diaryFont(12)).lineLimit(3)
          Spacer(minLength: 0)
        }
        .padding(12)
      } else {
        let imageRatio: CGFloat = family == .systemSmall ? 0.70 : 0.48
        VStack(alignment: .leading, spacing: 0) {
          // The widget's own mask rounds the image at the outer top corners.
          ZStack(alignment: .topTrailing) {
            artwork(width: proxy.size.width, height: proxy.size.height * imageRatio)
            weatherOverlay()
          }
          VStack(alignment: .leading, spacing: 5) {
            caption
            if family == .systemLarge {
              if !model.memo.isEmpty { memo(lines: model.todos.isEmpty ? 5 : 2) }
              if !model.todos.isEmpty {
                Text(PokitWidgetL10n.text(ko: "오늘 할 일", en: "Today's to-dos", ja: "今日のタスク"))
                  .font(diaryFont(11)).opacity(0.65)
                let rowLimit = max(1, min(4, Int((proxy.size.height * (1 - imageRatio) - (model.memo.isEmpty ? 67 : 104)) / 25)))
                ForEach(model.todos.prefix(rowLimit)) { todo in
                  HStack(spacing: 6) {
                    // Exported from the app's ComicCheck, including its paper fill and ink contours.
                    Image(todo.completed ? "comic_check_checked" : "comic_check_unchecked")
                      .resizable().scaledToFit().frame(width: 20, height: 20)
                      .accessibilityHidden(true)
                    Text(todo.text).font(diaryFont(12))
                      .strikethrough(todo.completed).lineLimit(1).truncationMode(.tail)
                      .opacity(todo.completed ? 0.55 : 1)
                    Spacer(minLength: 0)
                  }
                }
                if model.todos.count > rowLimit {
                  Text("… +\(model.todos.count - rowLimit)")
                    .font(diaryFont(10)).opacity(0.6)
                }
              }
            }
            Spacer(minLength: 0)
          }
          .padding(.horizontal, 12)
          .padding(.top, 8)
          .padding(.bottom, 12)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
          .clipped()
        }
      }
    }
    .foregroundStyle(ink)
    .containerBackground(for: .widget) {
      PokitWidgetPaper(face: dayPlanWidgetColor(hex: model.paper, fallback: .white))
        .clipShape(ContainerRelativeShape())
    }
    .widgetURL(PokitAppGroup.WidgetOpenURL.comicDay)
  }
}

private struct CompactCalendarSnapshot: Decodable {
  struct Event: Decodable {
    let id: String
    let date: String
    let title: String
    let time: String?
    let important: Bool
  }
  let design: String
  let presentation: String?
  let focusY: Double?
  let paper: String
  let ink: String
  let accent: String
  let rule: String
  let locale: String
  let events: [Event]

  static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.firstWeekday = 2
    return calendar
  }

  static func key(_ date: Date) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  static func week(_ date: Date) -> [Date] {
    let calendar = self.calendar
    let monday = calendar.dateInterval(of: .weekOfYear, for: date)?.start ?? date
    return (0..<7).compactMap { calendar.date(byAdding: .day, value: $0, to: monday) }
  }
}

private struct CalendarDesignEntry: TimelineEntry {
  let date: Date
  let imageData: Data?
  var compact: CompactCalendarSnapshot?
  var weather: ComicWeatherBadge?
}

private struct CalendarDesignProvider: TimelineProvider {
  func placeholder(in context: Context) -> CalendarDesignEntry { entry(family: context.family) }

  private func entry(family: WidgetFamily) -> CalendarDesignEntry {
    let defaults = UserDefaults(suiteName: PokitAppGroup.identifier)
    let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: PokitAppGroup.identifier)
    if family != .systemLarge {
      let compact = defaults?.string(forKey: PokitAppGroup.compactCalendarKey)
        .flatMap { try? JSONDecoder().decode(CompactCalendarSnapshot.self, from: Data($0.utf8)) }
      let hasArtwork = !(defaults?.string(forKey: PokitAppGroup.compactCalendarKey + ".artwork") ?? "").isEmpty
      let data = hasArtwork ? container.flatMap {
        try? Data(contentsOf: $0.appendingPathComponent(PokitAppGroup.compactCalendarArtwork))
      } : nil
      return CalendarDesignEntry(date: .now, imageData: data, compact: compact,
        weather: compact?.design == "weather" ? loadComicWeatherBadge() : nil)
    }
    var data: Data?
    if let name = defaults?.string(forKey: "pokit.calendar-widget.image.large") ?? defaults?.string(forKey: "pokit.calendar-widget.image"),
       name.hasPrefix("calendar-"), let container {
      data = try? Data(contentsOf: container.appendingPathComponent(name))
    }
    return CalendarDesignEntry(date: .now, imageData: data)
  }

  func getSnapshot(in context: Context, completion: @escaping (CalendarDesignEntry) -> Void) {
    completion(entry(family: context.family))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<CalendarDesignEntry>) -> Void) {
    let current = entry(family: context.family)
    if context.family == .systemLarge {
      // Recover if iOS coalesces an explicit reload while the app is active.
      completion(Timeline(entries: [current], policy: .after(current.date.addingTimeInterval(15 * 60))))
      return
    }
    let calendar = CompactCalendarSnapshot.calendar
    let start = calendar.startOfDay(for: current.date)
    let upcoming = (1...7).compactMap { offset in
      calendar.date(byAdding: .day, value: offset, to: start).map {
        CalendarDesignEntry(date: $0, imageData: current.imageData, compact: current.compact)
      }
    }
    completion(Timeline(entries: [current] + upcoming, policy: .after(current.date.addingTimeInterval(30 * 60))))
  }
}

// Decode at widget resolution so older oversized snapshots cannot exhaust the extension.
private func calendarThumbnail(_ data: Data) -> UIImage? {
  guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
        let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceThumbnailMaxPixelSize: PokitAppGroup.calendarMaxPixelSize,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceShouldCacheImmediately: true
        ] as CFDictionary) else { return nil }
  return UIImage(cgImage: image)
}

@available(iOS 17.0, *)
private struct CompactCalendarWidgetView: View {
  let entry: CalendarDesignEntry
  let weekly: Bool

  private var snapshot: CompactCalendarSnapshot? { entry.compact }
  private var paper: Color { color(snapshot?.paper, fallback: 0xf6f1e8) }
  private var ink: Color { color(snapshot?.ink, fallback: 0x302820) }
  private var rule: Color { color(snapshot?.rule, fallback: 0xd5c7b6) }
  private var accent: Color { color(snapshot?.accent, fallback: 0x996b52) }
  private var locale: Locale { snapshot.map { Locale(identifier: $0.locale) } ?? .current }
  private var todayKey: String { CompactCalendarSnapshot.key(entry.date) }

  private func color(_ hex: String?, fallback: UInt64) -> Color {
    let value = hex.flatMap { UInt64($0.dropFirst(), radix: 16) } ?? fallback
    return Color(red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255, blue: Double(value & 255) / 255)
  }

  private func label(_ english: String, _ korean: String, _ japanese: String, _ chinese: String) -> String {
    switch locale.language.languageCode?.identifier {
    case "ko": return korean
    case "ja": return japanese
    case "zh": return chinese
    default: return english
    }
  }

  private func dayNumber(_ date: Date) -> Int { CompactCalendarSnapshot.calendar.component(.day, from: date) }

  private func monthDay(_ date: Date) -> String {
    date.formatted(.dateTime.month(.defaultDigits).day().locale(locale))
  }

  private func recordedDate(_ event: CompactCalendarSnapshot.Event) -> String {
    let parts = event.date.split(separator: "-")
    guard parts.count == 3, let month = Int(parts[1]), let day = Int(parts[2]) else { return "" }
    return "\(month)/\(day)"
  }

  private var design: String { snapshot?.design ?? "bold" }
  private var presentation: String { snapshot?.presentation ?? (entry.imageData == nil ? "paper" : "scene") }

  private func scene(_ image: UIImage, width: CGFloat, height: CGFloat) -> some View {
    let scale = max(width / image.size.width, height / image.size.height)
    let scaledHeight = image.size.height * scale
    let center = CGFloat(snapshot?.focusY ?? 0.14) * scaledHeight
    let offset = min(max(0, center - height / 2), max(0, scaledHeight - height))
    return Image(uiImage: image).resizable()
      .frame(width: image.size.width * scale, height: scaledHeight)
      .offset(y: -offset)
      .frame(width: width, height: height, alignment: .top)
      .clipped()
      .overlay(alignment: .bottom) {
        LinearGradient(colors: [paper.opacity(0), paper], startPoint: .top, endPoint: .bottom)
          .frame(height: 11)
      }
  }

  @ViewBuilder private func decoration(_ image: UIImage?, size: CGSize, inset: CGFloat) -> some View {
    switch presentation {
    case "scene":
      if let image { scene(image, width: size.width, height: inset + 5) }
    case "clip":
      LinearGradient(colors: [accent.opacity(0.22), paper, paper], startPoint: .top, endPoint: .bottom)
      if let image {
        Image(uiImage: image).resizable().scaledToFit().frame(width: 33, height: 29)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      }
    case "photo":
      Rectangle().strokeBorder(rule, lineWidth: 1).padding(5)
      if let image {
        scene(image, width: size.width, height: inset + 5)
      } else {
        Capsule().fill(accent).frame(width: 20, height: 4).padding(.top, 3)
      }
    default:
      if let image {
        Image(uiImage: image).resizable()
          .frame(width: size.width, height: size.height)
          .overlay {
            LinearGradient(colors: [.clear, paper.opacity(0.60), paper.opacity(0.72)],
                           startPoint: .top, endPoint: .bottom)
          }
      } else {
        RoundedRectangle(cornerRadius: 14).strokeBorder(accent.opacity(0.28), lineWidth: 1).padding(5)
      }
    }
  }

  private func artworkInset(height: CGFloat, hasImage: Bool) -> CGFloat {
    if presentation == "scene" || (presentation == "photo" && hasImage) { return height * 0.245 }
    if presentation == "clip" { return 25 }
    if design == "spiral-plan" { return height * 0.18 + 5 }
    if design == "bold" { return height * 0.16 + 4 }
    return 12
  }

  private func ranked(_ events: [CompactCalendarSnapshot.Event]) -> [CompactCalendarSnapshot.Event] {
    events.enumerated().sorted { lhs, rhs in
      let a = lhs.element, b = rhs.element
      if a.important != b.important { return a.important }
      if (a.date >= todayKey) != (b.date >= todayKey) { return a.date >= todayKey }
      return lhs.offset < rhs.offset
    }.map(\.element)
  }

  @ViewBuilder private var weatherLabel: some View {
    if let weather = entry.weather {
      Label("\(weather.temperature)°", systemImage: "cloud.sun")
        .font(.caption2.weight(.semibold))
        .lineLimit(1)
    }
  }

  private func eventRows(_ events: [CompactCalendarSnapshot.Event], limit: Int, showDate: Bool) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Rectangle().fill(rule).frame(height: 1)
      if events.isEmpty {
        Text(label("No events", "이벤트 없음", "予定なし", "沒有行程"))
          .font(.caption).foregroundStyle(ink.opacity(0.8)).lineLimit(1)
      } else {
        ForEach(Array(events.prefix(limit).enumerated()), id: \.offset) { _, event in
          HStack(spacing: 5) {
            if showDate {
              Text(recordedDate(event)).font(.caption2.monospacedDigit()).foregroundStyle(ink.opacity(0.85))
            }
            if event.important {
              Image(systemName: "star.fill").font(.system(size: 9))
                .foregroundStyle(ink.opacity(0.85))
                .accessibilityLabel(label("Important", "중요", "重要", "重要"))
            }
            Text(event.title).font(.caption).lineLimit(1)
            Spacer(minLength: 0)
            if let time = event.time {
              Text(time).font(.caption2.monospacedDigit())
                .foregroundStyle(ink.opacity(0.85))
            }
          }
        }
        if events.count > limit {
          let count = events.count - limit
          Text(label("+\(count) more", "+\(count)개", "ほか\(count)件", "+\(count)項"))
            .font(.caption2).foregroundStyle(ink.opacity(0.85))
        }
      }
    }
  }

  private var daily: some View {
    VStack(alignment: .leading, spacing: 3) {
      HStack(alignment: .firstTextBaseline, spacing: 5) {
        Text(label("Today", "오늘", "今日", "今天")).font(.caption2.bold())
        Text(entry.date, format: .dateTime.month(.abbreviated).locale(locale)).font(.caption2).lineLimit(1)
        Spacer(minLength: 0)
        weatherLabel
      }
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Text(dayNumber(entry.date), format: .number).font(.system(size: 30, design: .serif)).monospacedDigit()
        Text(entry.date, format: .dateTime.weekday(.abbreviated).locale(locale)).font(.caption)
      }
      .accessibilityElement(children: .combine)
      Spacer(minLength: 2)
      eventRows(ranked((snapshot?.events ?? []).filter { $0.date == todayKey }), limit: 1, showDate: false)
    }
  }

  private var week: some View {
    let days = CompactCalendarSnapshot.week(entry.date)
    let keys = Set(days.map(CompactCalendarSnapshot.key))
    let events = (snapshot?.events ?? []).filter { keys.contains($0.date) }
    var seen = Set<String>()
    let agenda = events.filter { seen.insert($0.id).inserted }
    let marked = Set(events.map(\.date))

    return VStack(alignment: .leading, spacing: 3) {
      HStack(spacing: 6) {
        Text(label("This week", "이번 주", "今週", "本週")).font(.caption.bold()).lineLimit(1)
        weatherLabel
        Spacer(minLength: 0)
        if let first = days.first, let last = days.last {
          Text("\(monthDay(first))–\(monthDay(last))").font(.caption2).lineLimit(1)
        }
      }
      HStack(spacing: 0) {
        ForEach(days, id: \.self) { day in
          let key = CompactCalendarSnapshot.key(day)
          let selected = key == todayKey
          VStack(spacing: 1) {
            Text(day, format: .dateTime.weekday(.abbreviated).locale(locale))
              .font(.caption2).lineLimit(1).minimumScaleFactor(0.75)
            Text(dayNumber(day), format: .number).font(.system(size: 14, design: .serif))
              .frame(width: 21, height: 18)
              .overlay { if selected { Capsule().strokeBorder(accent, lineWidth: 1.5) } }
            Circle().fill(marked.contains(key) ? ink : .clear).frame(width: 3, height: 3).accessibilityHidden(true)
          }
          .frame(maxWidth: .infinity)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(day.formatted(.dateTime.month().day().weekday().locale(locale)))
          .accessibilityAddTraits(selected ? .isSelected : [])
        }
      }
      Spacer(minLength: 0)
      eventRows(ranked(agenda), limit: 2, showDate: true)
    }
  }

  var body: some View {
    GeometryReader { geometry in
      let image = entry.imageData.flatMap(calendarThumbnail)
      let inset = artworkInset(height: geometry.size.height, hasImage: image != nil)
      ZStack(alignment: .top) {
        decoration(image, size: geometry.size, inset: inset).accessibilityHidden(true)
        Group {
          if weekly { week } else { daily }
        }
        .padding(.top, inset)
        .padding(.horizontal, 11)
        .padding(.bottom, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .foregroundStyle(ink)
      }
      .frame(width: geometry.size.width, height: geometry.size.height, alignment: .top)
      .clipped()
    }
    .containerBackground(paper, for: .widget)
  }

}

@available(iOS 17.0, *)
private struct CalendarDesignWidgetView: View {
  let entry: CalendarDesignEntry
  var body: some View {
    ZStack {
      Color(red: 250 / 255, green: 250 / 255, blue: 246 / 255)
      if let data = entry.imageData, let image = calendarThumbnail(data) {
        GeometryReader { geometry in
          Image(uiImage: image).resizable()
            .frame(width: geometry.size.width, height: geometry.size.height)
        }
      } else {
        VStack(spacing: 8) {
          HStack(spacing: 4) {
            Text(entry.date, format: .dateTime.month(.wide).locale(Locale(identifier: "en_US")))
            Text(entry.date, format: .dateTime.year().locale(Locale(identifier: "en_US"))).opacity(0.6)
          }.font(.headline)
          Image(systemName: "calendar").font(.largeTitle)
          Text(verbatim: "Open the calendar in the app").font(.caption2)
        }.foregroundStyle(Color.primary)
      }
    }
    .widgetURL(URL(string: "pokit://comic-day?calendarWidget=1"))
    .containerBackground(Color(red: 250 / 255, green: 250 / 255, blue: 246 / 255), for: .widget)
  }
}

@available(iOS 17.0, *)
private struct CalendarWidgetFamilyView: View {
  @Environment(\.widgetFamily) private var family
  let entry: CalendarDesignEntry

  var body: some View {
    if family == .systemLarge {
      CalendarDesignWidgetView(entry: entry)
    } else {
      CompactCalendarWidgetView(entry: entry, weekly: family == .systemMedium)
        .widgetURL(URL(string: "pokit://comic-day?calendarWidget=1"))
    }
  }
}

@available(iOS 17.0, *)
struct ComicSceneWidget: Widget {
  private let kind = "PokitComicSceneWidget"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: CalendarDesignProvider()) { entry in
      CalendarWidgetFamilyView(entry: entry)
    }
    .configurationDisplayName("My Calendar")
    .description("View dates in your selected calendar design.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}
