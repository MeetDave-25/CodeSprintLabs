'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Globe, ShoppingCart, Code2, Smartphone, PenTool, TrendingUp, Layers, Sparkles, Bot, WandSparkles, Image as ImageIcon, Video, AudioLines, ArrowUpRight, Check } from 'lucide-react';
import { SITE_SERVICES, type SiteService } from '@/lib/site-services';
import { cn } from '@/lib/utils';

const container = 'mx-auto max-w-[1200px] px-5 md:px-8';

const ICONS = {
    globe: Globe,
    cart: ShoppingCart,
    code: Code2,
    phone: Smartphone,
    pen: PenTool,
    trend: TrendingUp,
    layers: Layers,
    sparkles: Sparkles,
    bot: Bot,
    wand: WandSparkles,
} as const;

const MEDIA = [
    { label: 'Image', icon: ImageIcon },
    { label: 'Video', icon: Video },
    { label: 'Audio', icon: AudioLines },
];

function FeaturedServiceCard({ service, index }: { service: SiteService; index: number }) {
    const Icon = ICONS[service.icon];
    return (
        <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.4, delay: index * 0.06 }}
            className="relative overflow-hidden rounded-[28px] bg-ink-950 p-7 text-white sm:col-span-2 md:p-10 lg:col-span-3"
        >
            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(198,255,46,0.35),transparent)]" />
            <div className="relative grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
                <div>
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-400 text-ink-950">
                            <Icon size={21} />
                        </span>
                        <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-brand-400">New · AI studio</span>
                    </div>
                    <h3 className="mt-5 text-[28px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[36px]">{service.title}</h3>
                    <p className="mt-2 text-[15px] font-medium text-brand-400">{service.tagline}</p>
                    <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/65 md:text-[16px]">{service.description}</p>
                    <div className="mt-6 flex flex-wrap gap-2">
                        {MEDIA.map(({ label, icon: M }) => (
                            <span key={label} className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-4 py-2 text-[13px] font-medium">
                                <M size={15} className="text-brand-400" /> {label}
                            </span>
                        ))}
                    </div>
                </div>
                <ul className="grid content-center gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    {service.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2.5 rounded-2xl bg-white/[0.05] px-4 py-3 text-[14px] text-white/85">
                            <Check size={15} className="mt-0.5 shrink-0 rounded-full bg-brand-400 p-0.5 text-ink-950" strokeWidth={3} /> {b}
                        </li>
                    ))}
                </ul>
            </div>
        </motion.div>
    );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
    return (
        <div className="inline-flex items-center gap-2 rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-ink-950/70">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-400 ring-1 ring-ink-950/20" /> {children}
        </div>
    );
}

export function ServiceCard({ service, index = 0, detailed = false }: { service: SiteService; index?: number; detailed?: boolean }) {
    if (service.featured) return <FeaturedServiceCard service={service} index={index} />;
    const Icon = ICONS[service.icon];
    return (
        <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.4, delay: index * 0.06 }}
            className="group flex h-full flex-col rounded-2xl border border-black/10 bg-[#fffdf7] p-6 shadow-[0_1px_0_rgba(0,0,0,0.04),0_14px_30px_-18px_rgba(0,0,0,0.3)] transition-transform hover:-translate-y-1"
        >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink-950 text-brand-400">
                <Icon size={21} />
            </span>
            <h3 className="mt-4 text-[19px] font-semibold tracking-[-0.01em] text-ink-950">{service.title}</h3>
            <p className="mt-1 text-[13px] font-medium text-brand-600">{service.tagline}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-cream-muted">{service.description}</p>
            {detailed && (
                <ul className="mt-4 space-y-2">
                    {service.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2 text-[14px] text-ink-950/80">
                            <Check size={15} className="mt-0.5 shrink-0 rounded-full bg-brand-400 p-0.5 text-ink-950" strokeWidth={3} /> {b}
                        </li>
                    ))}
                </ul>
            )}
        </motion.div>
    );
}

/** Services section for the landing page. */
export function Services({ className }: { className?: string }) {
    return (
        <section className={cn('bg-cream py-24 md:py-28', className)} id="services">
            <div className={container}>
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end"
                >
                    <div>
                        <Eyebrow>What we build</Eyebrow>
                        <h2 className="mt-5 max-w-2xl text-[40px] font-bold leading-[1] tracking-[-0.045em] text-ink-950 md:text-[60px]">
                            An IT studio that <span className="font-serif font-normal italic tracking-[-0.02em]">ships.</span>
                        </h2>
                    </div>
                    <p className="max-w-xs text-[16px] leading-relaxed text-cream-muted">
                        Websites, SaaS products, custom AI, AI brand content, Shopify stores and apps — built for businesses, startups and founders.
                    </p>
                </motion.div>

                <div className="grid grid-flow-row-dense gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {SITE_SERVICES.map((s, i) => (
                        <ServiceCard key={s.slug} service={s} index={i} />
                    ))}
                </div>

                <div className="mt-10 flex flex-wrap items-center gap-3">
                    <Link
                        href="/services"
                        className="group inline-flex items-center gap-2 rounded-full bg-ink-950 py-3 pl-6 pr-2.5 text-[15px] font-medium text-white transition-colors hover:bg-ink-800"
                    >
                        All services & pricing
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-400 text-ink-950 transition-transform group-hover:rotate-45">
                            <ArrowUpRight size={16} />
                        </span>
                    </Link>
                    <Link
                        href="/services#enquiry"
                        className="rounded-full border border-black/20 bg-cream/70 px-6 py-3 text-[15px] font-medium transition-colors hover:bg-white"
                    >
                        Start a project
                    </Link>
                </div>
            </div>
        </section>
    );
}

export default Services;
