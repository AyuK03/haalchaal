// The model eval needs Node's real fetch; the jest-expo preset swaps in React Native's fake one.
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/evals/safety/model.eval.test.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transform: { '\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
};
