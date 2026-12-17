'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Presentation, GraduationCap, Clock, MapPin, Calendar, Users, ArrowRight } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import Button from '@/components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import api from '@/lib/api';

interface Program {
    id: string;
    type: 'workshop' | 'fdp';
    title: string;
    description: string;
    trainer: string;
    mode: string;
    location: string;
    startDate: string | null;
    duration: string;
    fee: string;
    seats: number | null;
    image: string | null;
}

const TABS = [
    { key: 'workshop', label: 'Workshops', icon: Presentation },
    { key: 'fdp', label: 'Faculty Development Programs', icon: GraduationCap },
] as const;

const fmtDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

function ProgramsInner() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const typeParam = searchParams.get('type');
    const active: 'workshop' | 'fdp' = typeParam === 'fdp' ? 'fdp' : 'workshop';

    const [programs, setPrograms] = useState<Program[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        api.get(`/programs?type=${active}`)
            .then((res) => setPrograms(res.data?.data || []))
            .catch(() => setPrograms([]))
            .finally(() => setLoading(false));
    }, [active]);

    const activeTab = TABS.find((t) => t.key === active)!;

    return (
        <div className="min-h-screen">
            <Header />

            <section className="pt-32 pb-10 relative overflow-hidden">
                <div className="container mx-auto px-4 text-center max-w-3xl">
                    <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-5xl md:text-6xl font-bold mb-5">
                        Workshops & <span className="gradient-text">FDP</span>
                    </motion.h1>
                    <p className="text-xl text-gray-400">
                        Hands-on workshops and Faculty Development Programs by CodeSprint Labs — practical, industry-oriented and led by experienced trainers.
                    </p>
                </div>
            </section>

            {/* Tabs */}
            <section className="pb-10">
                <div className="container mx-auto px-4">
                    <div className="flex flex-wrap justify-center gap-3">
                        {TABS.map((t) => {
                            const isActive = t.key === active;
                            return (
                                <button
                                    key={t.key}
                                    onClick={() => router.push(`/programs?type=${t.key}`)}
                                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full transition-all ${isActive ? 'bg-brand-400 text-ink-950 font-semibold' : 'bg-white/5 text-gray-400 hover:bg-white/10'}`}
                                >
                                    <t.icon size={18} /> {t.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Grid */}
            <section className="pb-24">
                <div className="container mx-auto px-4">
                    {loading ? (
                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-80 rounded-xl bg-white/5 animate-pulse" />
                            ))}
                        </div>
                    ) : programs.length === 0 ? (
                        <div className="text-center py-20">
                            <activeTab.icon className="mx-auto text-gray-600 mb-4" size={48} />
                            <p className="text-xl text-gray-400">No {activeTab.label.toLowerCase()} available right now.</p>
                            <p className="text-gray-500 mt-2">Please check back soon or <Link href="/contact" className="text-brand-400 hover:underline">contact us</Link>.</p>
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {programs.map((p, index) => (
                                <motion.div key={p.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }}>
                                    <Card hover3d glow className="h-full flex flex-col">
                                        <div className="h-44 rounded-t-xl overflow-hidden bg-gradient-to-br from-brand-400/30 to-purple-500/30 flex items-center justify-center">
                                            {p.image ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={p.image} alt={p.title} className="w-full h-full object-cover" />
                                            ) : (
                                                <activeTab.icon size={56} className="text-white/70" />
                                            )}
                                        </div>
                                        <CardHeader>
                                            <div className="flex items-center gap-2 mb-2 text-xs">
                                                <span className="px-2.5 py-1 rounded-full bg-brand-400/15 text-brand-400 font-semibold uppercase tracking-wide">
                                                    {p.type === 'fdp' ? 'FDP' : 'Workshop'}
                                                </span>
                                                {fmtDate(p.startDate) && (
                                                    <span className="flex items-center gap-1 text-gray-400"><Calendar size={13} /> {fmtDate(p.startDate)}</span>
                                                )}
                                            </div>
                                            <CardTitle>{p.title}</CardTitle>
                                            <CardDescription>{p.description}</CardDescription>
                                        </CardHeader>
                                        <CardContent className="mt-auto">
                                            <div className="space-y-1.5 text-sm text-gray-400 mb-4">
                                                {p.trainer && <div className="flex items-center gap-2"><Users size={15} /> {p.trainer}</div>}
                                                {p.duration && <div className="flex items-center gap-2"><Clock size={15} /> {p.duration}</div>}
                                                {(p.mode || p.location) && <div className="flex items-center gap-2"><MapPin size={15} /> {[p.mode, p.location].filter(Boolean).join(' · ')}</div>}
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <div className="text-sm font-semibold text-white">{p.fee ? p.fee : 'Free'}</div>
                                                <Link href={`/programs/${p.id}`}>
                                                    <Button variant="primary">Details <ArrowRight size={16} className="ml-1" /></Button>
                                                </Link>
                                            </div>
                                        </CardContent>
                                    </Card>
                                </motion.div>
                            ))}
                        </div>
                    )}
                </div>
            </section>

            <Footer />
        </div>
    );
}

export default function ProgramsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen" />}>
            <ProgramsInner />
        </Suspense>
    );
}
