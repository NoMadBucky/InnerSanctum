#if NEST_PREVIEW
import PDFKit
import SwiftUI

extension Color {
    static let tripPaper = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .systemGroupedBackground : UIColor(red: 0.98, green: 0.97, blue: 0.94, alpha: 1)
    })
}

func tripDate(_ day: String, long: Bool = true) -> String {
    guard let date = try? Date(day + "T00:00:00Z", strategy: .iso8601) else { return day }
    let style = Date.FormatStyle(timeZone: .gmt).month(long ? .wide : .abbreviated).day()
    return date.formatted(long ? style.weekday(.wide) : style)
}

struct SyncStatus: View {
    let store: TripStore

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            if let problem = store.storageIssue {
                Label(problem, systemImage: "exclamationmark.triangle").foregroundStyle(.red)
            } else if store.trip == nil {
                Label(store.offline ? "Connect once to open this trip, chat and album." : "Opening the family trip…",
                      systemImage: "suitcase")
            } else if store.trip?.tripID == nil {
                Label("Read-only trip. Chat and edits need the new family service.", systemImage: "lock")
            }
            if store.offline || store.work.queued > 0 || store.storageIssue != nil {
                HStack {
                    if store.offline || store.work.queued > 0 {
                        Label(store.offline ? "Offline" : "Saved here", systemImage: store.offline ? "wifi.slash" : "checkmark.circle")
                            .fontWeight(.semibold)
                    }
                    if store.work.queued > 0 { Text("· \(store.work.queued) waiting to sync") }
                    Spacer()
                    if store.syncing {
                        ProgressView().controlSize(.small).accessibilityLabel("Syncing")
                    } else if store.reachable {
                        Button("Retry") { store.retry() }
                            .buttonStyle(.borderless).foregroundStyle(Color.nest).fontWeight(.semibold)
                    }
                }
                if store.offline && store.writable { Text("Leave the app open when you reconnect to sync your changes.") }
            }
        }
        .font(.footnote)
        .foregroundStyle(Color(uiColor: .secondaryLabel))
    }
}

