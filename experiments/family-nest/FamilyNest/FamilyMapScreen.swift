#if NEST_PREVIEW
import SwiftUI

struct FamilyMapScreen: View {
    let identity: FamilyIdentity
    let profile: FamilyIdentity.Profile
    let locations: TripLocations
    @State private var text = ""
    @State private var selected: String?
    @State private var confirm = false

    private func send(_ action: [String: Any]) {
        Task { await locations.refresh(identity, profile, action: action) }
    }

    var body: some View {
        List {
            if locations.unavailable {
                Label("Updates unavailable. Pull down to retry.", systemImage: "wifi.slash")
            }
            if let board = locations.board {
                request(board)
                Section {
                    if let chart = locations.chart, !chart.outline.isEmpty {
                        FamilyChart(chart: chart, pins: board.pins, selected: selected,
                                    now: locations.now, offline: locations.unavailable)
                    }
                    if board.pins.isEmpty { Text("No recent pins").foregroundStyle(.secondary) }
                    ForEach(board.pins, id: \.person) { pin in
                        let seconds = max(0, Int(locations.now - pin.at))
                        let stale = seconds >= 45 || locations.unavailable
                        Button {
                            selected = selected == pin.person ? nil : pin.person
                        } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Label(pin.person.capitalized, systemImage: selected == pin.person ? "minus.magnifyingglass" : "plus.magnifyingglass")
                                Text("\(pin.once ? "One pin · " : stale ? "Last seen · " : "")\(seconds)s ago · ±\(pin.accuracy) m")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                    if !locations.locating, board.sharingUntil != nil || board.pins.contains(where: { $0.person == profile.person }) {
                        Button("Remove my pin & stop sharing", role: .destructive) {
                            send(["action": "clear", "as": profile.person])
                        }
                    }
                } header: {
                    Text("Kauaʻi · North up")
                } footer: {
                    Text("Tap a name to zoom. Approximate positions only. Don’t rely on this for emergencies. Roads © OpenStreetMap contributors.")
                }
                Section {
                    ForEach(board.people, id: \.self) { person in
                        let check = board.checkins.first { $0.person == person }
                        VStack(alignment: .leading, spacing: 4) {
                            Text(person.capitalized).font(.headline)
                            Text(check?.message ?? "No check-in").foregroundStyle(.secondary)
                            if let check {
                                Text("Until \(Date(timeIntervalSince1970: check.expires), style: .time)").font(.caption)
                            }
                        }
                    }
                } header: { Text("Check-ins") }
            } else if !locations.unavailable { ProgressView("Checking for requests…") }
            Section {
                if !locations.status.isEmpty { Text(locations.status) }
                if !locations.locating {
                    Button("Share my location for 1 hour", systemImage: "location.circle") { confirm = true }
                        .disabled(locations.board == nil || locations.sending || locations.unavailable)
                }
            } header: {
                Text("Background sharing")
            } footer: {
                Text("While active, iOS can update your approximate pin with the screen locked. Your family server keeps only the latest pin in memory for up to two minutes. Sharing stops at session expiry or when you quit. Location use affects battery life.")
            }
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: 860).frame(maxWidth: .infinity).background(Color.tripPaper)
        .privacySensitive()
        .navigationTitle("Family")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            await locations.loadChart(identity, profile)
            await locations.refresh(identity, profile)
        }
        .refreshable {
            await locations.refresh(identity, profile)
            await locations.loadChart(identity, profile)
        }
        .confirmationDialog("Share with everyone on this trip, including in the background?", isPresented: $confirm, titleVisibility: .visible) {
            Button("Start sharing") { locations.begin(identity, profile) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("For up to one hour around Kauaʻi. This replaces any other sharing session of yours. Stop any time.")
        }
    }

    private func request(_ board: TripLocations.Board) -> some View {
        Section {
            if let round = board.checkRequest {
                let waiting = board.people.filter { name in !round.answers.contains { $0.person == name } }
                Text("\(round.person.capitalized) asked everyone to check in by \(Date(timeIntervalSince1970: round.expires), style: .time).")
                Text(waiting.isEmpty ? "Everyone checked in." : "Waiting for " + waiting.map(\.capitalized).joined(separator: ", "))
                    .font(.subheadline).foregroundStyle(.secondary)
                if locations.pending {
                    TextField("Check-in message (optional)", text: $text)
                    Button(text.isEmpty ? "I’m okay" : "Send check-in") {
                        send(["action": "answer", "id": round.id, "message": text.isEmpty ? "I’m okay" : text])
                    }.disabled(text.utf16.count > 120 || locations.oneTime)
                    if !locations.locating && board.sharingUntil == nil && !board.pins.contains(where: { $0.person == profile.person && !$0.once }) {
                        Button("Send one approximate pin", systemImage: "mappin") {
                            locations.begin(identity, profile, request: round.id)
                        }
                    }
                }
                if round.person == profile.person {
                    Button("Close request") { send(["action": "close", "id": round.id]) }
                }
            }
            if board.checkRequest == nil || (board.checkRequest?.answers.count == board.people.count &&
                                            locations.now >= (board.checkRequest?.sent ?? 0) + 60) {
                Button("Request check-in", systemImage: "person.3") { send(["action": "request"]) }
            }
        } header: {
            Text("Family check-in")
        } footer: {
            Text("Requests post to trip chat and stay open for four hours. Reply by text for an hour or send one pin for two minutes. Neither starts background sharing.")
        }
        .disabled(locations.sending || locations.oneTime || locations.unavailable)
        .onChange(of: board.checkRequest?.id) { text = "" }
    }
}

// Use the private guide's geometry without sending the family's viewport
// or positions to a map provider. The list remains usable without the chart.
private struct FamilyChart: View {
    let chart: TripLocations.Chart
    let pins: [TripLocations.Pin]
    let selected: String?
    let now: Double
    let offline: Bool

