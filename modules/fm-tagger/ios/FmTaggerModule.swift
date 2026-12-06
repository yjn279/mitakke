import ExpoModulesCore
import FoundationModels

// Everything that depends on FoundationModels is @available(iOS 26.0, *).
// The topic list and its hints come from JS (`topics`, `guide`); this file holds only the instructions about names.

private let kinds = ["person", "place", "work", "dish", "product", "language_or_tool", "organization", "event", "species", "other"]
private let suppliedLimit = 12
private let textLimit = 300
/// One model call may take this long. Past it the call is cancelled and `tag` throws, so the queue counts a failure and moves on.
private let tagTimeoutSeconds: UInt64 = 60

final class TaggingTimeoutException: Exception {
  override var reason: String { "the model did not answer within \(tagTimeoutSeconds) s" }
}

/// Runs `operation`; if it has not finished after `seconds`, cancels it and throws `TaggingTimeoutException` at once
/// (without waiting for an operation that ignores the cancellation).
private func withTimeout<T>(seconds: UInt64, _ operation: @escaping () async throws -> T) async throws -> T {
  try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<T, Error>) in
    let lock = NSLock()
    var finished = false
    func firstFinish() -> Bool {
      lock.lock()
      defer { lock.unlock() }
      if finished { return false }
      finished = true
      return true
    }
    let work = Task {
      do {
        let value = try await operation()
        if firstFinish() { continuation.resume(returning: value) }
      } catch {
        if firstFinish() { continuation.resume(throwing: error) }
      }
    }
    Task {
      try? await Task.sleep(nanoseconds: seconds * 1_000_000_000)
      if firstFinish() {
        work.cancel()
        continuation.resume(throwing: TaggingTimeoutException())
      }
    }
  }
}

private let rulesJa = """

大分類は、ページが主に扱う分野を1つだけ選ぶ。古い年代の内容でも、人物・作品・演説・風景・科学を紹介するページは歴史にせず、その人物や作品の分野にする。

あわせて、ページが扱う具体的な固有名（人物・場所・作品・料理・製品・プログラミング言語やツール・組織・生き物・出来事）を1〜3個挙げる。
- タイトルが固有名（人物・場所・作品・言語など）ならそれを最初の名前にする。
- 名前は、ページの文章（タイトル・説明・本文）に書かれている語を、一字も変えずにそのままコピーする。翻訳や言い換えをしない。同じものが日本語と英語で併記されているときは、日本語の表記をコピーする（例: 「Shohei Ohtani | 大谷翔平」なら 大谷翔平）。
- 「初心者」「コード」「基本」「方法」のような一般的な語は名前ではない。
"""
private let rulesEn = "You file a saved web page. Choose the single closest broad topic from the allowed list, by what the page is mainly about (the guide below gives what each topic covers). Also list 1-3 concrete proper names (if the title itself is a proper name, list it first) (person, place, work, dish, product, programming language or tool, organization, species, event) that the page is about. Each name must be copied exactly, character for character, from the page text; never translate or paraphrase. When the same thing is written in both Japanese and English in the text, copy the Japanese form (e.g. the title Shohei Ohtani / 大谷翔平 gives 大谷翔平). Generic words are not names.\n\n"
private let rulesNeutral = "You are a librarian filing documents. Pick the one shelf label from the allowed list that best matches the document, and copy 1-3 proper names exactly as written in the document. This is only filing, not advice.\n\n"

@available(iOS 26.0, *)
private func schema(topics: [String]) throws -> GenerationSchema {
  // `Name` is defined once, in `dependencies`; the array refers to it by name.
  let name = DynamicGenerationSchema(name: "Name", description: nil, properties: [
    .init(name: "name", description: "ページの文章にそのまま書かれている固有の名前（30文字以内）。言い換えや翻訳をしない", schema: DynamicGenerationSchema(type: String.self)),
    .init(name: "kind", description: "名前の種類。人物・場所・作品・料理・製品・言語やツール・組織・出来事・生き物のどれでもなければ other", schema: DynamicGenerationSchema(name: "Kind", anyOf: kinds)),
  ])
  let root = DynamicGenerationSchema(name: "Tagged", description: nil, properties: [
    .init(name: "topic", description: "最も近い大分類を1つ", schema: DynamicGenerationSchema(name: "Topic", anyOf: topics)),
    .init(name: "names", description: "ページが扱う具体的な固有名を1〜3個", schema: DynamicGenerationSchema(arrayOf: DynamicGenerationSchema(referenceTo: "Name"), minimumElements: 1, maximumElements: 3)),
  ])
  return try GenerationSchema(root: root, dependencies: [name])
}

