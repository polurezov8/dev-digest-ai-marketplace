import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The Pages base path comes from the environment; the default matches the repository name.
const base = process.env.SITE_BASE ?? '/dev-digest-ai-marketplace/';

export default defineConfig({
  base,
  plugins: [react()],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
