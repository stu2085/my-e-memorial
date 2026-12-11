import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import {
  isPublicIPv4,
  validateWebsiteUrl,
} from './network-security';

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 15000;

export interface DownloadedWebsite {
  url: string;
  status: number;
  contentType: string;
  html: string;
  bytes: number;
}

async function downloadResource(
  value: string,
  kind: 'html' | 'robots',
): Promise<DownloadedWebsite> {
  const url = validateWebsiteUrl(value);

  const signal = AbortSignal.timeout(TIMEOUT_MS);

  const resolver = new Resolver({
    timeout: 5000,
    tries: 1,
  });

  const cancelDns = () => resolver.cancel();

  signal.addEventListener('abort', cancelDns, {
    once: true,
  });

  let addresses: string[];

  try {
    addresses = await resolver.resolve4(url.hostname);
  } finally {
    signal.removeEventListener('abort', cancelDns);
  }

  signal.throwIfAborted();

  if (
    addresses.length === 0 ||
    addresses.some(ip => !isPublicIPv4(ip))
  ) {
    throw new Error('Unsafe DNS resolution');
  }

  const address = addresses[0];

  return new Promise((resolve, reject) => {
    const req = request({
      protocol: 'https:',
      hostname: address,
      port: 443,
      family: 4,
      servername: url.hostname,
      path: url.pathname + url.search,
      method: 'GET',
      agent: false,
      signal,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
      checkServerIdentity: (_host, cert) =>
        checkServerIdentity(url.hostname, cert),
      headers: {
        Host: url.hostname,
        'User-Agent':
          'MyEMemorialResearch/1.0 (+https://www.myememorial.com)',
        Accept: kind === 'robots' ? 'text/plain' : 'text/html',
        'Accept-Encoding': 'identity',
        Connection: 'close',
      },
    }, res => {
      const fail = (message: string) => {
        reject(new Error(message));
        res.destroy();
      };

      res.on('error', reject);
      res.on('aborted', () =>
        reject(new Error('Website response interrupted'))
      );

      const status = res.statusCode || 0;

      if (status >= 300 && status < 400) {
        fail('Redirect requires independent verification');
        return;
      }

      if (status !== 200) {
        fail(`Website returned HTTP ${status}`);
        return;
      }

      const contentType =
        String(res.headers['content-type'] || '');

      if (!(kind === "robots" ? /^text\/plain(?:\s*;|$)/i : /^text\/html(?:\s*;|$)/i).test(contentType)) {
        fail('Unsupported website content type');
        return;
      }

      const encoding = String(
        res.headers['content-encoding'] || 'identity'
      ).toLowerCase();

      if (encoding !== 'identity') {
        fail('Unsupported content encoding');
        return;
      }

      const declaredSize = Number(
        res.headers['content-length'] || 0
      );

      if (declaredSize > MAX_BYTES) {
        fail('Website exceeds download size limit');
        return;
      }

      const chunks: Buffer[] = [];
      let bytes = 0;

      res.on('data', (chunk: Buffer) => {
        bytes += chunk.length;

        if (bytes > MAX_BYTES) {
          fail('Website exceeds download size limit');
          return;
        }

        chunks.push(chunk);
      });

      res.on('end', () => {
        if (!res.complete) {
          reject(new Error('Incomplete website response'));
          return;
        }

        resolve({
          url: url.href,
          status,
          contentType,
          html: Buffer.concat(chunks).toString('utf8'),
          bytes,
        });
      });
    });

    req.on('error', reject);
    req.end();
  });
}

export function downloadWebsite(value: string) {
  return downloadResource(value, 'html');
}

export function downloadRobots(value: string) {
  const url = validateWebsiteUrl(value);
  return downloadResource(
    new URL('/robots.txt', url.origin).href,
    'robots'
  );
}
