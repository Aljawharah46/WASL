/** Minimal typing for server-side environment access (no @types/node dependency). */
declare const process: { env: Record<string, string | undefined> };
