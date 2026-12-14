// jest.config.mjs
/** Jest runs in native ESM (Hono is ESM-only); SWC strips types (TypeScript 7 has no JS API for ts-jest). */
export default {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  moduleNameMapper: {
    '^cloudflare:workers$': '<rootDir>/src/use-cases/__fixtures__/cloudflareWorkersMock.ts'
  },
  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        jsc: { parser: { syntax: 'typescript' }, target: 'es2022' },
        module: { type: 'es6' }
      }
    ]
  },
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/use-cases/**/*.ts', '!src/**/*.spec.ts', '!src/**/__fixtures__/**']
};
