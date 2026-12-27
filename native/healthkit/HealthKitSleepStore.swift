#if os(iOS)
    import Foundation
    import HealthKit

    extension SleepAccess {
        static func device() -> SleepAccess {
            SleepAccess(store: HKHealthStore.isHealthDataAvailable() ? HealthKitSleepStore() : nil)
        }
    }

    @MainActor
    private final class HealthKitSleepStore: SleepStore {
        private let store = HKHealthStore()

        func requestAuthorization(
            toShare: Set<HKSampleType>, read: Set<HKObjectType>,
            completion: @escaping @MainActor (Bool) -> Void
        ) {
            store.requestAuthorization(toShare: toShare, read: read) { success, error in
                let completed = success && error == nil
                Task { @MainActor in completion(completed) }
            }
        }

        func querySleep(
            start: Date, end: Date, completion: @escaping @MainActor ([SleepSample]?) -> Void
        ) -> Cancel {
            let query = HKSampleQuery(
                sampleType: HKCategoryType(.sleepAnalysis),
                predicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
                limit: HKObjectQueryNoLimit,
                sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]
            ) { _, results, error in
                guard error == nil, let samples = results as? [HKCategorySample] else {
                    Task { @MainActor in completion(nil) }
                    return
                }
                let values = samples.map {
                    SleepSample(
                        start: $0.startDate, end: $0.endDate, value: $0.value,
                        source: $0.sourceRevision.source.bundleIdentifier)
                }
                Task { @MainActor in completion(values) }
            }
            store.execute(query)
            return { self.store.stop(query) }
        }
    }
#endif