struct TripScreen: View {
    let store: TripStore
    @State private var editing: PlanDraft?
    @State private var selectedDay: String?
    @State private var highlight: String?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        Group {
            if let trip = store.trip {
                TimelineView(.periodic(from: .now, by: 60)) { context in
                    content(trip, now: context.date)
                }
            } else if store.offline {
                ContentUnavailableView {
                    Label("Trip unavailable", systemImage: "wifi.slash")
                } description: {
                    Text("Connect once to save your itinerary and passes on this \(nestDeviceName).")
                } actions: {
                    Button("Try again") { store.requestSync(full: true) }.buttonStyle(.bordered)
                }
            } else {
                ProgressView("Opening trip…")
            }
        }
        .background(Color.tripPaper)
        .navigationTitle("Family Nest")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: TravelRoute.self) { $0.destination(.live(store)) }
        .privacySensitive()
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button("Refresh trip", systemImage: "arrow.clockwise") { store.requestSync(full: true) }
                    .keyboardShortcut("r")
                    .disabled(!store.reachable || store.syncing)
            }
            if store.writable {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Add plan", systemImage: "plus") {
                        guard let trip = store.trip else { return }
                        let day = selectedDay.flatMap { $0.isEmpty ? nil : $0 } ?? trip.travelDay(.now)
                        editing = PlanDraft(day: day)
                    }
                    .accessibilityIdentifier("add-plan")
                    .keyboardShortcut("n")
                }
            }
        }
        .sheet(item: $editing) { draft in
            if let trip = store.trip {
                TripEditor(store: store, trip: trip, draft: draft) { day in
                    highlight = nil
                    if selectedDay != "" { selectedDay = day }
                }
            }
        }
    }

    private func content(_ trip: SavedTrip, now: Date) -> some View {
        let day = selectedDay.flatMap { $0.isEmpty || trip.dates.contains($0) ? $0 : nil } ?? trip.travelDay(now)
        let excluded = Set(store.work.edits.filter { $0.deleting && !$0.review }.map(\.plan.id))
        let next = SavedTrip.next(in: store.days, now: now, excluding: excluded)
        return GeometryReader { bounds in
            let layout = TripLayout(width: bounds.size.width, text: textSize)
            ScrollViewReader { proxy in
                // Keep the next event and documents in reach while scrolling
                // a long day. Narrow iPad windows use the single list.
                HStack(alignment: .top, spacing: 0) {
                    if layout.wide {
                        List { overview(trip, now: now, next: next, wide: true, proxy: proxy) }
                            .frame(width: layout.column)
                            .accessibilityIdentifier("trip-overview")
                    }
                    List {
                        if !layout.wide { overview(trip, now: now, next: next, wide: false, proxy: proxy) }
                        itinerary(trip, day: day, wide: layout.wide)
                    }
                    .accessibilityIdentifier("trip-itinerary")
                }
                .frame(maxWidth: 1360).frame(maxWidth: .infinity)
                .scrollContentBackground(.hidden)
                .contentMargins(.top, 10, for: .scrollContent)
                .contentMargins(.horizontal, layout.wide ? 14 : 18, for: .scrollContent)
                .listSectionSpacing(16)
                .refreshable { await store.refresh() }
            }
        }
    }

    @ViewBuilder private func overview(_ trip: SavedTrip, now: Date, next: SavedTrip.Next?, wide: Bool,
                                       proxy: ScrollViewProxy) -> some View {
        Section {
            TripHeader(trip: trip, next: next, wide: wide) {
                guard let next else { return }
                selectedDay = next.day
                let target = "\(next.day)/\(next.index)"
                highlight = target
                Task { @MainActor in
                    await Task.yield()
                    withAnimation(reduceMotion ? nil : .easeInOut) { proxy.scrollTo(target, anchor: .center) }
                }
            }
            .listRowInsets(EdgeInsets())
            TripDocuments(source: .live(store))
        } footer: {
            VStack(alignment: .leading, spacing: 5) {
                SyncStatus(store: store)
                if store.work.sends.contains(where: \.review) {
                    Label("Open Chat to review an unsent message.", systemImage: "exclamationmark.bubble")
                }
                if store.work.media.contains(where: { $0.state == .failed }) {
                    Label("Open Album to review a failed upload.", systemImage: "exclamationmark.triangle")
                }
                if store.cached, !store.offline, store.work.queued == 0, store.storageIssue == nil, !store.documentsPending {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: "checkmark.circle.fill").accessibilityHidden(true)
                        Text("Itinerary saved on this \(nestDeviceName)")
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .foregroundStyle(Color.nest)
                }
                if let checked = store.checked {
                    Text("Last checked \(checked.formatted(.dateTime.month().day().hour().minute().timeZone()))")
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                let end = Date(timeIntervalSince1970: trip.expires)
                Text("Sign in again by \(end.formatted(.dateTime.month().day().hour().minute().timeZone()))")
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if end.timeIntervalSince(now) < 3600 {
                    Label("Less than an hour left. Save your trip PDFs before losing access.", systemImage: "clock.badge.exclamationmark")
                        .fontWeight(.semibold).foregroundStyle(.primary)
                }
            }
            .font(.footnote)
            .foregroundStyle(Color(uiColor: .secondaryLabel))
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        let review = store.work.edits.filter(\.review)
        if !review.isEmpty {
            Section("Needs review") {
                ForEach(review) { edit in
                    Button { editPlan(edit.plan, queued: edit) } label: {
                        Label(edit.plan.title, systemImage: "exclamationmark.bubble")
                    }
                }
            }
        }
    }

    @ViewBuilder private func itinerary(_ trip: SavedTrip, day: String, wide: Bool) -> some View {
        Section {
            VStack(alignment: .leading, spacing: 14) {
                if wide {
                    Text("Itinerary").font(.system(.title, design: .serif, weight: .bold))
                        .padding(.leading, 12).padding(.top, 6)
                }
                DayStrip(trip: trip, selection: day) { value in
                    highlight = nil
                    selectedDay = value
                }
            }
            .listRowInsets(EdgeInsets())
            .listRowBackground(Color.clear)
        }
        let days = store.days.filter { day.isEmpty || $0.id == day }
        if days.isEmpty {
            Section(tripDate(day)) {
                Text("No plans yet.").foregroundStyle(.secondary)
                if store.writable {
                    Button("Add a plan", systemImage: "plus") { editing = PlanDraft(day: day) }
                }
            }
        }
        TripRows(trip: trip, days: days, store: store, highlight: highlight, edit: editPlan)
        if !day.isEmpty && store.days.contains(where: { $0.id.isEmpty }) {
            Button("See undated bookings", systemImage: "calendar.badge.questionmark") { selectedDay = "" }
        }
    }

    private func editPlan(_ plan: SavedTrip.Plan, queued: TripWork.Edit?) {
        let original = queued?.plan ?? plan
        let current = store.trip?.plans.first { $0.id == original.id }
        editing = PlanDraft(plan: original, queued: queued, current: current)
    }
}

