import common from "../stryker.config.json" with { type: "json" };

export default {
  ...common,
  commandRunner: { command: "node --test scripts/review-input.test.ts" },
  mutate: ["scripts/review-input.ts"],
  jsonReporter: { fileName: "coverage/mutation/review-input.json" },
};
