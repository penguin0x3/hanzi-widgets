// Part of tools/make_srt.sh.
// Reads every .jpg in a folder with Apple Vision (built into macOS) and prints one JSON line per frame:
// {"f":"000123.jpg","t":[{"s":"text","x":0.5,"y":0.1,"h":0.05,"c":0.9}, ...]}
// x, y: centre of the text box (0..1, y from the bottom); h: box height; c: confidence.
import Foundation
import Vision

let dir = CommandLine.arguments[1]
let files = try FileManager.default.contentsOfDirectory(atPath: dir).filter { $0.hasSuffix(".jpg") }.sorted()
for name in files {
  let url = URL(fileURLWithPath: dir).appendingPathComponent(name)
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.recognitionLanguages = ["zh-Hans", "en-US"]
  req.usesLanguageCorrection = true
  let handler = VNImageRequestHandler(url: url, options: [:])
  try? handler.perform([req])
  var items: [[String: Any]] = []
  for o in req.results ?? [] {
    guard let c = o.topCandidates(1).first else { continue }
    let b = o.boundingBox
    items.append(["s": c.string, "x": Double(b.midX), "y": Double(b.midY), "h": Double(b.height), "c": Double(c.confidence)])
  }
  let data = try JSONSerialization.data(withJSONObject: ["f": name, "t": items])
  print(String(data: data, encoding: .utf8)!)
}
