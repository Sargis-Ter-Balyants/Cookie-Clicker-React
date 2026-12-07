import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom' })
try {
  await server.ssrLoadModule('/scripts/simulate.ts')
} finally {
  await server.close()
}
