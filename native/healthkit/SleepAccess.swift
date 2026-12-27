import Foundation
import HealthKit

struct SleepSample {
    let start: Date
    let end: Date
    let value: Int
    let source: String

    var stage: SleepObservation.Stage {
        switch HKCategoryValueSleepAnalysis(rawValue: value) {
        case .inBed: .inBed
        case .asleepUnspecified: .asleepUnspecified
        case .awake: .awake
        case .asleepCore: .core
        case .asleepDeep: .deep
        case .asleepREM: .rem
        default: .unknown
        }
    }
}

struct SleepObservation: Equatable {
    enum Stage { case inBed, asleepUnspecified, awake, core, deep, rem, unknown }
    let startMs: Int64
    let endMs: Int64
    let stage: Stage
    let source: String
}

enum AuthorizationRequest { case completed }
enum SleepFailure: Error { case unavailable, requestFailed, cancelled, queryFailed, invalidInterval }
typealias Cancel = @MainActor () -> Void

@MainActor
protocol SleepStore {
    func querySleep(
        start: Date, end: Date, completion: @escaping @MainActor ([SleepSample]?) -> Void
    ) -> Cancel

    func requestAuthorization(
        toShare: Set<HKSampleType>, read: Set<HKObjectType>,
        completion: @escaping @MainActor (Bool) -> Void
    )
}

@MainActor
struct SleepAccess {
    private let store: (any SleepStore)?

    init(store: (any SleepStore)?) {
        self.store = store
    }

    func requestReadAccess(
        _ completion: @escaping (Result<AuthorizationRequest, SleepFailure>) -> Void
    ) -> Cancel {
        guard let store else {
            completion(.failure(.unavailable))
            return {}
        }
        return once(completion) { finish in
            store.requestAuthorization(toShare: [], read: [HKCategoryType(.sleepAnalysis)]) { ok in
                finish(ok ? .success(.completed) : .failure(.requestFailed))
            }
            return {}  // The app cannot dismiss the system sheet.
        }
    }

    func read(
        start: Date, end: Date,
        completion: @escaping (Result<[SleepObservation], SleepFailure>) -> Void
    ) -> Cancel {
        guard let window = Self.milliseconds(start, end) else {
            completion(.failure(.invalidInterval))
            return {}
        }
        guard let store else {
            completion(.failure(.unavailable))
            return {}
        }
        return once({ (result: Result<[SleepSample], SleepFailure>) in
            completion(result.flatMap { Self.observations($0, in: window) })
        }) { finish in
            store.querySleep(start: start, end: end) { samples in
                finish(samples.map(Result.success) ?? .failure(.queryFailed))
            }
        }
    }

    private static func observations(
        _ samples: [SleepSample], in window: Range<Int64>
    ) -> Result<[SleepObservation], SleepFailure> {
        var observations: [SleepObservation] = []
        for sample in samples {
            guard let range = milliseconds(sample.start, sample.end) else {
                return .failure(.invalidInterval)
            }
            let overlap = range.clamped(to: window)
            guard !overlap.isEmpty else { continue }
            observations.append(
                SleepObservation(
                    startMs: overlap.lowerBound, endMs: overlap.upperBound,
                    stage: sample.stage, source: sample.source
                ))
        }
        return .success(observations)
    }

    // Match the JavaScript Date bounds and exact elapsed milliseconds in night.ts.
    private static func milliseconds(_ start: Date, _ end: Date) -> Range<Int64>? {
        let limit: Int64 = 8_640_000_000_000_000
        guard let lower = Int64(exactly: (start.timeIntervalSince1970 * 1000).rounded()),
            let upper = Int64(exactly: (end.timeIntervalSince1970 * 1000).rounded()),
            lower >= -limit, upper <= limit, lower < upper,
            upper - lower <= 9_007_199_254_740_991
        else { return nil }
        return lower..<upper
    }

    // Serialize cancellation and callbacks. Clear the handler before a reentrant stop.
    private func once<Value>(
        _ completion: @escaping (Result<Value, SleepFailure>) -> Void,
        start: (@escaping @MainActor (Result<Value, SleepFailure>) -> Void) -> Cancel
    ) -> Cancel {
        var pending: ((Result<Value, SleepFailure>) -> Void)? = completion
        let stop = start { result in
            let deliver = pending
            pending = nil
            deliver?(result)
        }
        return {
            guard let deliver = pending else { return }
            pending = nil
            stop()
            deliver(.failure(.cancelled))
        }
    }
}
