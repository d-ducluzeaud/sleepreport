import Foundation
import HealthKit

@MainActor
private final class FakeStore: SleepStore {
    var requests: [(Set<HKSampleType>, Set<HKObjectType>)] = []
    var authorized: ((Bool) -> Void)?

    var queries: [DateInterval] = []
    var respond: (([SleepSample]?) -> Void)?
    var stops = 0

    func querySleep(
        start: Date, end: Date, completion: @escaping @MainActor ([SleepSample]?) -> Void
    ) -> Cancel {
        queries.append(DateInterval(start: start, end: end))
        respond = completion
        return { self.stops += 1 }
    }

    func requestAuthorization(
        toShare: Set<HKSampleType>, read: Set<HKObjectType>,
        completion: @escaping @MainActor (Bool) -> Void
    ) {
        requests.append((toShare, read))
        authorized = completion
    }
}

@main
@MainActor
struct SleepAccessTests {
    static func main() {
        requestOnlySleep()
        readSyntheticSamples()
        rejectInvalidIntervals()
        cancelAndRetry()
        distinguishUnavailableEmptyAndFailure()
        preserveElapsedTimeAcrossClockChanges()
    }

    static func requestOnlySleep() {
        let store = FakeStore()
        let access = SleepAccess(store: store)
        var responses: [Result<AuthorizationRequest, SleepFailure>] = []
        let cancel = access.requestReadAccess { responses.append($0) }
        precondition(store.requests.count == 1)
        precondition(store.requests[0].0.isEmpty)
        precondition(store.requests[0].1 == [HKCategoryType(.sleepAnalysis)])
        store.authorized?(true)
        cancel()
        store.authorized?(false)
        precondition(responses == [.success(.completed)])
    }

    static func instant(_ seconds: Double) -> Date {
        Date(timeIntervalSince1970: seconds)
    }

    static func sample(_ start: Double, _ end: Double, _ value: Int, _ source: String = "A") -> SleepSample
    {
        SleepSample(start: instant(start), end: instant(end), value: value, source: source)
    }

    static func readSyntheticSamples() {
        let store = FakeStore()
        let access = SleepAccess(store: store)
        var responses: [Result<[SleepObservation], SleepFailure>] = []
        let cancel = access.read(start: instant(-1), end: instant(6)) { responses.append($0) }
        precondition(store.queries == [DateInterval(start: instant(-1), end: instant(6))])
        precondition(store.requests.isEmpty)
        store.respond?([
            sample(-3, -1, 2), sample(-2, 1, 0), sample(-1, 0, 1),
            sample(0, 1.125, 2), sample(1.125, 2, 3), sample(2, 3, 4),
            sample(2, 3, 5, "B"), sample(4, 8, 99), sample(6, 8, 2),
        ])
        cancel()
        store.respond?(nil)
        precondition(store.stops == 0)
        precondition(
            responses == [
                .success([
                    SleepObservation(startMs: -1000, endMs: 1000, stage: .inBed, source: "A"),
                    SleepObservation(startMs: -1000, endMs: 0, stage: .asleepUnspecified, source: "A"),
                    SleepObservation(startMs: 0, endMs: 1125, stage: .awake, source: "A"),
                    SleepObservation(startMs: 1125, endMs: 2000, stage: .core, source: "A"),
                    SleepObservation(startMs: 2000, endMs: 3000, stage: .deep, source: "A"),
                    SleepObservation(startMs: 2000, endMs: 3000, stage: .rem, source: "B"),
                    SleepObservation(startMs: 4000, endMs: 6000, stage: .unknown, source: "A"),
                ])
            ])
    }

    static func rejectInvalidIntervals() {
        let store = FakeStore()
        let access = SleepAccess(store: store)
        var responses: [Result<[SleepObservation], SleepFailure>] = []
        let limit = 8_640_000_000_000.0
        let invalid: [(Double, Double)] = [
            (0, 0), (1, 0), (0, 0.0001), (.nan, 1), (0, .infinity),
            (-limit - 1, 0), (0, limit + 1), (-limit, limit),
        ]
        for (start, end) in invalid {
            _ = access.read(start: instant(start), end: instant(end)) { responses.append($0) }
            precondition(store.queries.isEmpty)
            precondition(responses == [.failure(.invalidInterval)])
            responses.removeAll()
        }
        for (start, end) in invalid {
            _ = access.read(start: instant(0), end: instant(1)) { responses.append($0) }
            store.respond?([sample(0, 1, 2), sample(start, end, 2)])
            precondition(responses == [.failure(.invalidInterval)])
            responses.removeAll()
        }
    }

    static func cancelAndRetry() {
        let store = FakeStore()
        let access = SleepAccess(store: store)
        var requests: [Result<AuthorizationRequest, SleepFailure>] = []
        let cancelSheet = access.requestReadAccess { requests.append($0) }
        cancelSheet()
        store.authorized?(true)
        precondition(requests == [.failure(.cancelled)])

        var results: [Result<[SleepObservation], SleepFailure>] = []
        let cancel = access.read(start: instant(0), end: instant(2)) { results.append($0) }
        let first = store.respond
        cancel()
        cancel()
        precondition(store.stops == 1)
        precondition(results == [.failure(.cancelled)])
        _ = access.read(start: instant(0), end: instant(2)) { results.append($0) }
        store.respond?([])
        first?([sample(0, 1, 2)])
        precondition(results == [.failure(.cancelled), .success([])])
    }

    static func distinguishUnavailableEmptyAndFailure() {
        let missing = SleepAccess(store: nil)
        let store = FakeStore()
        let access = SleepAccess(store: store)
        var requests: [Result<AuthorizationRequest, SleepFailure>] = []
        _ = missing.requestReadAccess { requests.append($0) }
        _ = access.requestReadAccess { requests.append($0) }
        store.authorized?(false)
        precondition(requests == [.failure(.unavailable), .failure(.requestFailed)])

        var results: [Result<[SleepObservation], SleepFailure>] = []
        _ = missing.read(start: instant(0), end: instant(1)) { results.append($0) }
        _ = access.read(start: instant(0), end: instant(1)) { results.append($0) }
        store.respond?(nil)
        _ = access.read(start: instant(0), end: instant(1)) { results.append($0) }
        store.respond?([])
        precondition(results == [.failure(.unavailable), .failure(.queryFailed), .success([])])
    }

    static func preserveElapsedTimeAcrossClockChanges() {
        let store = FakeStore()
        let access = SleepAccess(store: store)
        let formatter = ISO8601DateFormatter()
        for (start, end) in [
            ("2026-03-29T01:30:00+01:00", "2026-03-29T03:30:00+02:00"),
            ("2026-10-25T02:30:00+02:00", "2026-10-25T02:30:00+01:00"),
        ] {
            let from = formatter.date(from: start)!
            let to = formatter.date(from: end)!
            var result: Result<[SleepObservation], SleepFailure>?
            _ = access.read(start: from, end: to) { result = $0 }
            store.respond?([SleepSample(start: from, end: to, value: 2, source: "B")])
            guard case .success(let samples) = result, samples.count == 1 else {
                preconditionFailure("Expected one synthetic observation")
            }
            precondition(samples[0].stage == .awake)
            precondition(samples[0].endMs - samples[0].startMs == 3_600_000)
        }
    }
}
