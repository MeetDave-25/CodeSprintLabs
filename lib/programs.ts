import sql from '@/lib/db';

/** Showcase programs (Workshops and Faculty Development Programs) and their registrations. */
export type ProgramType = 'workshop' | 'fdp';
export const PROGRAM_TYPES: ProgramType[] = ['workshop', 'fdp'];

export function isProgramType(v: any): v is ProgramType {
    return v === 'workshop' || v === 'fdp';
}

let ensured = false;

/** Creates the programs + registrations tables on first use. Safe to call repeatedly. */
export async function ensureProgramsSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS programs (
            id SERIAL PRIMARY KEY,
            type TEXT NOT NULL DEFAULT 'workshop',
            title TEXT NOT NULL,
            description TEXT,
            "trainer" TEXT,
            mode TEXT,
            location TEXT,
            "startDate" TIMESTAMPTZ,
            duration TEXT,
            fee TEXT,
            seats INTEGER,
            image TEXT,
            highlights JSONB DEFAULT '[]'::jsonb,
            "isActive" BOOLEAN DEFAULT true,
            "isFeatured" BOOLEAN DEFAULT false,
            "order" INTEGER DEFAULT 0,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    await sql`
        CREATE TABLE IF NOT EXISTS program_registrations (
            id SERIAL PRIMARY KEY,
            "programId" INTEGER,
            "programTitle" TEXT,
            "programType" TEXT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT,
            organisation TEXT,
            message TEXT,
            status TEXT DEFAULT 'new',
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    await sql`ALTER TABLE programs ADD COLUMN IF NOT EXISTS "lmsUrl" TEXT`;
    await sql`ALTER TABLE program_registrations ADD COLUMN IF NOT EXISTS "lmsAddedAt" TIMESTAMPTZ`;
    ensured = true;
}

/**
 * Checks the LMS link typed in the admin form. Only a program page on our own LMS is accepted,
 * because the link is shown to the public. Returns '' when the box was left empty.
 */
export function parseLmsUrl(v: unknown): { url: string } | { error: string } {
    const raw = String(v ?? '').trim();
    if (!raw) return { url: '' };
    const error = 'LMS link: open the program in the LMS and copy its page link, like https://codesprintlabs-lms.vercel.app/programs/your-program';
    let u: URL;
    try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { return { error }; }
    const ours = u.hostname === 'codesprintlabs-lms.vercel.app' || /^(learn|lms)\.codesprintlabs\.com$/.test(u.hostname);
    const path = u.pathname.replace(/\/+$/, '');
    if (!ours || !/^https?:$/.test(u.protocol) || u.port || u.username || u.password || !/^\/programs\/[a-z0-9-]+$/i.test(path)) return { error };
    return { url: `https://${u.hostname}${path}` };
}

export function toList(v: any): string[] {
    if (!v) return [];
    let arr: any = v;
    if (typeof v === 'string') {
        try { arr = JSON.parse(v); } catch { arr = v.split(/\r?\n/); }
    }
    return Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean) : [];
}

/** Normalises a DB row for the API (stable id string, parsed highlights). */
export function formatProgram(p: any) {
    return {
        id: String(p.id),
        type: p.type,
        title: p.title,
        description: p.description || '',
        trainer: p.trainer || '',
        mode: p.mode || '',
        location: p.location || '',
        startDate: p.startDate || null,
        duration: p.duration || '',
        fee: p.fee || '',
        seats: p.seats ?? null,
        image: p.image || null,
        highlights: toList(p.highlights),
        lmsUrl: p.lmsUrl || '',
        isActive: p.isActive ?? true,
        isFeatured: p.isFeatured ?? false,
        order: p.order ?? 0,
        createdAt: p.created_at,
    };
}
