/**
 * One-off generator for the scripted demo's voice clips (public/demo-audio).
 * Voices every line in scripts/demo-audio-lines.json ONCE with the project's configured ElevenLabs
 * voice (server/elevenlabs.ts — same model, voice and format as the live assistant), and skips any
 * line that already has a clip, so re-running never spends credits twice.
 * Keys are read from .env.local into this process only; nothing is printed or written except audio.
 *   node scripts/generate-demo-audio.mjs
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, loadEnv } from 'vite';

const OUT = 'public/demo-audio';
const MAX = 600; // LIMITS.maxTtsChars
const key = (lang, text) => `${lang}:${text.slice(0, MAX).replace(/\s+/g, ' ').trim()}`;

for (const [k, v] of Object.entries(loadEnv('development', process.cwd(), ''))) if (!k.startsWith('VITE_') && process.env[k] === undefined) process.env[k] = v;

const lines = JSON.parse(readFileSync('scripts/demo-audio-lines.json', 'utf8'));
mkdirSync(OUT, { recursive: true });
const manifestPath = `${OUT}/manifest.json`;
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { clips: {} };

const server = await createServer({ server: { middlewareMode: true }, logLevel: 'silent' });
let made = 0, kept = 0;
try {
  const { synthesize } = await server.ssrLoadModule('/server/elevenlabs.ts');
  for (const lang of ['ar', 'en']) {
    for (const text of lines[lang]) {
      const k = key(lang, text);
      const file = `${createHash('sha256').update(k).digest('hex').slice(0, 16)}.mp3`;
      if (manifest.clips[k] === file && existsSync(`${OUT}/${file}`)) { kept++; continue; }
      const audio = await synthesize(k.slice(lang.length + 1), lang);
      writeFileSync(`${OUT}/${file}`, audio);
      manifest.clips[k] = file;
      made++;
      console.log(`${lang} ${file} ${audio.length} bytes`);
    }
  }
} catch (e) {
  console.error('generation failed:', e?.code ?? e?.message ?? 'error');
  process.exitCode = 1;
} finally {
  manifest.generated = new Date().toISOString();
  manifest.voice = 'ElevenLabs — project voice (ELEVENLABS_VOICE_ID / ELEVENLABS_VOICE_ID_EN), generated once';
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  await server.close();
  console.log(`new clips: ${made}, already present: ${kept}`);
}
