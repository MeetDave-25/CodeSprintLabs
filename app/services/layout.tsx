import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'IT Services — Websites, Shopify & Custom Software | CodeSprint Labs',
    description:
        'CodeSprint Labs is an IT company in Ahmedabad building websites, Shopify stores, custom software, mobile apps, UI/UX design and SEO for businesses and startups.',
    openGraph: {
        title: 'IT Services — Websites, Shopify & Custom Software | CodeSprint Labs',
        description: 'Websites, Shopify stores, custom software, mobile apps, UI/UX and SEO — built by CodeSprint Labs.',
    },
};

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
    return children;
}
