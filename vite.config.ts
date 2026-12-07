import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const netlifyProductionUrl = process.env.NETLIFY === 'true' && process.env.CONTEXT === 'production'
    ? process.env.URL
    : undefined
  const siteUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL || netlifyProductionUrl
  return {
    base: './',
    plugins: [
      react(),
      {
        name: 'emberwhisk-social-metadata',
        transformIndexHtml(html) {
          if (!siteUrl) return html
          const url = new URL(siteUrl)
          if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
            throw new Error('VITE_SITE_URL must be an http(s) URL without credentials, a query, or a fragment.')
          }
          if (!url.pathname.endsWith('/')) url.pathname += '/'
          const image = new URL('art/social-preview.jpg', url).href
          return {
            html: html.replace(/^\s*<meta property="og:image"[^>]*>\n/m, ''),
            tags: [
              { tag: 'meta', attrs: { property: 'og:url', content: url.href } },
              { tag: 'meta', attrs: { property: 'og:image', content: image } },
              { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
            ],
          }
        },
      },
    ],
  }
})
