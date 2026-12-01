import { get } from "node-emoji";

// slack names that differ from the node-emoji/github names
const ALIASES: Record<string, string> = { thumbsup: "+1", thumbsdown: "-1", simple_smile: "slightly_smiling_face" };

export function unicodeEmoji(name: string): string | null {
  const base = name.split("::")[0];
  return get(ALIASES[base] ?? base) ?? null;
}
