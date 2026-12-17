import Foundation
import PDFKit
// 使い方: swift pdftext.swift in.pdf out.txt  （ページ区切りに \f を入れる）
let args = CommandLine.arguments
guard args.count == 3, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else { print("open failed"); exit(1) }
var out = ""
for i in 0..<doc.pageCount { out += (doc.page(at: i)?.string ?? "") + "\n\u{0C}\n" }
try! out.write(toFile: args[2], atomically: true, encoding: .utf8)
print("\(doc.pageCount) pages, \(out.count) chars")
