#if NEST_PREVIEW
import CoreText
import Foundation

/// A standalone, deliberately exported itinerary for stretches without a
/// connection, including trips that outlast a login. Passes remain the
/// original separate PDF, at their original size and resolution.
enum TripPDF {
    private static func date(_ day: String) -> String {
        guard let instant = try? Date(day + "T00:00:00Z", strategy: .iso8601) else { return "Other bookings" }
        return instant.formatted(Date.FormatStyle(timeZone: .gmt).weekday(.wide).month().day().year())
    }

    static func itinerary(_ trip: SavedTrip) throws -> Data {
        let data = NSMutableData()
        var bounds = CGRect(x: 0, y: 0, width: 540, height: 720)
        guard let consumer = CGDataConsumer(data: data),
              let pdf = CGContext(consumer: consumer, mediaBox: &bounds, nil) else { throw SavedTrip.Failure.invalid }
        let green = CGColor(red: 0, green: 0.35, blue: 0.34, alpha: 1)
        let ink = CGColor(gray: 0.12, alpha: 1)
        let margin: CGFloat = 34
        var top: CGFloat = 0
        var page = 0
        func font(_ size: CGFloat, _ bold: Bool) -> CTFont {
            CTFontCreateWithName((bold ? "HelveticaNeue-Bold" : "HelveticaNeue") as CFString, size, nil)
        }
        func styled(_ text: String, size: CGFloat, bold: Bool, color: CGColor) -> NSAttributedString {
            NSAttributedString(string: text, attributes: [
                NSAttributedString.Key(kCTFontAttributeName as String): font(size, bold),
                NSAttributedString.Key(kCTForegroundColorAttributeName as String): color,
            ])
        }
        func line(_ text: String, x: CGFloat, y: CGFloat) {
            pdf.textPosition = CGPoint(x: x, y: y)
            let label = styled(text, size: 11, bold: true, color: green)
            CTLineDraw(CTLineCreateWithAttributedString(label), pdf)
        }
        func newPage() {
            if page != 0 { pdf.endPDFPage() }
            page += 1
            pdf.beginPDFPage(nil)
            pdf.textMatrix = .identity
            top = bounds.height - 64
            line("FAMILY NEST   /   PRIVATE ITINERARY", x: margin, y: top + 25)
            line("Page \(page)", x: bounds.width - 90, y: top + 25)
            pdf.setFillColor(green)
            pdf.fill(CGRect(x: margin, y: top + 12, width: bounds.width - 2 * margin, height: 1))
            line("Check the airline for changes. Keep QR passes and boarding passes separately.", x: margin, y: 22)
        }
        // Core Text supplies an exact UTF-16 continuation point for long
        // notes and scripts without spaces. Never truncate a confirmation.
        func paragraph(_ text: String, size: CGFloat = 14, bold: Bool = false, accent: Bool = false,
                       gap: CGFloat = 6, keep: CGFloat = 0) throws {
            guard !text.isEmpty else { return }
            let value = styled(text, size: size, bold: bold, color: accent ? green : ink)
            let setter = CTFramesetterCreateWithAttributedString(value)
            let width = bounds.width - 2 * margin
            var start = 0
            if top < 52 + size * 1.5 + keep { newPage() }
            while start < value.length {
                try Task.checkCancellation()
                let rect = CGRect(x: margin, y: 46, width: width, height: top - 46)
                let frame = CTFramesetterCreateFrame(setter, CFRange(location: start, length: 0),
                                                     CGPath(rect: rect, transform: nil), nil)
                let length = CTFrameGetVisibleStringRange(frame).length
                guard length > 0 else { throw SavedTrip.Failure.invalid }
                pdf.saveGState()
                CTFrameDraw(frame, pdf)
                pdf.restoreGState()
                start += length
                if start < value.length { newPage() }
                else {
                    var last = CGPoint.zero
                    let count = CFArrayGetCount(CTFrameGetLines(frame))
                    guard count > 0 else { throw SavedTrip.Failure.invalid }
                    CTFrameGetLineOrigins(frame, CFRange(location: count - 1, length: 1), &last)
                    top = rect.minY + last.y - size * 0.35 - gap
                }
            }
        }
        newPage()
        try paragraph(trip.destination, size: 26, bold: true, accent: true)
        let checked = Date(timeIntervalSince1970: trip.syncedAt).formatted(.dateTime.month().day().year().hour().minute().timeZone())
        try paragraph("Family itinerary as of \(checked). Local changes waiting to sync are excluded.", size: 12, gap: 14)
        try paragraph("\(trip.flights.airline)  •  \(trip.flights.confirmation)", size: 17, bold: true, keep: 22)
        try paragraph(trip.flights.passengers.joined(separator: "  ·  "), gap: 16)
        for day in trip.days {
            try paragraph(date(day.id), size: 19, bold: true, accent: true, gap: 10, keep: 55)
            for entry in day.entries {
                switch entry {
                case .flight(let event):
                    let leg = event.leg
                    try paragraph("\(event.journey)  ·  \(leg.flight)  ·  \(leg.from) → \(leg.to)", bold: true, keep: 23)
                    let format = Date.FormatStyle(timeZone: event.zone).hour().minute().timeZone()
                    try paragraph("\(event.isArrival ? "Arrive" : "Depart") \(event.city)  ·  \(event.time.formatted(format))")
                    if let note = leg.note { try paragraph(note) }
                case .plan(let plan):
                    let time = plan.time.isEmpty ? "" : "\(plan.time) \(trip.clock(on: plan.day).label)  ·  "
                    try paragraph(time + plan.title, bold: true, keep: 23)
                    try paragraph([plan.kind, plan.place].filter { !$0.isEmpty }.joined(separator: "  ·  "))
                    if !plan.confirmation.isEmpty { try paragraph("Confirmation: \(plan.confirmation)", bold: true) }
                    try paragraph(plan.notes)
                }
                top -= 8
            }
            top -= 6
        }
        pdf.endPDFPage()
        pdf.closePDF()
        return data as Data
    }
}

