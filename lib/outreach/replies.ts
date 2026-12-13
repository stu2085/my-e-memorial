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
