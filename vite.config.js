import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "path";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'vue-router', 'pinia', 'pinia-plugin-persistedstate'],
          'element-plus': ['element-plus'],
          'element-icons': ['@element-plus/icons-vue'],
          'search-markdown': ['fuse.js', 'marked', 'lz-string'],
        },
      },
    },
  },
  server: {
    proxy: {
      "/cdn-api": {
        target: "https://mypan.yutkit.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/cdn-api/, ""),
      },
    },
  },
});
