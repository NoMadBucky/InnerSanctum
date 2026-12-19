import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        party: `${import.meta.dirname}/index.html`,
        features: `${import.meta.dirname}/features.html`,
      },
    },
  },
})
