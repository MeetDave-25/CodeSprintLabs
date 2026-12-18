import sql from '@/lib/db';

/** Public portfolio of projects CodeSprint Labs has built (client work, products, internship projects). */

export { PORTFOLIO_CATEGORIES } from '@/lib/portfolio-shared';
import type { PortfolioProject } from '@/lib/portfolio-shared';
export type { PortfolioProject };

let ensured = false;

export async function ensurePortfolioSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS portfolio_projects (
            id SERIAL PRIMARY KEY,
            slug TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            category TEXT,
            client TEXT,
            summary TEXT,
            description TEXT,
            "techStack" TEXT,
            "coverImage" TEXT,
            "liveUrl" TEXT,
            "repoUrl" TEXT,
            year INTEGER,
            highlights JSONB DEFAULT '[]'::jsonb,
            "isPublished" BOOLEAN DEFAULT false,
            "isFeatured" BOOLEAN DEFAULT false,
            "order" INTEGER DEFAULT 0,
            "sourceProjectId" INTEGER,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    ensured = true;
}

export interface PortfolioInput {
    title: string;
    category: string | null;
    client: string | null;
    summary: string | null;
    description: string | null;
    techStack: string | null;
    coverImage: string | null;
    liveUrl: string | null;
    repoUrl: string | null;
    year: number | null;
    highlights: string[];
    isPublished: boolean;
    isFeatured: boolean;
    order: number;
}

function clean(v: any, max: number): string | null {
    if (v === undefined || v === null) return null;
    const s = String(v).trim().slice(0, max);
    return s || null;
}

const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v);
/** Cover images may be external URLs or images uploaded through the admin (served from /api/public/files/...). */
const isImageRef = (v: string) => isUrl(v) || /^\/api\/public\/files\/[0-9a-f-]{36}$/i.test(v);

export function validatePortfolio(body: any): { ok: true; value: PortfolioInput } | { ok: false; message: string } {
    const title = clean(body?.title, 160);
    if (!title) return { ok: false, message: 'Project title is required' };

    const liveUrl = clean(body?.liveUrl, 500);
    const repoUrl = clean(body?.repoUrl, 500);
    const coverImage = clean(body?.coverImage, 500);
    if (liveUrl && !isUrl(liveUrl)) return { ok: false, message: 'Live link must start with http:// or https://' };
    if (repoUrl && !isUrl(repoUrl)) return { ok: false, message: 'Repository link must start with http:// or https://' };
    if (coverImage && !isImageRef(coverImage)) return { ok: false, message: 'Cover image must be an uploaded image or an https:// link' };

    const yearNum = Number(body?.year);
    const year = Number.isInteger(yearNum) && yearNum >= 2000 && yearNum <= 2100 ? yearNum : null;

    let highlights: string[] = [];
    if (Array.isArray(body?.highlights)) highlights = body.highlights;
    else if (typeof body?.highlights === 'string') highlights = body.highlights.split(/\r?\n/);
    highlights = highlights.map((h) => String(h).trim().slice(0, 200)).filter(Boolean).slice(0, 12);

    return {
        ok: true,
        value: {
            title,
            category: clean(body?.category, 60),
            client: clean(body?.client, 120),
            summary: clean(body?.summary, 300),
            description: clean(body?.description, 8000),
            techStack: clean(body?.techStack, 300),
            coverImage,
            liveUrl,
            repoUrl,
            year,
            highlights,
            isPublished: !!body?.isPublished,
            isFeatured: !!body?.isFeatured,
            order: Number.isInteger(Number(body?.order)) ? Number(body.order) : 0,
        },
    };
}

export function slugify(title: string) {
    return title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 70) || 'project';
}

/** A slug based on the title that no other project uses. */
export async function uniqueSlug(title: string, exceptId?: number) {
    const base = slugify(title);
    const rows = await sql`
        SELECT slug FROM portfolio_projects
        WHERE (slug = ${base} OR slug LIKE ${base + '-%'})
          AND (${exceptId ?? null}::int IS NULL OR id <> ${exceptId ?? null}::int)
    `;
    const taken = new Set(rows.map((r: any) => r.slug));
    if (!taken.has(base)) return base;
    for (let i = 2; i < 1000; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
    return `${base}-${Date.now()}`;
}

export function toHighlights(v: any): string[] {
    if (Array.isArray(v)) return v.map(String);
    if (typeof v === 'string') {
        try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
    }
    return [];
}

export function formatPortfolio(r: any): PortfolioProject {
    return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        category: r.category,
        client: r.client,
        summary: r.summary,
        description: r.description,
        techStack: r.techStack,
        coverImage: r.coverImage,
        liveUrl: r.liveUrl,
        repoUrl: r.repoUrl,
        year: r.year,
        highlights: toHighlights(r.highlights),
        isPublished: !!r.isPublished,
        isFeatured: !!r.isFeatured,
        order: r.order ?? 0,
        sourceProjectId: r.sourceProjectId ?? null,
        created_at: r.created_at,
        updated_at: r.updated_at,
    };
}

