import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Check, ExternalLink, Github } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { Cover, Meta } from '@/components/projects/ProjectGrid';
import { getPublishedProject } from '@/lib/portfolio-queries';
import { safeUrl } from '@/lib/safe-url';

export const dynamic = 'force-dynamic';

const container = 'mx-auto max-w-[1200px] px-5 md:px-8';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
    const data = await getPublishedProject(params.slug).catch(() => null);
    if (!data) return { title: 'Project not found' };
    const p = data.project;
    return {
        title: `${p.title} — Our Work`,
        description: p.summary || `${p.title}, a ${p.category || 'project'} by CodeSprint Labs.`,
        openGraph: p.coverImage && p.coverImage.startsWith('http') ? { images: [p.coverImage] } : undefined,
    };
}

export default async function ProjectDetailPage({ params }: { params: { slug: string } }) {
    const data = await getPublishedProject(params.slug).catch(() => null);
    if (!data) notFound();
    const { project: p, more } = data;
    const stack = (p.techStack || '').split(',').map((s) => s.trim()).filter(Boolean);

    return (
        <div className="min-h-screen bg-cream text-ink-950">
            <Header variant="light" />

            <article className="pt-28 pb-20">
                <div className={container}>
                    <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-ink-950/60 hover:text-ink-950">
                        <ArrowLeft size={15} /> All work
                    </Link>

                    <header className="mt-6 max-w-4xl">
                        <Meta p={p} />
                        <h1 className="mt-3 text-[38px] font-bold leading-[1.04] tracking-[-0.045em] md:text-[60px]">{p.title}</h1>
                        {p.summary && <p className="mt-4 max-w-2xl text-[18px] leading-relaxed text-cream-muted">{p.summary}</p>}
                        {(p.liveUrl || p.repoUrl) && (
                            <div className="mt-6 flex flex-wrap gap-3">
                                {p.liveUrl && (
                                    <a href={safeUrl(p.liveUrl)} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-2 rounded-full bg-ink-950 py-2.5 pl-5 pr-2 text-sm font-medium text-white">
                                        Visit live
                                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-400 text-ink-950 transition-transform group-hover:rotate-45"><ArrowUpRight size={14} /></span>
                                    </a>
                                )}
                                {p.repoUrl && (
                                    <a href={safeUrl(p.repoUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-black/20 px-5 py-2.5 text-sm font-medium hover:bg-white">
                                        <Github size={15} /> Source code
                                    </a>
                                )}
                            </div>
                        )}
                    </header>

                    <div className="group mt-10 aspect-[16/9] overflow-hidden rounded-[28px] border border-black/10">
                        <Cover p={p} />
                    </div>

                    <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_320px]">
                        <div>
                            {p.description ? (
                                <div className="max-w-2xl whitespace-pre-line text-[17px] leading-[1.75] text-ink-950/80">{p.description}</div>
                            ) : (
                                <p className="text-cream-muted">The full case study is coming soon.</p>
                            )}
                        </div>
                        <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
                            {p.highlights.length > 0 && (
                                <div>
                                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-950/50">Highlights</h2>
                                    <ul className="mt-3 space-y-2.5">
                                        {p.highlights.map((h) => (
                                            <li key={h} className="flex gap-2.5 text-[15px]">
                                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-400"><Check size={12} strokeWidth={3} /></span>
                                                {h}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {stack.length > 0 && (
                                <div>
                                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-950/50">Built with</h2>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {stack.map((t) => (
                                            <span key={t} className="rounded-full border border-black/10 bg-white/70 px-3 py-1 text-sm">{t}</span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <dl className="grid grid-cols-2 gap-4 border-t border-black/10 pt-6 text-sm">
                                {p.category && (<div><dt className="text-ink-950/50">Type</dt><dd className="mt-0.5 font-medium">{p.category}</dd></div>)}
                                {p.year && (<div><dt className="text-ink-950/50">Year</dt><dd className="mt-0.5 font-medium">{p.year}</dd></div>)}
                                {p.client && (<div className="col-span-2"><dt className="text-ink-950/50">Client</dt><dd className="mt-0.5 font-medium">{p.client}</dd></div>)}
                            </dl>
                            {p.liveUrl && (
                                <a href={safeUrl(p.liveUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4">
                                    {p.liveUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')} <ExternalLink size={13} />
                                </a>
                            )}
                        </aside>
                    </div>
                </div>
            </article>

            {more.length > 0 && (
                <section className="pb-24">
                    <div className={container}>
                        <div className="flex items-end justify-between">
                            <h2 className="text-[28px] font-bold tracking-[-0.035em]">More work</h2>
                            <Link href="/projects" className="text-sm font-medium underline underline-offset-4">See all</Link>
                        </div>
                        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {more.map((m) => (
                                <Link key={m.id} href={`/projects/${m.slug}`} className="group block overflow-hidden rounded-[22px] border border-black/10 bg-white/50 hover:bg-white">
                                    <div className="aspect-[16/10] overflow-hidden"><Cover p={m} /></div>
                                    <div className="p-5">
                                        <Meta p={m} />
                                        <h3 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em]">{m.title}</h3>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <section className="pb-24">
                <div className={container}>
                    <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-ink-950 p-8 text-white md:flex-row md:items-center md:p-12">
                        <h2 className="max-w-xl text-[28px] font-bold leading-tight tracking-[-0.035em] md:text-[36px]">
                            Want something like this for your business?
                        </h2>
                        <Link href="/services#enquiry" className="group inline-flex items-center gap-2 rounded-full bg-brand-400 py-3 pl-6 pr-2.5 text-[15px] font-semibold text-ink-950">
                            Start a project
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-950 text-brand-400 transition-transform group-hover:rotate-45"><ArrowUpRight size={16} /></span>
                        </Link>
                    </div>
                </div>
            </section>

            <Footer />
        </div>
    );
}
