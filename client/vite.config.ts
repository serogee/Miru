import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

const apiTarget = process.env.MIRU_API_TARGET || 'http://127.0.0.1:5187';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        proxy: {
            '/api': apiTarget,
            '/media': apiTarget,
        },
    },
    preview: {
        proxy: {
            '/api': apiTarget,
            '/media': apiTarget,
        },
    },
});
