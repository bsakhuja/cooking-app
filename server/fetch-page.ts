/**
 * Fetches a page a user typed, without letting it reach internal addresses. The address check runs inside
 * the connection's own DNS lookup, so a name cannot resolve to one address when checked and another when used.
 */
import { lookup } from 'node:dns';
import { request as http, type IncomingMessage } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

const MAX_BYTES = 4_000_000;

const v4 = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) v4.addSubnet(net, bits, 'ipv4');

// IPv6 is the other way round: only global unicast, minus the tunnels and documentation ranges inside it.
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const special6 = new BlockList();
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) special6.addSubnet(net, bits, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !v4.check(address, 'ipv4');
  return family === 6 && global6.check(address, 'ipv6') && !special6.check(address, 'ipv6');
}

/** A message that is safe and useful to show the person. */
export class ImportError extends Error {}

export function checkUrl(input: string): URL {
  if (!URL.canParse(input)) throw new ImportError('That is not a web address.');
  const url = new URL(input);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password || (isIP(host) && !isPublicAddress(host)))
    throw new ImportError('Only ordinary public web addresses can be imported.');
  if (/(^|\.)nytimes\.com\.?$/.test(host))
    throw new ImportError('NYT Cooking blocks automated fetches. Use the “Save recipe” bookmark on the page instead.');
  return url;
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, found) => {
    if (error) return callback(error, '');
    if (!found.length || !found.every((a) => isPublicAddress(a.address))) return callback(new Error('blocked address'), '');
    if (options.all) (callback as (e: null, a: typeof found) => void)(null, found);
    else callback(null, found[0].address, found[0].family);
  });
};

function get(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    (url.protocol === 'https:' ? https : http)(url, {
      agent: false, lookup: publicLookup, signal,
      headers: { 'user-agent': 'RecipeImporter/1.0', accept: 'text/html', 'accept-encoding': 'gzip, deflate, br' },
    }, resolve).on('error', reject).end();
  });
}

async function body(res: IncomingMessage): Promise<string> {
  const encoding = res.headers['content-encoding'];
  const unzip = encoding === 'gzip' ? createGunzip() : encoding === 'br' ? createBrotliDecompress() : encoding === 'deflate' ? createInflate() : null;
  if (unzip) res.on('error', (e) => unzip.destroy(e));
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of unzip ? res.pipe(unzip) : res) {
    size += (chunk as Buffer).length; // counted after unzipping
    if (size > MAX_BYTES) throw new ImportError('That page is too large to import.');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function fetchPage(input: string): Promise<{ html: string; url: string }> {
  const signal = AbortSignal.timeout(10_000);
  let url = checkUrl(input);
  try {
    for (let hop = 0; hop < 5; hop++) {
      const res = await get(url, signal);
      const status = res.statusCode ?? 0;
      try {
        if (status >= 300 && status < 400 && res.headers.location) {
          url = checkUrl(new URL(res.headers.location, url).href);
          continue;
        }
        if (status !== 200) throw new ImportError(`The site refused the request (${status}). Try the “Save recipe” bookmark instead.`);
        return { html: await body(res), url: url.href };
      } finally {
        res.destroy();
      }
    }
    throw new ImportError('That address redirects too many times.');
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError('Could not reach that page.');
  }
}
