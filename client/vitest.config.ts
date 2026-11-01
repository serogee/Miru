import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // No application logic exists yet. Remove this when the first unit test is added.
    passWithNoTests: true,
  },
})
