/** GET /api/status — which AI services are configured (booleans only; never values). Lets the app skip calls it can't make. */
import { configured, config } from '../server/config.js';
import { guard, json } from '../server/http.js';

export async function GET() {
  return guard(async () => {
    const c = config();
    return json({ ...configured(), model: c.gemini.apiKey ? c.gemini.model : null });
  });
}
