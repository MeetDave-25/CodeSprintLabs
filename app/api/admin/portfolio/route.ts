import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { ensurePortfolioSchema, formatPortfolio, uniqueSlug, validatePortfolio } from '@/lib/portfolio';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        await ensurePortfolioSchema();
        const rows = await sql`
            SELECT * FROM portfolio_projects
            ORDER BY "isFeatured" DESC, "order" ASC, created_at DESC
        `;
        return NextResponse.json({ status: 'success', data: rows.map(formatPortfolio) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to load portfolio' }, { status: 500 });
    }
}

/**
 * Creates a portfolio project. With { fromInternshipProject: id } it creates an
 * unpublished draft pre-filled from that internship project instead.
 */
export async function POST(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));

    try {
        await ensurePortfolioSchema();

        let input: any = body;
        let sourceProjectId: number | null = null;
        if (body?.fromInternshipProject) {
            await ensureInternshipProjectsSchema();
            const src = await sql`
                SELECT p.*, i.title AS "internshipTitle"
                FROM internship_projects p
                LEFT JOIN internships i ON i.id::text = p."internshipId"
                WHERE p.id = ${Number(body.fromInternshipProject) || 0} LIMIT 1
            `;
            if (src.length === 0) return NextResponse.json({ message: 'Internship project not found' }, { status: 404 });
            const existing = await sql`SELECT id FROM portfolio_projects WHERE "sourceProjectId" = ${src[0].id} LIMIT 1`;
            if (existing.length) {
                return NextResponse.json({ status: 'success', data: { id: existing[0].id }, existing: true });
            }
            sourceProjectId = src[0].id;
            input = {
                title: src[0].title,
                category: 'Internship project',
                summary: src[0].internshipTitle ? `Built by interns in the ${src[0].internshipTitle}.` : null,
                description: src[0].description,
                techStack: src[0].techStack,
                repoUrl: src[0].repoUrl,
                year: new Date().getFullYear(),
                isPublished: false,
            };
        }

        const parsed = validatePortfolio(input);
        if (!parsed.ok) return NextResponse.json({ message: parsed.message }, { status: 422 });
        const p = parsed.value;
        const slug = await uniqueSlug(p.title);

        const rows = await sql`
            INSERT INTO portfolio_projects
                (slug, title, category, client, summary, description, "techStack", "coverImage",
                 "liveUrl", "repoUrl", year, highlights, "isPublished", "isFeatured", "order", "sourceProjectId")
            VALUES
                (${slug}, ${p.title}, ${p.category}, ${p.client}, ${p.summary}, ${p.description}, ${p.techStack},
                 ${p.coverImage}, ${p.liveUrl}, ${p.repoUrl}, ${p.year}, ${JSON.stringify(p.highlights)}::jsonb,
                 ${p.isPublished}, ${p.isFeatured}, ${p.order}, ${sourceProjectId})
            RETURNING *
        `;
        return NextResponse.json({ status: 'success', data: formatPortfolio(rows[0]) }, { status: 201 });
    } catch (error: any) {
        console.error('Create portfolio project failed:', error);
        return NextResponse.json({ message: 'Failed to create project' }, { status: 500 });
    }
}
