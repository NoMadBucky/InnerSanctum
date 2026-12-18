import Foundation

/// Google's private iCal address is a read credential. Never pass it to the
/// family service, follow a redirect, or include the URL in a displayed error.
struct CalendarFeed: Sendable {
    let url: URL

    init?(_ address: String) {
        let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.utf8.count <= 2048,
              text.range(of: #"^https://calendar\.google\.com/calendar/ical/[A-Za-z0-9_.%+@-]+/private-[a-f0-9]{32}/basic\.ics$"#,
                         options: .regularExpression) != nil,
              let url = URL(string: text, encodingInvalidCharacters: false),
              url.pathComponents.count == 6,
              !url.pathComponents[3].contains("/"), ![".", ".."].contains(url.pathComponents[3]) else { return nil }
        self.url = url
    }

    func read() async throws -> Agenda {
        let (data, response) = try await PrivateHTTP.session.data(from: url)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw GoogleCalendar.Problem.calendar }
        return try Self.parse(data)
    }

    struct Agenda: Codable, Sendable {
        var events: [AgendaEvent] = []
        var incomplete = false

        // Export only the displayed agenda. Google UIDs can contain addresses.
        func forFamily() -> Self {
            Self(events: events.enumerated().map { index, event in
                AgendaEvent(id: String(index), title: event.title, start: event.start,
                            end: event.end, allDay: event.allDay)
            }, incomplete: incomplete)
        }
    }

    // Google's export uses IANA time zones, UTC instants and floating all-day
    // dates. Limit recurrence expansion to the displayed window, including
    // overlapping events. Exceptions can precede or follow the master.
    static func parse(_ data: Data, now: Date = .now) throws -> Agenda {
        guard data.count <= 24_000_000, let contents = String(data: data, encoding: .utf8),
              contents.hasPrefix("BEGIN:VCALENDAR"), contents.contains("END:VCALENDAR") else {
            throw GoogleCalendar.Problem.invalidResponse
        }
        let today = Calendar.current.startOfDay(for: now)
        let limit = Calendar.current.date(byAdding: .day, value: 30, to: today)!
        var agenda = Agenda()
        var overridden: [String: Set<Date>] = [:]
        var entries: [Entry] = []
        var entry: Entry?
        var alarm = false
        let unfolded = contents.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\n ", with: "").replacingOccurrences(of: "\n\t", with: "")
        for line in unfolded.split(separator: "\n") {
            switch line {
            case "BEGIN:VEVENT":
                entry = Entry()
                alarm = false
            case "BEGIN:VALARM": alarm = true
            case "END:VALARM": alarm = false
            case "END:VEVENT":
                guard let current = entry, !current.uid.isEmpty else { throw GoogleCalendar.Problem.invalidResponse }
                entry = nil
                if let original = current.original {
                    overridden[current.uid, default: []].insert(original.date)
                }
                if current.cancelled { continue }
                if current.invalid || current.start == nil {
                    agenda.incomplete = true
                } else if current.rule != nil || (current.end?.date ?? current.start!.date) >= today ||
                            !current.extra.isEmpty {
                    entries.append(current)
                }
            default:
                if entry != nil, !alarm { entry?.add(line) }
            }
        }
        guard entry == nil else { throw GoogleCalendar.Problem.invalidResponse }
        var ids = Set<String>()
        for event in entries {
            try Task.checkCancellation()
            guard let start = event.start, start.date < limit || !event.extra.isEmpty else { continue }
            let calendar = start.calendar
            let days = event.end.map { calendar.dateComponents([.day], from: start.date, to: $0.date).day ?? 1 } ?? 1
            let duration = event.end?.date.timeIntervalSince(start.date) ?? 0
            guard duration >= 0, event.end == nil || event.end?.allDay == start.allDay else {
                agenda.incomplete = true
                continue
            }
            var starts = event.extra
            starts.insert(start.date)
            if let rule = event.rule {
                do {
                    let (recurrence, until) = try start.recurrence(rule)
                    let lower = start.allDay ? calendar.date(byAdding: .day, value: -days, to: today)! :
                        today.addingTimeInterval(-duration)
                    if (until ?? .distantFuture) >= lower, start.date < limit {
                        starts.formUnion(recurrence.recurrences(of: start.date, in: lower..<limit))
                    }
                } catch {
                    agenda.incomplete = true
                }
            }
            starts.subtract(event.excluded)
            if event.original == nil, let moved = overridden[event.uid] { starts.subtract(moved) }
            for date in starts where date < limit {
                let end = start.allDay ? calendar.date(byAdding: .day, value: max(days, 1), to: date)! :
                    date.addingTimeInterval(duration)
                guard end > today || date >= today else { continue }
                let key = (event.original?.date ?? date).timeIntervalSinceReferenceDate
                let id = "\(event.uid)/\(key)"
                guard ids.insert(id).inserted else { continue }
                agenda.events.append(.init(id: id, title: event.title.isEmpty ? "Busy" : event.title,
                                           start: date, end: end, allDay: start.allDay))
            }
        }
        agenda.events.sort { ($0.start, $0.title) < ($1.start, $1.title) }
        return agenda
    }

    private struct Entry {
        var uid = ""
        var title = ""
        var start: Moment?
        var end: Moment?
        var original: Moment?
        var rule: String?
        var cancelled = false
        var invalid = false
        var excluded = Set<Date>()
        var extra = Set<Date>()

        mutating func add(_ line: Substring) {
            guard let colon = line.firstIndex(of: ":") else { return }
            let header = line[..<colon].split(separator: ";")
            let value = line[line.index(after: colon)...]
            func moment(_ text: Substring) throws -> Moment {
                var zone = TimeZone.current
                if let tz = header.first(where: { $0.hasPrefix("TZID=") }) {
                    let id = String(tz.dropFirst(5)).trimmingCharacters(in: CharacterSet(charactersIn: "\""))
                    guard let known = TimeZone(identifier: id) else { throw GoogleCalendar.Problem.invalidResponse }
                    zone = known
                }
                return try Moment(text, zone: zone)
            }
            do {
                switch header.first {
                case "UID": uid = String(value)
                case "SUMMARY":
                    var escaped = false
                    for character in value {
                        if escaped {
                            title.append(character == "n" || character == "N" ? "\n" : character)
                            escaped = false
                        } else if character == "\\" { escaped = true }
                        else { title.append(character) }
                    }
                case "STATUS": cancelled = value == "CANCELLED"
                case "DTSTART": start = try moment(value)
                case "DTEND": end = try moment(value)
                case "RECURRENCE-ID": original = try moment(value)
                case "RRULE": rule = String(value)
                case "EXDATE", "RDATE":
                    for item in value.split(separator: ",") {
                        let date = try moment(item).date
                        if header.first == "EXDATE" { excluded.insert(date) } else { extra.insert(date) }
                    }
                case "DURATION", "EXRULE": invalid = true
                default: break
                }
            } catch { invalid = true }
        }
    }

    private struct Moment {
        let date: Date
        let allDay: Bool
        let calendar: Calendar

        init(_ text: Substring, zone: TimeZone) throws {
            let bytes = Array(text.utf8)
            let utc = bytes.last == 90
            let day = bytes.count == 8
            guard day || (bytes.count == (utc ? 16 : 15) && bytes[8] == 84) else {
                throw GoogleCalendar.Problem.invalidResponse
            }
            func number(_ range: Range<Int>) throws -> Int {
                try bytes[range].reduce(0) {
                    guard (48...57).contains($1) else { throw GoogleCalendar.Problem.invalidResponse }
                    return $0 * 10 + Int($1 - 48)
                }
            }
            var cal = Calendar(identifier: .gregorian)
            cal.timeZone = day ? .current : (utc ? .gmt : zone)
            var parts = try DateComponents(year: number(0..<4), month: number(4..<6), day: number(6..<8))
            if !day {
                parts.hour = try number(9..<11)
                parts.minute = try number(11..<13)
                parts.second = try number(13..<15)
            }
            guard parts.isValidDate(in: cal), let instant = cal.date(from: parts) else {
                throw GoogleCalendar.Problem.invalidResponse
            }
            date = instant
            allDay = day
            calendar = cal
        }

        func recurrence(_ text: String) throws -> (Calendar.RecurrenceRule, Date?) {
            typealias Rule = Calendar.RecurrenceRule
            let bad = GoogleCalendar.Problem.invalidResponse
            var fields: [Substring: Substring] = [:]
            for part in text.split(separator: ";") {
                let pair = part.split(separator: "=", maxSplits: 1)
                guard pair.count == 2, fields.updateValue(pair[1], forKey: pair[0]) == nil else { throw bad }
            }
            let weekdays: [Locale.Weekday] = [.sunday, .monday, .tuesday, .wednesday, .thursday, .friday, .saturday]
            let codes: [Substring] = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]
            var cal = calendar
            guard let first = codes.firstIndex(of: fields.removeValue(forKey: "WKST") ?? "MO"),
                  let interval = Int(fields.removeValue(forKey: "INTERVAL") ?? "1"), (1...1000).contains(interval)
            else { throw bad }
            cal.firstWeekday = first + 1
            let frequency: Rule.Frequency
            switch fields.removeValue(forKey: "FREQ") {
            case "DAILY": frequency = .daily
            case "WEEKLY": frequency = .weekly
            case "MONTHLY": frequency = .monthly
            case "YEARLY": frequency = .yearly
            default: throw bad
            }
            var rule = Rule(calendar: cal, frequency: frequency, interval: interval)
            let until = try fields.removeValue(forKey: "UNTIL").map { try Moment($0, zone: cal.timeZone).date }
            if let until {
                rule.end = .afterDate(until)
            } else if let count = fields.removeValue(forKey: "COUNT") {
                guard let n = Int(count), (1...1_000_000).contains(n) else { throw bad }
                rule.end = .afterOccurrences(n)
            }
            func numbers(_ key: Substring, _ range: ClosedRange<Int>) throws -> [Int] {
                try (fields.removeValue(forKey: key) ?? "").split(separator: ",").map {
                    guard let n = Int($0), n != 0, range.contains(n) else { throw bad }
                    return n
                }
            }
            rule.daysOfTheMonth = try numbers("BYMONTHDAY", -31...31)
            rule.months = try numbers("BYMONTH", 1...12).map { .init($0) }
            rule.setPositions = try numbers("BYSETPOS", -366...366)
            if let days = fields.removeValue(forKey: "BYDAY") {
                rule.weekdays = try days.split(separator: ",").map { day in
                    guard let index = codes.firstIndex(of: day.suffix(2)) else { throw bad }
                    if day.count == 2 { return .every(weekdays[index]) }
                    guard let n = Int(day.dropLast(2)), n != 0, (-53...53).contains(n) else { throw bad }
                    return .nth(n, weekdays[index])
                }
            }
            guard fields.isEmpty else { throw bad }
            return (rule, until)
        }
    }
}
