const SANDBOX_URL =
  'https://sandbox.dataforseo.com/v3/serp/google/organic/live/advanced';

export interface WebsiteSearchResult {
  title: string;
  url: string;
  domain: string;
  rank: number | null;
}

export interface WebsiteSearchResponse {
  sandbox: true;
  cost: number;
  results: WebsiteSearchResult[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') return {};
  return value as Record<string, unknown>;
}

export async function searchOrganizationWebsiteSandbox(
  organizationName: string,
  city: string,
  state = 'PA',
): Promise<WebsiteSearchResponse> {
  const auth = process.env.DATAFORSEO_AUTH?.trim();

  if (!auth) {
    throw new Error('DataForSEO credentials missing');
  }

  const keyword = [
    organizationName.trim(),
    city.trim(),
    state.trim(),
    'official website',
  ].join(' ');

  const response = await fetch(SANDBOX_URL, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: 'Basic ' + auth,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([{
      keyword,
      location_code: 2840,
      language_code: 'en',
      depth: 10,
    }]),
  });

  const data = record(await response.json());

  if (!response.ok || data.status_code !== 20000) {
    throw new Error(
      `DataForSEO API error: ${response.status}`,
    );
  }

  if (data.cost !== 0) {
    throw new Error('Unexpected sandbox charge');
  }

  const tasks = Array.isArray(data.tasks)
    ? data.tasks : [];

  const task = record(tasks[0]);

  if (task.status_code !== 20000) {
    throw new Error(
      `DataForSEO task error: ${task.status_code}`,
    );
  }

  const groups = Array.isArray(task.result)
    ? task.result : [];

  const results: WebsiteSearchResult[] = [];
  const domains = new Set<string>();

  for (const group of groups) {
    const items = record(group).items;

    if (!Array.isArray(items)) continue;

    for (const raw of items) {
      const item = record(raw);

      if (item.type !== 'organic' ||
          typeof item.url !== 'string') continue;

      let url: URL;

      try {
        url = new URL(item.url);
      } catch {
        continue;
      }

      if (!['https:', 'http:'].includes(url.protocol) ||
          url.username || url.password) continue;

      const domain = url.hostname
        .toLowerCase()
        .replace(/^www\./, '');

      if (domains.has(domain)) continue;
      domains.add(domain);

      results.push({
        title: typeof item.title === 'string'
          ? item.title : '',
        url: url.href,
        domain,
        rank: typeof item.rank_absolute === 'number'
          ? item.rank_absolute : null,
      });
    }
  }

  return {
    sandbox: true,
    cost: 0,
    results,
  };
}
