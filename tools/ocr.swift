import Foundation
import PDFKit
import Vision
import AppKit
// 使い方: swift ocr.swift in.pdf out.txt   画像だけのPDFを日本語OCRしてテキスト化（ページ区切り \f）
let a = CommandLine.arguments
guard a.count == 3, let doc = PDFDocument(url: URL(fileURLWithPath: a[1])) else { exit(1) }
var out = ""
for i in 0..<doc.pageCount {
  guard let page = doc.page(at: i) else { continue }
  let box = page.bounds(for: .mediaBox)
  let scale: CGFloat = 3.0
  let w = Int(box.width * scale), h = Int(box.height * scale)
  let cs = CGColorSpaceCreateDeviceRGB()
  guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { continue }
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.scaleBy(x: scale, y: scale)
  page.draw(with: .mediaBox, to: ctx)
  guard let img = ctx.makeImage() else { continue }
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.recognitionLanguages = ["ja-JP", "en-US"]
  req.usesLanguageCorrection = true
  try? VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
  let obs = (req.results ?? []).sorted { $0.boundingBox.minY > $1.boundingBox.minY }
  // 上から順に。同じ行（y が近い）は左から
  var lines: [(CGFloat, CGFloat, String)] = obs.compactMap { o in o.topCandidates(1).first.map { (o.boundingBox.midY, o.boundingBox.minX, $0.string) } }
  lines.sort { abs($0.0 - $1.0) < 0.006 ? $0.1 < $1.1 : $0.0 > $1.0 }
  out += lines.map { $0.2 }.joined(separator: "\n") + "\n\u{0C}\n"
}
try! out.write(toFile: a[2], atomically: true, encoding: .utf8)
print("\(doc.pageCount) pages, \(out.count) chars")
