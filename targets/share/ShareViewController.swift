import UIKit
import UniformTypeIdentifiers

/// 共有された URL（と共有テキスト）を App Group の inbox に1件1ファイルで書き、触覚で知らせてすぐ閉じる。
/// ホストアプリも本体も開かない。React Native もネットワークも使わない。
///
/// 画面を持たない。ビューコントローラの拡張は、iOS が不透明な土台（系統の背景色）で包んで出し、閉じるときに
/// それが画面ほぼ全体を覆って下へ滑る。この土台は拡張の側から消せないので、画面を持たず、共有シートが
/// そのまま閉じるようにしている。
final class ShareViewController: NSObject, NSExtensionRequestHandling {
    private static let appGroup = "group.com.yjn279.mitakke"

    private var extensionContext: NSExtensionContext?

    private enum ShareError: LocalizedError {
        case noLink
        case appGroupUnavailable
        case unreadableAttachment(Error)
        case timedOut

        var errorDescription: String? {
            switch self {
            case .noLink: return "No http(s) link found in the shared items."
            case .appGroupUnavailable: return "The App Group container is unavailable."
            case .unreadableAttachment(let error): return "Could not read the shared item: \(error.localizedDescription)"
            case .timedOut: return "Reading the shared items took too long."
            }
        }
    }

    private struct Shared {
        let url: URL
        let text: String?
    }

    /// `loadItem` が返らない提供元で固まらないための、受け取り全体の上限。
    private static let receiveTimeout: TimeInterval = 5

    /// 受け取りの結果を1回だけ採用するための印（完了通知と時間切れのどちらか早い方）。
    private final class Once {
        private let lock = NSLock()
        private var taken = false
        func take() -> Bool {
            lock.lock()
            defer { lock.unlock() }
            if taken { return false }
            taken = true
            return true
        }
    }

    private var finished = false

    func beginRequest(with context: NSExtensionContext) {
        extensionContext = context
        Task { @MainActor in
            do {
                let shared = try await receive(within: Self.receiveTimeout)
                try save(shared)
                notify(success: true)
                finish(error: nil)
            } catch {
                notify(success: false)
                finish(error: error)
            }
        }
    }

    // MARK: - 受け取り

    /// `receive()` を seconds 秒で打ち切る。打ち切ったあとに遅れて届いた結果は捨てる。
    private func receive(within seconds: TimeInterval) async throws -> Shared {
        try await withCheckedThrowingContinuation { continuation in
            let once = Once()
            Task { @MainActor in
                do {
                    let shared = try await receive()
                    if once.take() { continuation.resume(returning: shared) }
                } catch {
                    if once.take() { continuation.resume(throwing: error) }
                }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + seconds) {
                if once.take() { continuation.resume(throwing: ShareError.timedOut) }
            }
        }
    }

    private func receive() async throws -> Shared {
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? [])
            .flatMap { $0.attachments ?? [] }

        // URL の提供元をすべて試し、最初の http/https の URL を採る。
        var url: URL?
        var failure: Error?
        for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
            do {
                let item = try await load(provider, type: UTType.url)
                let candidate = (item as? URL) ?? (item as? String).flatMap { URL(string: $0) }
                if let candidate, Self.isWebURL(candidate) {
                    url = candidate
                    break
                }
            } catch {
                failure = failure ?? error
            }
        }

        // テキストの読み込み失敗は、URL が取れていれば致命にしない。
        var text: String?
        if let provider = providers.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) }) {
            do {
                text = try await load(provider, type: UTType.plainText) as? String
            } catch {
                if url == nil { failure = failure ?? error }
            }
        }

        // URL が無ければテキストから最初の http/https の URL を拾う。
        if url == nil, let text {
            url = try Self.firstWebURL(in: text)
        }
        guard let url else { throw failure ?? ShareError.noLink }

        let trimmed = text?.trimmingCharacters(in: .whitespacesAndNewlines)
        let sharedText = (trimmed?.isEmpty == false && trimmed != url.absoluteString) ? trimmed : nil
        return Shared(url: url, text: sharedText)
    }

    private func load(_ provider: NSItemProvider, type: UTType) async throws -> NSSecureCoding? {
        try await withCheckedThrowingContinuation { continuation in
            provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { item, error in
                if let error {
                    continuation.resume(throwing: ShareError.unreadableAttachment(error))
                } else {
                    continuation.resume(returning: item)
                }
            }
        }
    }

    private static func isWebURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return false }
        return url.host?.isEmpty == false
    }

    private static func firstWebURL(in text: String) throws -> URL? {
        let detector = try NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)
        let range = NSRange(text.startIndex..., in: text)
        for match in detector.matches(in: text, options: [], range: range) {
            if let url = match.url, isWebURL(url) { return url }
        }
        return nil
    }

    // MARK: - 保存

    private func save(_ shared: Shared) throws {
        guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroup) else {
            throw ShareError.appGroupUnavailable
        }
        let inbox = container.appendingPathComponent("inbox", isDirectory: true)
        try FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)

        let id = UUID().uuidString.lowercased()
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let entry: [String: Any] = [
            "id": id,
            "url": shared.url.absoluteString,
            "text": shared.text ?? NSNull(),
            "savedAt": formatter.string(from: Date()),
        ]
        let data = try JSONSerialization.data(withJSONObject: entry)
        try data.write(to: inbox.appendingPathComponent("\(id).json"), options: .atomic)
    }

    // MARK: - 表示

    private func notify(success: Bool) {
        UINotificationFeedbackGenerator().notificationOccurred(success ? .success : .error)
    }

    /// 共有を閉じる。`completeRequest` か `cancelRequest` のどちらかを、必ず1回だけ呼ぶ。
    private func finish(error: Error?) {
        guard !finished else { return }
        finished = true
        if let error {
            extensionContext?.cancelRequest(withError: error)
        } else {
            extensionContext?.completeRequest(returningItems: [])
        }
    }
}
