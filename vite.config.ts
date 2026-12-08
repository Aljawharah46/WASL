import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Local development only: serves the Vercel-style /api/* functions from the Vite dev server,
 * so `npm.cmd run dev` runs the frontend AND the server endpoints together.
 * Server-only keys from .env.local are loaded into the Node process here — they are never
 * added to the browser bundle (Vite only exposes VITE_* variables to client code).
 */
const API_ROUTES: Record<string, string> = {
  '/api/assistant': '/api/assistant.ts',
  '/api/speech-to-text': '/api/speech-to-text.ts',
  '/api/text-to-speech': '/api/text-to-speech.ts',
  '/api/status': '/api/status.ts',
  '/api/weather': '/api/weather.ts',
};

function devApi(mode: string): Plugin {
  return {
    name: 'wasl-dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      const env = loadEnv(mode, process.cwd(), '');
      for (const [k, v] of Object.entries(env)) if (!k.startsWith('VITE_') && process.env[k] === undefined) process.env[k] = v;
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const file = API_ROUTES[path];
        if (!file) return path.startsWith('/api/') ? (res.statusCode = 404, res.end('{"error":"not_found"}')) : next();
        try {
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const c of req) { size += c.length; if (size > 3_000_000) { res.statusCode = 413; return res.end('{"error":"too_large"}'); } chunks.push(c as Buffer); }
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const request = new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
          });
          const mod = await server.ssrLoadModule(file);
          const handler = mod[req.method ?? 'GET'];
          const response: Response = typeof handler === 'function' ? await handler(request) : new Response('{"error":"method"}', { status: 405 });
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch {
          res.statusCode = 500; res.end('{"error":"provider"}');
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), devApi(mode)],
  server: { port: 5173, host: 'localhost' },
}));
