import dns from 'node:dns';
import { neon } from '@neondatabase/serverless';

/**
 * Optional local-dev workaround: some networks (e.g. mobile hotspots) refuse DNS lookups for
 * *.neon.tech. Setting DB_DNS_SERVERS=8.8.8.8,1.1.1.1 in .env.local makes Node resolve
 * hostnames through those servers instead. Leave it unset in production.
 */
const dnsServers = (process.env.DB_DNS_SERVERS || '').split(',').map((s) => s.trim()).filter(Boolean);
if (dnsServers.length && !(globalThis as any).__dbDnsPatched) {
    const resolver = new dns.Resolver();
    resolver.setServers(dnsServers);
    const original = dns.lookup;
    const cache = new Map<string, { addrs: string[]; exp: number }>();
    (dns as any).lookup = (host: string, options: any, cb: any) => {
        if (typeof options === 'function') { cb = options; options = {}; }
        if (typeof options === 'number') options = { family: options };
        const reply = (addrs: string[]) =>
            options?.all ? cb(null, addrs.map((address) => ({ address, family: 4 }))) : cb(null, addrs[0], 4);
        const hit = cache.get(host);
        if (hit && hit.exp > Date.now()) return reply(hit.addrs);
        resolver.resolve4(host, (err, addrs) => {
            if (err || !addrs?.length) return (original as any)(host, options, cb);
            cache.set(host, { addrs, exp: Date.now() + 5 * 60_000 });
            reply(addrs);
        });
    };
    (globalThis as any).__dbDnsPatched = true;
}

const databaseUrl =
    process.env.DATABASE_URL ||
    'postgresql://neondb_owner:npg_kdDX2wa3uLWI@ep-green-base-b3tkxuoh-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';

/**
 * Neon Serverless SQL client.
 * Uses HTTP pipeline under the hood for ultra-fast, sub-100ms response times
 * and automatic connection pooling on Vercel without connection exhaustion.
 *
 * fetchOptions.cache = 'no-store': the driver queries over HTTP via fetch(), and Next.js
 * caches fetch() by default inside route handlers. Without this, identical queries return
 * STALE rows (e.g. newly added team members / data never appear). Never cache DB reads.
 */
export const sql = neon(databaseUrl, { fetchOptions: { cache: 'no-store' } });
export default sql;
