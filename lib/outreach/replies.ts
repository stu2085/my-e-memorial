export function classifyReply(
  subject: string,
  unique: string,
  automatic: boolean,
) {
  const body = unique
    .split(
      /^\s*(?:>|On .+wrote:|From:|[- ]*Original Message[- ]*|If you prefer not to receive|This is a promotional communication from MyEMemorial)/im,
    )[0]
    .trim();
  const text = (subject + "\n" + body).toLowerCase().replaceAll("’", "'");
  const category = automatic
    ? "automatic"
    : /\b(?:un[- ]?subscribe(?: me)?|remove (?:me|us|my email|our email)|take (?:me|us) off|opt[ -]?out|(?:please )?stop (?:emailing|contacting|sending|mailing)|(?:do not|don't|never) (?:email|e-mail|contact|send|mail)|no (?:more|further) (?:emails?|messages?|contact|correspondence))\b|^\s*stop[.! ]*$/im.test(
          text,
        ) &&
        !/\b(?:don't|do not|how to|if you|not to) unsubscribe\b/i.test(text)
      ? "unsubscribe"
      : !/\b(?:not|no|never|uninterested|decline)\b/.test(text) &&
          /\b(?:interested|tell me more|send (?:me |us )?(?:more |additional )?(?:information|details)|happy to (?:share|link)|we(?:'ll| will) add)\b/.test(
            text,
          )
        ? "interested"
        : "review";
  return { category, excerpt: body.replaceAll("\0", "").slice(0, 1500) };
}

export type ReplyHeader = { name: string; value: string };
export type OutreachReference = { organization_id: string; sent_at: string };

// Only accept exact SMTP IDs produced by our sender. Multiple organizations
// in a reference chain are ambiguous, so do not suppress either automatically.
export function referencedOutreach(
  headers: ReplyHeader[],
  sent: ReadonlyMap<string, OutreachReference>,
  arrived: number,
): string | null {
  if (!Number.isFinite(arrived)) return null;
  const ids = (name: string) => headers
    .filter(h => h.name.toLowerCase() === name)
    .flatMap(h => [...h.value.matchAll(/<([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})@outreach\.myememorial\.com>/gi)].map(m=>m[1].toLowerCase()));
  const direct = ids("in-reply-to");
  const references = ids("references");
  const known = [...new Set([...direct, ...references])].filter(id => {
    const ref = sent.get(id);
    return !!ref && Date.parse(ref.sent_at) <= arrived;
  });
  if (!known.length || new Set(known.map(id=>sent.get(id)!.organization_id)).size !== 1) return null;
  const directKnown = known.filter(id => direct.includes(id));
  if (directKnown.length > 1) return null;
  return directKnown[0] ?? known.sort((a,b)=>Date.parse(sent.get(b)!.sent_at)-Date.parse(sent.get(a)!.sent_at))[0];
}
export const normalizeReplySubject = (subject: string) =>
  subject.replace(/^(?:\s*(?:re|fw|fwd)\s*:\s*)+/i, "").trim().toLowerCase();
