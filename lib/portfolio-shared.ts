/** Client-safe portfolio types and constants (no database imports). */

export const PORTFOLIO_CATEGORIES = [
    'Website',
    'SaaS',
    'AI solution',
    'AI content',
    'Mobile app',
    'E-commerce',
    'Custom software',
    'Internship project',
] as const;

export interface PortfolioProject {
    id: number;
    slug: string;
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
    sourceProjectId: number | null;
    created_at: string;
    updated_at: string;
}
