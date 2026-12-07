/** POST /api/assistant — one conversation turn through the shared Gemini engine (both channels). */
import { LIMITS } from '../shared/complaint.js';
import { geminiTurn, parseTurnRequest } from '../server/gemini.js';
import { checkOrigin, guard, json, rateLimit, readJson, requireMethod } from '../server/http.js';

export async function POST(request: Request) {
  return guard(async () => {
    requireMethod(request, 'POST');
    checkOrigin(request);
    const body = await readJson(request, LIMITS.maxRequestBytes);
    const turn = parseTurnRequest(body);
    rateLimit(request, 'assistant');
    return json(await geminiTurn(turn));
  });
}
