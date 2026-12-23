import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Gera um único index.html, fácil de publicar em qualquer hospedagem.
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { minify: false } });