private struct TripHeader: View {
    let trip: SavedTrip
    let next: SavedTrip.Next?
    let wide: Bool
    let jump: () -> Void
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: trip.destination)
                    .font(.system(.largeTitle, design: .serif, weight: .bold))
                Text(verbatim: "\(tripDate(trip.start, long: false)) – \(tripDate(trip.through, long: false))")
                    .font(.subheadline.weight(.semibold))
            }
            .foregroundStyle(Color(red: 0.055, green: 0.23, blue: 0.22))
            .frame(maxWidth: .infinity, minHeight: 86, alignment: .leading)
            .padding(.horizontal, 20).padding(.vertical, 12)
            .background {
                let mist = Color(red: 0.84, green: 0.94, blue: 0.89)
                Image("Coast").resizable().accessibilityHidden(true)
                    .overlay(LinearGradient(stops: [.init(color: mist, location: 0.12),
                                                    .init(color: mist.opacity(0.88), location: textSize.isAccessibilitySize ? 0.64 : 0.35),
                                                    .init(color: .clear, location: textSize.isAccessibilitySize ? 0.94 : 0.65)],
                                            startPoint: .leading, endPoint: .trailing))
            }
            if let next {
                Button(action: jump) {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("UP NEXT").font(.caption.bold()).tracking(1.4).foregroundStyle(Color.nest)
                                .fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            switch next.entry {
                            case .flight(let event):
                                let leg = event.leg
                                Text(verbatim: "\(leg.flight) · \(leg.from) → \(leg.to)").font(.headline)
                                let format = Date.FormatStyle(timeZone: event.zone).month().day().hour().minute().timeZone()
                                Text(verbatim: "\(event.isArrival ? "Arrive" : "Depart") \(event.city) · \(next.at.formatted(format))")
                                    .font(.subheadline).foregroundStyle(.secondary)
                            case .plan(let plan):
                                Text(verbatim: plan.title).font(.headline)
                                Text(verbatim: "\(tripDate(plan.day, long: false)) · \(plan.time) · \(trip.clock(on: plan.day).label)")
                                    .font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Image(systemName: wide ? "arrow.right.circle.fill" : "arrow.down.circle.fill")
                            .font(.title2).foregroundStyle(Color.nest)
                    }
                    .padding(.horizontal, 20).padding(.vertical, 16).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("up-next")
            }
        }
    }
}

private struct DayStrip: View {
    let trip: SavedTrip
    let selection: String
    let select: (String) -> Void

    var body: some View {
        ScrollViewReader { reader in
            ScrollView(.horizontal) {
                HStack(spacing: 7) {
                    ForEach([""] + trip.dates, id: \.self) { day in
                        let active = day == selection
                        Button {
                            select(day)
                        } label: {
                            Text(day.isEmpty ? "All days" : tripDate(day, long: false))
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 14).frame(minHeight: 44)
                                .foregroundStyle(active ? Color(uiColor: .systemBackground) : .primary)
                                .background(active ? Color.nest : Color(uiColor: .secondarySystemGroupedBackground), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(day.isEmpty ? "All days" : tripDate(day))
                        .accessibilityAddTraits(active ? .isSelected : [])
                        .id(day)
                    }
                }
            }
            .scrollIndicators(.hidden)
            .onChange(of: selection, initial: true) { _, day in reader.scrollTo(day) }
        }
    }
}

// A navigation destination can remain on screen for several refreshes.
// Keep an open QR viewer and the export buttons on the current snapshot.
private enum DocumentSource {
    case live(TripStore)
    case saved(SavedTrip)

    @MainActor var trip: SavedTrip? {
        switch self {
        case .live(let store): store.trip
        case .saved(let value): value
        }
    }

    @MainActor var cached: Bool {
        if case .live(let store) = self { return store.cached }
        return true
    }

