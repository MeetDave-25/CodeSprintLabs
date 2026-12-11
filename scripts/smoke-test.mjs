#!/usr/bin/env node
/**
 * Fast smoke test: hits every GET API route (found by scanning app/api for route.ts files) in parallel,
 * as anonymous, student and admin, and reports 5xx errors, wrong auth gating and slow routes.
 * Read-only: only GET requests are sent.
 *
 * Usage (server must already be running, ideally `npm run build && npm start`, which is far
 * faster than `next dev` because nothing compiles on first hit):
 *
 *   BASE_URL=http://localhost:3000 \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *   STUDENT_EMAIL=... STUDENT_PASSWORD=... \
 *   node scripts/smoke-test.mjs
 *
 * Optional: CONCURRENCY=12  SLOW_MS=1500
 * Roles without credentials are skipped. Credentials go through the real /api/auth/login.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const CONCURRENCY = Number(process.env.CONCURRENCY || 12);
const SLOW_MS = Number(process.env.SLOW_MS || 1500);
const API_DIR = join(process.cwd(), 'app', 'api');

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (name === 'route.ts') out.push(p);
    }
    return out;
}

async function discover() {
    const { readFileSync } = await import('node:fs');
    const routes = [];
    for (const file of walk(API_DIR)) {
        if (!/export\s+async\s+function\s+GET\b/.test(readFileSync(file, 'utf8'))) continue;
        const segs = relative(API_DIR, join(file, '..')).split(sep);
        routes.push('/api/' + segs.join('/'));
    }
    return routes.sort();
}

async function login(email, password) {
    if (!email || !password) return null;
    if (email === '...' || password === '...' || !email.includes('@')) {
        console.log('  skipped a role: replace the "..." placeholders with a real email and password');
        return null;
    }
    try {
        const res = await fetch(`${BASE}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
        });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            console.log(`  login failed for ${email}: HTTP ${res.status} ${body.message || ''}`);
            return null;
        }
        return (await res.json()).token || null;
    } catch (e) {
        console.log(`  login request failed for ${email}: ${e.cause?.code || e.message}`);
        return null;
    }
}

const pick = (j) => {
    const d = j?.data ?? j?.students ?? j;
    const row = Array.isArray(d) ? d[0] : null;
    return row ? String(row.id ?? row._id ?? row.enrollmentId ?? '') : '';
};

/** Fetch one real id from a list endpoint so [id] routes get a real record to read. */
async function sampleId(path, token) {
    try {
        const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` } });
        return r.ok ? pick(await r.json()) : '';
    } catch { return ''; }
}

async function buildIds(adminToken, studentToken) {
    const ids = {};
    if (adminToken) {
        const lists = {
            internships: '/api/admin/internships', tasks: '/api/admin/tasks', students: '/api/admin/students',
            courses: '/api/admin/courses', payments: '/api/admin/payments', submissions: '/api/admin/submissions',
            enrollments: '/api/admin/enrollment-requests', announcements: '/api/admin/announcements',
            team: '/api/admin/team', certificates: '/api/admin/certificates',
        };
        await Promise.all(Object.entries(lists).map(async ([k, p]) => { ids[k] = await sampleId(p, adminToken); }));
    }
    if (studentToken) ids.myInternship = await sampleId('/api/student/my-internships', studentToken);
    return ids;
}

function fill(route, ids) {
    // Fill [param] segments with a plausible real id based on the route's own path.
    return route.replace(/\[([^\]]+)\]/g, (_, name) => {
        const p = route.toLowerCase();
        if (name === 'code') return 'NOCODE';
        if (p.includes('internship')) return ids.internships || ids.myInternship || '1';
        if (p.includes('enrollment') || p.includes('completion') || p.includes('withdraw')) return ids.enrollments || '1';
        if (p.includes('task')) return ids.tasks || '1';
        if (p.includes('student')) return ids.students || '1';
        if (p.includes('course')) return ids.courses || '1';
        if (p.includes('payment')) return ids.payments || '1';
        if (p.includes('submission')) return ids.submissions || '1';
        if (p.includes('announcement')) return ids.announcements || '1';
        if (p.includes('team')) return ids.team || '1';
        if (p.includes('certificate')) return ids.certificates || '1';
        return '1';
    });
}

async function hit(url, token) {
    const t0 = performance.now();
    try {
        const res = await fetch(BASE + url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, redirect: 'manual' });
        await res.arrayBuffer();
        return { status: res.status, ms: Math.round(performance.now() - t0) };
    } catch (e) {
        return { status: 0, ms: Math.round(performance.now() - t0), err: e.message };
    }
}

async function pool(items, worker) {
    const results = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
        while (next < items.length) { const i = next++; results[i] = await worker(items[i]); }
    }));
    return results;
}

(async () => {
    const t0 = performance.now();
    const routes = await discover();
    console.log(`Discovered ${routes.length} GET routes. Target: ${BASE}\n`);

    try { await fetch(BASE + '/api/announcements'); }
    catch { console.error(`Cannot reach ${BASE}. Start the server first (npm run build && npm start).`); process.exit(2); }

    const adminToken = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    const studentToken = await login(process.env.STUDENT_EMAIL, process.env.STUDENT_PASSWORD);
    const ids = await buildIds(adminToken, studentToken);

    const roles = [
        { name: 'anonymous', token: null },
        ...(studentToken ? [{ name: 'student', token: studentToken }] : []),
        ...(adminToken ? [{ name: 'admin', token: adminToken }] : []),
    ];
    if (!adminToken) console.log('(no admin credentials: admin role skipped)');
    if (!studentToken) console.log('(no student credentials: student role skipped)');

    let failures = 0;
    const slow = [];
    for (const role of roles) {
        const mine = routes.filter((r) => {
            if (role.name === 'anonymous') return true;
            if (role.name === 'student') return !r.startsWith('/api/admin');
            return true;
        });
        const out = await pool(mine, async (route) => ({ route, ...(await hit(fill(route, ids), role.token)) }));

        const bad = [];
        for (const r of out) {
            const isAdmin = r.route.startsWith('/api/admin');
            const isStudent = r.route.startsWith('/api/student');
            if (r.status === 0 || r.status >= 500) bad.push(`${r.status || 'ERR'}  ${r.route}  ${r.err || ''}`);
            // Anonymous must be refused on protected areas, never allowed in.
            else if (role.name === 'anonymous' && (isAdmin || isStudent) && r.status === 200) bad.push(`200 (open to anonymous!)  ${r.route}`);
            if (r.ms > SLOW_MS) slow.push(`${r.ms}ms  [${role.name}]  ${r.route}`);
        }
        const ok = out.filter((r) => r.status >= 200 && r.status < 400).length;
        const avg = Math.round(out.reduce((a, r) => a + r.ms, 0) / out.length);
        console.log(`${role.name.padEnd(10)} ${out.length} routes  ok(2xx/3xx): ${ok}  problems: ${bad.length}  avg ${avg}ms`);
        bad.forEach((b) => console.log('   FAIL ' + b));
        failures += bad.length;
    }

    if (slow.length) { console.log(`\nSlow routes (> ${SLOW_MS}ms):`); slow.sort().reverse().forEach((s) => console.log('   ' + s)); }
    console.log(`\nDone in ${((performance.now() - t0) / 1000).toFixed(1)}s. ${failures} problem(s).`);
    process.exit(failures ? 1 : 0);
})();
