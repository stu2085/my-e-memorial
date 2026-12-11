import { isIP } from 'node:net';

export function isPublicIPv4(address: string): boolean {
  if (isIP(address) !== 4) return false;

  const [a, b, c] = address.split('.').map(Number);

  if (a === 0 || a === 10 || a === 127 || a >= 224)
    return false;

  if (a === 100 && b >= 64 && b <= 127)
    return false;

  if (a === 169 && b === 254)
    return false;

  if (a === 172 && b >= 16 && b <= 31)
    return false;

  if (a === 192 && (
    b === 168 ||
    (b === 0 && (c === 0 || c === 2)) ||
    (b === 88 && c === 99)
  )) return false;

  if (a === 198 && (
    b === 18 ||
    b === 19 ||
    (b === 51 && c === 100)
  )) return false;

  if (a === 203 && b === 0 && c === 113)
    return false;

  return true;
}

export function validateWebsiteUrl(value: string): URL {
  const url = new URL(value);

  if (url.protocol !== 'https:') {
    throw new Error('HTTPS required');
  }

  if (url.username || url.password) {
    throw new Error('URL credentials prohibited');
  }

  if (url.port && url.port !== '443') {
    throw new Error('Nonstandard port prohibited');
  }

  const host = url.hostname.toLowerCase();

  if (
    !host.includes('.') ||
    host.endsWith('.') ||
    isIP(host) !== 0 ||
    host.includes(':') ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.test') ||
    host.endsWith('.invalid') ||
    host.endsWith('.onion')
  ) {
    throw new Error('Prohibited hostname');
  }

  url.hash = '';

  return url;
}