    @MainActor @ViewBuilder var warning: some View {
        if case .live(let store) = self, store.documentsPending {
            Label("Travel details changed. Refresh before relying on this saved copy.",
                  systemImage: "exclamationmark.triangle.fill")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.primary, .orange)
                .accessibilityIdentifier("older-travel-copy")
        }
    }
}

// Keep navigation above the adaptive columns so resizing the window
// can't dismiss an open ticket or reset the current pass.
private enum TravelRoute: Hashable {
    case passes, details
    @MainActor @ViewBuilder func destination(_ source: DocumentSource) -> some View {
        switch self {
        case .passes: PassPages(source: source)
        case .details: TravelDocuments(source: source)
        }
    }
}

private struct TripDocuments: View {
    let source: DocumentSource

    // Align every line with the text when the label wraps at larger sizes.
    private func row(_ title: String, icon: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Image(systemName: icon).frame(minWidth: 24).accessibilityHidden(true)
            Text(title).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    var body: some View {
        source.warning
        if source.trip?.passes != nil {
            NavigationLink(value: TravelRoute.passes) {
                row(source.cached ? "QR passes saved on this \(nestDeviceName)" : "Show QR passes", icon: "qrcode")
                    .font(.subheadline.bold()).foregroundStyle(Color.nest)
            }
            .accessibilityIdentifier("qr-passes")
        } else {
            Label("No QR passes attached", systemImage: "qrcode").font(.subheadline).foregroundStyle(.secondary)
        }
        NavigationLink(value: TravelRoute.details) {
            row("Flight details & trip PDFs", icon: "airplane")
                .font(.subheadline.weight(.semibold))
        }
        .accessibilityIdentifier("trip-pdfs")
    }
}

private struct TravelDocuments: View {
    let source: DocumentSource

    var body: some View {
        List {
            if let trip = source.trip {
                source.warning
                Section("Flight confirmation") {
                    Text(verbatim: trip.flights.airline)
                    Text(verbatim: trip.flights.confirmation).font(.body.monospaced().bold()).textSelection(.enabled)
                    ForEach(Array(trip.flights.passengers.enumerated()), id: \.offset) { _, name in Text(verbatim: name) }
                }
                TripDownloads(trip: trip, device: nestDeviceName)
            }
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: 820).frame(maxWidth: .infinity).background(Color.tripPaper)
        .navigationTitle("Travel documents").navigationBarTitleDisplayMode(.inline)
        .privacySensitive()
    }
}

// Compatibility for snapshots from the previous read-only preview.
struct OfflineTripScreen: View {
    let trip: SavedTrip
    let retry: () -> Void
    let signOut: () -> Void

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Offline · Saved copy", systemImage: "wifi.slash")
                    Text("Saved until \(Date(timeIntervalSince1970: trip.expires).formatted())")
                    Button("Reconnect", action: retry)
                    TripDocuments(source: .saved(trip))
                }
                TripRows(trip: trip, days: trip.days)
                Button("Sign out and remove copy", role: .destructive, action: signOut)
            }
            .navigationTitle(trip.destination)
            .navigationDestination(for: TravelRoute.self) { $0.destination(.saved(trip)) }
            .privacySensitive()
        }
    }
}

private struct TripRows: View {
    let trip: SavedTrip
    let days: [SavedTrip.Day]
    var store: TripStore?
    var highlight: String?
    var edit: ((SavedTrip.Plan, TripWork.Edit?) -> Void)?

    var body: some View {
        ForEach(days) { day in
            Section(day.id.isEmpty ? "Other bookings" : tripDate(day.id)) {
                ForEach(Array(day.entries.enumerated()), id: \.offset) { index, entry in
                    let row = "\(day.id)/\(index)"
                    Group {
                        switch entry {
                        case .plan(let plan): planRow(plan)
                        case .flight(let event): flightRow(event)
                        }
                    }
                    .id(row)
                    .listRowBackground(highlight == row ? Color.nest.opacity(0.12) : Color(uiColor: .secondarySystemGroupedBackground))
                }
            }
        }
    }

