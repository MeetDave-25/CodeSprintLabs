import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ProjectGrid from '@/components/projects/ProjectGrid';
import { getPublishedProjects } from '@/lib/portfolio-queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Our Work — Websites, SaaS, AI & Apps we have built',
    description:
        'Selected projects by CodeSprint Labs: websites, SaaS products, custom AI solutions, AI-generated brand content, e-commerce stores and mobile apps.',
};

const container = 'mx-auto max-w-[1200px] px-5 md:px-8';

export default async function ProjectsPage() {
    const projects = await getPublishedProjects();

    return (
        <div className="min-h-screen bg-cream text-ink-950">
            <Header variant="light" />

            <section className="pt-32 pb-12">
                <div className={container}>
                    <div className="inline-flex items-center gap-2 rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-ink-950/70">
                        <span className="h-1.5 w-1.5 rounded-full bg-brand-400 ring-1 ring-ink-950/20" /> Our work
                    </div>
                    <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
                        <h1 className="max-w-3xl text-[42px] font-bold leading-[1.03] tracking-[-0.045em] md:text-[66px]">
                            Things we have{' '}
                            <span className="font-serif font-normal italic tracking-[-0.02em]">shipped.</span>
                        </h1>
                        <p className="max-w-sm text-[16px] leading-relaxed text-cream-muted">
                            Websites, SaaS products, AI solutions and apps built by our team, and by our interns
                            working on real briefs.
                        </p>
                    </div>
                </div>
            </section>

            <section className="pb-24">
                <div className={container}>
                    <ProjectGrid projects={projects} />
                </div>
            </section>

            <section className="pb-24">
                <div className={container}>
                    <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-ink-950 p-8 text-white md:flex-row md:items-center md:p-12">
                        <div>
                            <h2 className="text-[30px] font-bold leading-tight tracking-[-0.035em] md:text-[40px]">
                                Have something to build?
                            </h2>
                            <p className="mt-2 max-w-md text-white/60">Tell us the goal and the deadline. We reply within a working day.</p>
                        </div>
                        <Link href="/services#enquiry" className="group inline-flex items-center gap-2 rounded-full bg-brand-400 py-3 pl-6 pr-2.5 text-[15px] font-semibold text-ink-950">
                            Start a project
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-950 text-brand-400 transition-transform group-hover:rotate-45">
                                <ArrowUpRight size={16} />
                            </span>
                        </Link>
                    </div>
                </div>
            </section>

            <Footer />
        </div>
    );
}
