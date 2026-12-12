module.exports = {
  preset: "jest-expo",
  testMatch: [
    "<rootDir>/src/**/*.test.[jt]s?(x)",
    "!<rootDir>/src/app/**",
    "<rootDir>/test/app/**/*.test.[jt]s?(x)",
  ],
};