    private func planRow(_ plan: SavedTrip.Plan) -> some View {
        let pending = store?.pending(for: plan)
        return VStack(alignment: .leading, spacing: 7) {
            HStack(alignment: .firstTextBaseline) {
                Text(verbatim: plan.title).font(.headline)
                Spacer()
                if let edit, store?.writable == true {
                    Button { edit(plan, pending) } label: {
                        Text(pending?.review == true ? "Review" : "Edit")
                            .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.borderless).font(.subheadline.weight(.semibold))
                    .accessibilityLabel(pending?.review == true ? "Review \(plan.title)" : "Edit \(plan.title)")
                    .accessibilityIdentifier("edit-plan-\(plan.id)")
                }
            }
            if let pending {
                Text(pending.review ? "Needs review" : pending.deleting ? "Waiting to delete" : "Saved here · Waiting to sync")
                    .font(.caption.bold()).foregroundStyle(.secondary)
            }
            if !plan.time.isEmpty {
                Text(verbatim: "\(plan.time) · \(trip.clock(on: plan.day).label) local time")
                    .font(.subheadline.bold()).foregroundStyle(Color.nest)
            }
            if plan.kind == "Pending" { Text("Details pending").foregroundStyle(.secondary) }
            if !plan.place.isEmpty { Text(verbatim: plan.place).textSelection(.enabled) }
            if !plan.confirmation.isEmpty {
                Text(verbatim: plan.confirmation).font(.body.monospaced().bold()).textSelection(.enabled)
            }
            if !plan.notes.isEmpty { Text(verbatim: plan.notes).font(.subheadline).textSelection(.enabled) }
        }
        .padding(.vertical, 5)
    }

    private func flightRow(_ event: SavedTrip.FlightEvent) -> some View {
        let leg = event.leg
        let style = Date.FormatStyle(timeZone: event.zone).month().day().hour().minute().timeZone()
        return VStack(alignment: .leading, spacing: 7) {
            Label("\(event.journey) · \(event.isArrival ? "Arrival" : "Departure")",
                  systemImage: event.isArrival ? "airplane.arrival" : "airplane.departure").font(.headline)
            Text(verbatim: "\(leg.flight) · \(leg.from) → \(leg.to)").font(.subheadline.bold()).foregroundStyle(Color.nest)
            Text(verbatim: "\(event.city) local time · \(event.time.formatted(style))")
            if let note = leg.note { Text(verbatim: note).font(.subheadline) }
        }
        .padding(.vertical, 5)
    }
}

private struct PassPages: View {
    let source: DocumentSource
    @State private var document: PDFDocument?
    @State private var index = 0

    var body: some View {
        VStack(spacing: 0) {
            source.warning.padding(.horizontal)
            if source.trip?.passes == nil {
                ContentUnavailableView("No QR passes attached", systemImage: "qrcode",
                                       description: Text("Check the latest reservation with your family."))
            } else if let document {
                PassPage(document: document, index: index)
                HStack {
                    Button("Previous pass", systemImage: "chevron.left") { index = max(0, index - 1) }
                        .keyboardShortcut(.leftArrow, modifiers: [])
                        .disabled(index == 0)
                    Spacer()
                    VStack {
                        if let outline = document.outlineRoot, outline.numberOfChildren == document.pageCount,
                           let label = outline.child(at: index)?.label {
                            Text(verbatim: label).font(.headline)
                        }
                        Text("Pass \(index + 1) of \(document.pageCount)").font(.subheadline.monospacedDigit())
                    }
                    .multilineTextAlignment(.center)
                    Spacer()
                    Button("Next pass", systemImage: "chevron.right") { index = min(document.pageCount - 1, index + 1) }
                        .keyboardShortcut(.rightArrow, modifiers: [])
                        .disabled(index + 1 == document.pageCount)
                }
                .labelStyle(.iconOnly)
                .buttonStyle(.bordered)
                .controlSize(.large)
                .frame(maxWidth: 660)
                .padding()
            }
        }
        .navigationTitle("QR passes")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .privacySensitive()
        .onChange(of: source.trip?.passes?.pdf, initial: true) { _, data in
            index = 0
            document = data.flatMap { PDFDocument(data: $0) }
        }
    }
}

private struct PassPage: UIViewRepresentable {
    let document: PDFDocument
    let index: Int

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.displayMode = .singlePage
        view.autoScales = true
        return view
    }
    func updateUIView(_ view: PDFView, context: Context) {
        if view.document !== document { view.document = document }
        guard let page = document.page(at: index), view.currentPage !== page else { return }
        view.go(to: page)
        view.autoScales = true
    }
}
#endif