    var body: some View {
        Canvas { context, size in
            let focus = pins.first { $0.person == selected }
            let scale = size.width / 500 * (focus == nil ? 1 : 8)
            let cx = focus.map { ($0.lon + 159.88) * 730 } ?? 248
            let cy = focus.map { (22.36 - $0.lat) * 788 } ?? 244
            func project(_ x: Double, _ y: Double) -> CGPoint {
                CGPoint(x: size.width / 2 + (x - cx) * scale, y: size.height / 2 + (y - cy) * scale)
            }
            func path(_ points: [[Double]]) -> Path {
                var line = Path()
                line.addLines(points.filter { $0.count == 2 }.map { project($0[0], $0[1]) })
                return line
            }
            let coast = chart.outline.trimmingCharacters(in: CharacterSet(charactersIn: "MZz"))
                .split(separator: " ").map { $0.split(separator: ",").compactMap { Double($0) } }
            context.fill(path(coast), with: .color(Color(red: 0.7, green: 0.84, blue: 0.6)))
            for road in chart.roads { context.stroke(path(road), with: .color(.black.opacity(0.35)), lineWidth: 1) }
            for (name, x, y) in [("Hanalei", 277.0, 125.0), ("Līhuʻe", 368, 296), ("Waimea", 154, 328)] {
                context.draw(Text(name).font(.caption.bold()).foregroundStyle(.black), at: project(x, y))
            }
            var badges: [CGPoint] = []
            for pin in pins {
                let p = project((pin.lon + 159.88) * 730, (22.36 - pin.lat) * 788)
                guard CGRect(origin: .zero, size: size).contains(p) else { continue }
                let offsets: [(Double, Double)] = [(0, -21), (24, 6), (-24, 6), (0, 30), (30, -21), (-30, -21)]
                let q = offsets.map { CGPoint(x: p.x + $0.0, y: p.y + $0.1) }.first { point in
                    CGRect(origin: .zero, size: size).insetBy(dx: 12, dy: 12).contains(point) &&
                        badges.allSatisfy { hypot($0.x - point.x, $0.y - point.y) > 23 }
                } ?? p
                badges.append(q)
                var line = Path()
                line.addLines([p, q])
                context.stroke(line, with: .color(.white), lineWidth: 2)
                let color: Color = offline || now - pin.at >= 45 ? .gray : .indigo
                for (point, r) in [(p, 4.0), (q, 12.0)] {
                    let dot = Path(ellipseIn: CGRect(x: point.x - r, y: point.y - r, width: r * 2, height: r * 2))
                    context.fill(dot, with: .color(color))
                    context.stroke(dot, with: .color(.white), lineWidth: 1.5)
                }
                context.draw(Text(pin.person.prefix(1).uppercased()).bold().foregroundStyle(.white), at: q)
            }
        }
        .aspectRatio(500 / 370, contentMode: .fit)
        .background(Color.cyan.opacity(0.65), in: RoundedRectangle(cornerRadius: 14))
        .clipped()
        .accessibilityHidden(true)
    }
}
#endif
