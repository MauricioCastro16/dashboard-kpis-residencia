import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules[\\/](jspdf|html2canvas|canvg|dompurify|fflate|rgbcolor|svg-pathdata)/.test(id)) {
            return 'pdf-export';
          }

          if (id.includes('node_modules/recharts')) {
            return 'charts';
          }

          if (id.includes('node_modules')) {
            return 'vendor';
          }
        },
      },
    },
  },
});
