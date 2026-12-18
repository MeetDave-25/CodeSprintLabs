'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, FolderOpen } from 'lucide-react';
import type { PortfolioProject } from '@/lib/portfolio-shared';

function Cover({ p, className = '' }: { p: PortfolioProject; className?: string }) {
    if (p.coverImage) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={p.coverImage} alt={p.title} loading="lazy" className={`h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04] ${className}`} />;
    }
    // No image: a typographic cover so the card still looks intentional.
    return (
        <div className={`relative flex h-full w-full items-end overflow-hidden bg-ink-950 p-6 ${className}`}>
            <div className="absolute inset-0 opacity-[0.15] [background-image:linear-gradient(#c6ff2e_1px,transparent_1px),linear-gradient(90deg,#c6ff2e_1px,transparent_1px)] [background-size:32px_32px]" />
            <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-brand-400/30 blur-3xl transition-transform duration-700 group-hover:scale-125" />
            <span className="relative line-clamp-3 font-serif text-[34px] italic leading-[1.02] text-white/90 md:text-[44px]">
                {p.title}
            </span>
        </div>
    );
}

function Meta({ p, dark = false }: { p: PortfolioProject; dark?: boolean }) {
    const bits = [p.category, p.client, p.year].filter(Boolean);
    return <div className={`text-[13px] font-medium ${dark ? 'text-white/60' : 'text-ink-950/55'}`}>{bits.join(' · ')}</div>;
}

function TechChips({ stack, max = 4 }: { stack: string | null; max?: number }) {
    const items = (stack || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!items.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5">
            {items.slice(0, max).map((t) => (
                <span key={t} className="rounded-full border border-black/10 bg-white/60 px-2.5 py-0.5 text-[12px] text-ink-950/70">{t}</span>
            ))}
            {items.length > max && <span className="px-1 text-[12px] text-ink-950/50">+{items.length - max}</span>}
        </div>
    );
}

export default function ProjectGrid({ projects }: { projects: PortfolioProject[] }) {
    const categories = useMemo(
        () => Array.from(new Set(projects.map((p) => p.category).filter(Boolean))) as string[],
        [projects],
    );
    const [cat, setCat] = useState<string>('All');
    const visible = cat === 'All' ? projects : projects.filter((p) => p.category === cat);
    const featured = cat === 'All' ? visible.filter((p) => p.isFeatured) : [];
    const rest = visible.filter((p) => !featured.includes(p));

    if (projects.length === 0) {
        return (
            <div className="rounded-[28px] border border-dashed border-black/20 px-6 py-20 text-center">
                <FolderOpen size={32} className="mx-auto text-ink-950/40" />
                <p className="mt-4 text-lg font-semibold">Case studies are on their way</p>
                <p className="mx-auto mt-1 max-w-md text-cream-muted">
                    We are writing up our recent projects. Meanwhile, ask us for examples of work like yours.
                </p>
                <Link href="/services#enquiry" className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-medium text-white">
                    Ask for examples <ArrowUpRight size={15} />
                </Link>
            </div>
        );
    }

    return (
        <div>
            {categories.length > 1 && (
                <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Filter projects by category">
                    {['All', ...categories].map((c) => (
                        <button
                            key={c}
                            role="tab"
                            aria-selected={cat === c}
                            onClick={() => setCat(c)}
                            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                                cat === c ? 'bg-ink-950 text-white' : 'border border-black/15 bg-cream/60 hover:bg-white'
                            }`}
                        >
                            {c}
                            <span className={`ml-1.5 text-xs ${cat === c ? 'text-white/60' : 'text-ink-950/45'}`}>
                                {c === 'All' ? projects.length : projects.filter((p) => p.category === c).length}
                            </span>
                        </button>
                    ))}
                </div>
            )}

            <AnimatePresence mode="popLayout">
                {featured.map((p) => (
                    <motion.div key={`f-${p.id}`} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6">
                        <Link href={`/projects/${p.slug}`} className="group grid overflow-hidden rounded-[28px] bg-ink-950 text-white md:grid-cols-[1.4fr_1fr]">
                            <div className="aspect-[16/10] overflow-hidden md:aspect-auto md:min-h-[380px]"><Cover p={p} /></div>
                            <div className="flex flex-col justify-between gap-8 p-7 md:p-10">
                                <div>
                                    <span className="inline-flex rounded-full bg-brand-400 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-950">Featured</span>
                                    <div className="mt-4"><Meta p={p} dark /></div>
                                    <h2 className="mt-2 text-[30px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[38px]">{p.title}</h2>
                                    {p.summary && <p className="mt-3 text-white/65">{p.summary}</p>}
                                </div>
                                <span className="inline-flex items-center gap-2 text-sm font-medium text-brand-400">
                                    Read the case study
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-400 text-ink-950 transition-transform group-hover:rotate-45"><ArrowUpRight size={14} /></span>
                                </span>
                            </div>
                        </Link>
                    </motion.div>
                ))}
            </AnimatePresence>

            <motion.div layout className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <AnimatePresence mode="popLayout">
                    {rest.map((p) => (
                        <motion.div key={p.id} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }}>
                            <Link href={`/projects/${p.slug}`} className="group block h-full overflow-hidden rounded-[22px] border border-black/10 bg-white/50 transition-colors hover:bg-white">
                                <div className="aspect-[16/10] overflow-hidden"><Cover p={p} /></div>
                                <div className="p-5">
                                    <Meta p={p} />
                                    <div className="mt-1.5 flex items-start justify-between gap-3">
                                        <h3 className="text-[20px] font-semibold leading-snug tracking-[-0.02em]">{p.title}</h3>
                                        <ArrowUpRight size={18} className="mt-1 shrink-0 text-ink-950/40 transition-all group-hover:rotate-45 group-hover:text-ink-950" />
                                    </div>
                                    {p.summary && <p className="mt-2 line-clamp-2 text-[15px] text-cream-muted">{p.summary}</p>}
                                    <div className="mt-4"><TechChips stack={p.techStack} /></div>
                                </div>
                            </Link>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </motion.div>
        </div>
    );
}

export { Cover, Meta, TechChips };
