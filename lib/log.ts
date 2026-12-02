// one json object per line so vercel logs can filter on event, step or user
export function log(event: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ event, ...fields }));
}

export const brief = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

// attribute values cap at 256 bytes
export const failed = (e: unknown) => `failed: ${brief(e)}`.slice(0, 200);
