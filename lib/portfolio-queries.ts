import sql from '@/lib/db';
import { ensurePortfolioSchema, formatPortfolio } from '@/lib/portfolio';
import type { PortfolioProject } from '@/lib/portfolio-shared';

/** Published projects for the public pages. Returns [] if the database is unavailable. */
export async function getPublishedProjects(): Promise<PortfolioProject[]> {
    try {
        await ensurePortfolioSchema();
        const rows = await sql`
            SELECT * FROM portfolio_projects
            WHERE "isPublished" = true
            ORDER BY "isFeatured" DESC, "order" ASC, COALESCE(year, 0) DESC, created_at DESC
        `;
        return rows.map(formatPortfolio);
    } catch (e) {
        console.error('getPublishedProjects failed:', e);
        return [];
    }
}

export async function getPublishedProject(slug: string) {
    await ensurePortfolioSchema();
    const rows = await sql`
        SELECT * FROM portfolio_projects
        WHERE slug = ${slug.slice(0, 100)} AND "isPublished" = true
        LIMIT 1
    `;
    if (rows.length === 0) return null;
    const project = formatPortfolio(rows[0]);
    const more = await sql`
        SELECT * FROM portfolio_projects
        WHERE "isPublished" = true AND id <> ${project.id}
        ORDER BY (category IS NOT DISTINCT FROM ${project.category}) DESC, "isFeatured" DESC, "order" ASC, created_at DESC
        LIMIT 3
    `;
    return { project, more: more.map(formatPortfolio) };
}
