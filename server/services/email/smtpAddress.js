const dns = require('dns');
const net = require('net');
const logger = require('../../config/logger');

/**
 * Where to open the SMTP connection when the server's own DNS is broken.
 *
 * The production VM's resolver (127.0.0.53) has failed before, and with it
 * every mail: nodemailer could not turn smtp.gmail.com into an address. Outbound
 * HTTPS by IP still works there, so this asks a public DNS-over-HTTPS service
 * (Cloudflare 1.1.1.1, then Google 8.8.8.8) instead and connects to the IP.
 * `servername` keeps TLS checking Gmail's certificate against the real name.
 *
 * Order:
 *   1. SMTP_HOST_IP in the env (manual pin), if set.
 *   2. The system resolver. If it answers, nothing changes: the host name is
 *      passed to nodemailer exactly as before.
 *   3. DNS-over-HTTPS, cached for 10 minutes.
 * If all fail the host name is returned unchanged and the send fails with the
 * usual DNS error.
 *
 * Same logic as the Internship Cell and Admin backends (email/smtpAddress.ts).
 */
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

async function systemResolves(host) {
  try {
    await withTimeout(dns.promises.lookup(host, { family: 4 }), 3000);
    return true;
  } catch {
    return false;
  }
}

async function dohLookup(host) {
  const endpoints = [
    `https://1.1.1.1/dns-query?name=${encodeURIComponent(host)}&type=A`,
    `https://8.8.8.8/resolve?name=${encodeURIComponent(host)}&type=A`,
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const body = await res.json();
      const hit = (body.Answer || []).find((a) => a.type === 1 && net.isIPv4(a.data));
      if (hit) return hit.data;
    } catch {
      // try the next resolver
    }
  }
  return null;
}

async function smtpAddress(host) {
  if (!host || net.isIP(host)) return { host, via: 'as-is' };

  const pinned = String(process.env.SMTP_HOST_IP || '').trim();
  if (net.isIP(pinned)) return { host: pinned, servername: host, via: 'env' };

  if (await systemResolves(host)) return { host, via: 'system-dns' };

  const hit = cache.get(host);
  if (hit && hit.expires > Date.now()) return { host: hit.ip, servername: host, via: 'dns-over-https' };

  const ip = await dohLookup(host);
  if (ip) {
    cache.set(host, { ip, expires: Date.now() + CACHE_MS });
    logger.warn('System DNS cannot resolve the SMTP host; connecting by IP from DNS-over-HTTPS', { host, ip });
    return { host: ip, servername: host, via: 'dns-over-https' };
  }
  logger.error('SMTP host could not be resolved by system DNS or DNS-over-HTTPS', { host });
  return { host, via: 'as-is' };
}

/** Network and DNS failures: drop the transport so the next send resolves again. */
function isConnectionError(err) {
  const code = (err && err.code) || '';
  return ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET'].includes(code);
}

module.exports = { smtpAddress, isConnectionError };
