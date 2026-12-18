import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'IT Services — Websites, SaaS, AI & Apps',
    description:
        'CodeSprint Labs is an IT company in Ahmedabad building websites, SaaS products, custom generative and agentic AI, AI image, video and audio for brands, Shopify stores, custom software, mobile apps, UI/UX design and SEO.',
    openGraph: {
        title: 'IT Services — Websites, SaaS, AI & Apps | CodeSprint Labs',
        description: 'Websites, SaaS, custom AI (generative & agentic), Shopify, mobile apps, UI/UX and SEO — built by CodeSprint Labs.',
    },
};

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
    return children;
}
