module.exports = {
  preset: "jest-expo",
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/**/*.test.{ts,tsx}"],
  coverageThreshold: {
    global: { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
  testMatch: [
    "<rootDir>/src/**/*.test.[jt]s?(x)",
    "!<rootDir>/src/app/**",
    "<rootDir>/test/app/**/*.test.[jt]s?(x)",
  ],
};
