import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// accuracy.html is a development page only, so the build leaves it out.
export default defineConfig({
  plugins: [react()],
});
