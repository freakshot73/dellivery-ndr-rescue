import { defineConfig } from 'vitest/config';
export default defineConfig(({ mode }) => ({
  test: { include: mode === 'pilot' ? ['scripts/eval-pilot.ts'] : ['tests/*.test.ts'] },
}));
