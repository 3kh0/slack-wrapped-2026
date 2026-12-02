const EMOJI = /:([a-z0-9_+'-]*[a-z][a-z0-9_+'-]*|[+-]1):/g;

const STOP = new Set(
  `the and for that this with you your are was were have has had not but they them their what when where which who will would
  can could should just like yeah yes also from about there here then than been being into out its it's i'm im dont don't
  get got one all any some more most very really think know want need make made did does doing going gonna our ours his her
  she him how why because cause too lot lots much many thing things even still well now way only over use used using see
  said say says time ill i'll ive i've youre you're thats that's its it’s i’m don’t can't cant didnt didn't doesnt doesn't
  isnt isn't wasnt wasn't let lets let's sure ok okay these those other something someone anyone into onto off back
  same also yep nope though thanks thank pls please hey hello hii hiii`.split(/\s+/),
);

export function emojiIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(EMOJI)) if (!m[1].startsWith("skin-tone-")) out.push(m[1]);
  return out;
}

export function clean(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(EMOJI, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function wordsIn(text: string): string[] {
  return (
    clean(text)
      .toLowerCase()
      .match(/[\p{L}][\p{L}'’]*/gu) ?? []
  );
}

export function interestingWords(text: string): string[] {
  return wordsIn(text).filter((w) => w.length >= 3 && !STOP.has(w));
}

// <#C123|name> and <@U123> render as names in slack, so show them that way
export function display(text: string): string {
  return text
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<@[A-Z0-9]+\|([^>]*)>/g, "@$1")
    .replace(/<@[A-Z0-9]+>/g, "@someone")
    .replace(/<#[A-Z0-9]+>/g, "#channel")
    .replace(/<!(here|channel|everyone)(\|[^>]*)?>/g, "@$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2")
    .replace(/<(https?:[^>]+)>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// profanity only; slurs are left out on purpose so they're never counted or shown
const SWEARS: [string, RegExp][] = [
  ["fuck", /^(mother)?(fuck|fuk|fck|fking|fkin)\w*$/],
  ["shit", /^(bull|horse|dip|ape)?shit\w*$/],
  ["damn", /^(god)?damn(it|ed|n)?$/],
  ["bitch", /^bitch\w*$/],
  ["ass", /^(ass|asses|asshole|assholes|dumbass|jackass|badass|smartass)$/],
  ["bastard", /^bastards?$/],
  ["crap", /^(crap|craps|crappy)$/],
  ["piss", /^piss(ed|es|ing)?$/],
  ["dick", /^(dick|dicks|dickhead)$/],
  ["cunt", /^cunts?$/],
  ["hell", /^hell$/],
  ["wtf", /^wtf$/],
  ["stfu", /^stfu$/],
  ["ffs", /^ffs$/],
];

export function swearsIn(text: string): string[] {
  const out = new Set<string>();
  for (const w of wordsIn(text)) for (const [root, re] of SWEARS) if (re.test(w)) out.add(root);
  return [...out];
}

const ACRONYMS = new Set(["wtf", "stfu", "ffs"]);

export const bleep = (root: string) => (ACRONYMS.has(root) ? root : root[0] + "*".repeat(root.length - 1));
