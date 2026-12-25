const expoPreset = require('jest-expo/jest-preset');
const sourcePattern = '\\.[jt]sx?$';
const [transformer, babelOptions] = expoPreset.transform[sourcePattern];

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // RevenueCat ships untranspiled exports alongside its React Native SDK.
  transformIgnorePatterns: expoPreset.transformIgnorePatterns.map(pattern =>
    pattern.replace('(?!(.pnpm|', '(?!(@revenuecat/|.pnpm|'),
  ),
  // Let Jest resolve lazy native imports through its existing module mocks.
  transform: {
    ...expoPreset.transform,
    [sourcePattern]: [transformer, {
      ...babelOptions,
      plugins: [...(babelOptions.plugins ?? []), require.resolve('@babel/plugin-transform-dynamic-import')],
    }],
  },
  watchman: false,
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    '^@app/(.*)$': '<rootDir>/src/application/$1',
    '^@pages/(.*)$': '<rootDir>/src/pages/$1',
    '^@widgets/(.*)$': '<rootDir>/src/widgets/$1',
    '^@features/(.*)$': '<rootDir>/src/features/$1',
    '^@entities/(.*)$': '<rootDir>/src/entities/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
    '^@/(.*)$': '<rootDir>/$1',
  },
  collectCoverageFrom: [
    'src/entities/**/*.ts',
    'src/shared/lib/**/*.ts',
    '!**/*.test.ts',
    '!**/index.ts',
  ],
};