@available(iOS 26.0, *)
private func availabilityValue() -> [String: String] {
  switch SystemLanguageModel.default.availability {
  case .available:
    return ["state": "available", "reason": ""]
  case .unavailable(let reason):
    switch reason {
    case .appleIntelligenceNotEnabled: return ["state": "off", "reason": "\(reason)"]
    case .modelNotReady: return ["state": "preparing", "reason": "\(reason)"]
    case .deviceNotEligible: return ["state": "unsupported", "reason": "\(reason)"]
    @unknown default: return ["state": "unsupported", "reason": "\(reason)"]
    }
  @unknown default:
    return ["state": "unsupported", "reason": "unknown availability"]
  }
}

@available(iOS 26.0, *)
private func respond(instructions: String, prompt: String, schema: GenerationSchema) async throws -> GeneratedContent {
  let session = LanguageModelSession(model: SystemLanguageModel.default, instructions: instructions)
  return try await session.respond(to: prompt, schema: schema).content
}

/// One query. A Japanese prompt first; on an unsupported language it retries once in English, and on a refusal once with a neutral filing frame.
@available(iOS 26.0, *)
private func runTagging(title: String, description: String, firstParagraph: String, pageTags: [String], hashtags: [String],
                        topics: [String], guide: String) async throws -> [String: Any] {
  let supplied = Array((pageTags + hashtags).prefix(suppliedLimit))
  let d = String(description.prefix(textLimit)), p = String(firstParagraph.prefix(textLimit))
  var body = "タイトル: \(title)"
  if !d.isEmpty { body += "\n説明: \(d)" }
  if !p.isEmpty && p != d { body += "\n本文冒頭: \(p)" }
  if !supplied.isEmpty { body += "\nページ付属のタグ: " + supplied.joined(separator: "、") }
  let enBody = "Title: \(title)\nDescription: \(d)\n\(p)\nPage tags: \(supplied.joined(separator: ", "))"
  let ja = guide + "\n\n" + rulesJa
  let sch = try schema(topics: topics)
  let enPrompt = "Choose the broad topic and copy the names exactly from the page.\n" + enBody

  func result(_ c: GeneratedContent, retried: Bool) throws -> [String: Any] {
    let names = try c.value([GeneratedContent].self, forProperty: "names").map { n -> [String: String] in
      ["name": try n.value(String.self, forProperty: "name"), "kind": try n.value(String.self, forProperty: "kind")]
    }
    return ["status": "ok", "topic": try c.value(String.self, forProperty: "topic"), "names": names, "retried": retried]
  }
  func isRefusal(_ e: Error) -> Bool {
    if case LanguageModelSession.GenerationError.refusal = e { return true }
    if case LanguageModelSession.GenerationError.guardrailViolation = e { return true }
    return false
  }

  do {
    return try result(try await respond(instructions: ja, prompt: "次のページに大分類と固有名を付けてください。\n\(body)", schema: sch), retried: false)
  } catch LanguageModelSession.GenerationError.unsupportedLanguageOrLocale {
    return try result(try await respond(instructions: rulesEn + guide, prompt: enPrompt, schema: sch), retried: true)
  } catch let e where isRefusal(e) {
    do {
      return try result(try await respond(instructions: rulesNeutral + guide, prompt: enPrompt, schema: sch), retried: true)
    } catch let e2 where isRefusal(e2) {
      return ["status": "refused", "reason": "\(e2)", "retried": true]
    }
  }
}

public class FmTaggerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FmTagger")

    // { state: "available" | "preparing" | "off" | "unsupported", reason }
    AsyncFunction("availability") { () -> [String: String] in
      if #available(iOS 26.0, *) { return availabilityValue() }
      return ["state": "unsupported", "reason": "iOS < 26"]
    }

    // { status: "ok", topic, names: [{ name, kind }], retried } or { status: "refused" | "unavailable" | "timeout" (no answer within 60 s), reason, retried }. Other failures throw.
    AsyncFunction("tag") { (title: String, description: String, firstParagraph: String, pageTags: [String], hashtags: [String],
                            topics: [String], guide: String) async throws -> [String: Any] in
      guard #available(iOS 26.0, *) else {
        return ["status": "unavailable", "reason": "iOS < 26", "retried": false]
      }
      do {
        return try await withTimeout(seconds: tagTimeoutSeconds) {
          try await runTagging(title: title, description: description, firstParagraph: firstParagraph, pageTags: pageTags,
                               hashtags: hashtags, topics: topics, guide: guide)
        }
      } catch let e as TaggingTimeoutException {
        return ["status": "timeout", "reason": e.reason, "retried": false]
      }
    }
  }
}