#if os(iOS)
import SwiftUI
import UniformTypeIdentifiers

private struct TripFile: FileDocument {
    static let readableContentTypes = [UTType.pdf]
    let bytes: Data

    init(_ bytes: Data) { self.bytes = bytes }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw SavedTrip.Failure.invalid }
        bytes = data
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: bytes) }
}

struct TripDownloads: View {
    let trip: SavedTrip
    let device: String
    @State private var file: TripFile?
    @State private var name = ""
    @State private var exporting = false
    @State private var preparing = false
    @State private var result = ""

    var body: some View {
        Section {
            Text(trip.passes == nil
                 ? "Choose On My \(device) in Files and check the itinerary in airplane mode. No QR passes are attached. Keep your original tickets handy."
                 : "Choose On My \(device) in Files and check both PDFs in airplane mode. These private copies stay after sign-out and won’t update with the trip.")
                .font(.callout)
            Button("Save itinerary PDF", systemImage: "doc.text") {
                result = ""
                preparing = true
            }
            .disabled(preparing)
            if preparing { ProgressView("Preparing itinerary…") }
            if let passes = trip.passes {
                Button("Save QR passes PDF", systemImage: "qrcode") {
                    result = ""
                    name = "Family passes"
                    file = TripFile(passes.pdf)
                    exporting = true
                }
                .disabled(preparing)
            }
            if !result.isEmpty { Text(result).font(.callout).accessibilityAddTraits(.updatesFrequently) }
        } header: {
            Text("Save to Files")
        } footer: {
            Text("The itinerary includes passenger names, booking codes and notes from the last successful sync. It excludes edits waiting to sync. Save airline boarding passes separately.")
        }
        .task(id: preparing) {
            guard preparing else { return }
            defer { preparing = false }
            do {
                let data = try await Self.prepare(trip)
                try Task.checkCancellation()
                name = "Family itinerary"
                file = TripFile(data)
                exporting = true
            } catch {
                if !Task.isCancelled { result = "Couldn’t create this PDF. Try again." }
            }
        }
        .fileExporter(isPresented: $exporting, document: file, contentType: .pdf, defaultFilename: name) { outcome in
            switch outcome {
            case .success: result = "\(name) saved. Open it in Files to check the copy."
            case .failure: result = "Couldn’t save the PDF. Check the destination and try again."
            }
            file = nil
        }
        .onChange(of: exporting) { if !exporting { file = nil } }
    }

    @concurrent private static func prepare(_ trip: SavedTrip) async throws -> Data { try TripPDF.itinerary(trip) }
}
#endif
#endif
