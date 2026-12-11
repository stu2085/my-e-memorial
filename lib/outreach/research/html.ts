import { parse, type DefaultTreeAdapterMap } from 'parse5';

type HtmlNode = DefaultTreeAdapterMap['node'];

export interface ExtractedWebsiteContent {
  title: string;
  text: string;
  links: string[];
  mailtoLinks: string[];
}

const ignoredTags = new Set([
  'script', 'style', 'noscript',
  'template', 'iframe', 'svg'
]);

export function extractWebsiteContent(
  html: string,
  pageUrl: string,
): ExtractedWebsiteContent {
  if (Buffer.byteLength(html, 'utf8') > 2_000_000) {
    throw new Error('HTML exceeds permitted size');
  }

  const base = new URL(pageUrl);

  if (!['http:', 'https:'].includes(base.protocol) ||
      base.username || base.password) {
    throw new Error('Invalid website URL');
  }

  const document = parse(html);
  const text: string[] = [];
  const title: string[] = [];
  const links = new Set<string>();
  const mailtoLinks = new Set<string>();

  const stack: {
    node: HtmlNode;
    inTitle: boolean;
    inBody: boolean;
  }[] = [{
    node: document,
    inTitle: false,
    inBody: false
  }];

  while (stack.length) {
    const current = stack.pop()!;
    const node = current.node;

    let inTitle = current.inTitle;
    let inBody = current.inBody;

    if ('tagName' in node) {
      const tag = node.tagName;

      if (ignoredTags.has(tag)) continue;

      if (node.attrs.some(a =>
        a.name === 'hidden' ||
        (a.name === 'aria-hidden' && a.value === 'true')
      )) continue;

      if (tag === 'title') inTitle = true;
      if (tag === 'body') inBody = true;

      if (tag === 'a' && inBody) {
        const href = node.attrs.find(
          a => a.name === 'href'
        )?.value;

        if (href && /^mailto:/i.test(href)) {
          mailtoLinks.add(href);
        }

        if (href) {
          try {
            const link = new URL(href, base);

            if (['http:', 'https:'].includes(link.protocol) &&
                link.origin === base.origin &&
                !link.username && !link.password) {
              link.hash = '';
              links.add(link.href);
            }
          } catch {
            // Ignore malformed URLs.
          }
        }
      }
    }

    if ('value' in node && node.nodeName === '#text') {
      if (inTitle) title.push(node.value);
      else if (inBody) text.push(node.value);
    }

    if ('childNodes' in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        stack.push({
          node: node.childNodes[i],
          inTitle,
          inBody
        });
      }
    }
  }

  return {
    title: title.join(' ').replace(/\s+/g, ' ').trim(),
    text: text.join(' ').replace(/\s+/g, ' ').trim(),
    links: [...links].slice(0, 250),
    mailtoLinks: [...mailtoLinks].slice(0, 100),
  };
}
