import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep the CRA-era variable names working: REACT_APP_* values from .env
  // files and the shell are exposed on import.meta.env alongside VITE_*.
  envPrefix: ['VITE_', 'REACT_APP_'],
  resolve: {
    // src/shared is a symlink to ../../shared. Resolve it in place so imports
    // inside shared/ (e.g. 'react') come from this app's node_modules.
    preserveSymlinks: true,
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  build: {
    outDir: 'build',
    // The LaunchDarkly SDK and observability plugins make one ~1 MB chunk.
    chunkSizeWarningLimit: 1500,
  },
});
