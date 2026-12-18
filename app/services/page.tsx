'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight, Mail, MessageCircle, CheckCircle2, Check } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { ServiceCard } from '@/components/home/Services';
import { SITE_SERVICES, SERVICE_OPTIONS, WHATSAPP_NUMBER, CONTACT_EMAIL } from '@/lib/site-services';
import api from '@/lib/api';

const container = 'mx-auto max-w-[1200px] px-5 md:px-8';

const STEPS = [
    { n: '01', t: 'Talk it through', d: 'You tell us the goal, the audience and the deadline. We ask the awkward questions early.' },
    { n: '02', t: 'Scope & quote', d: 'A written scope with what is included, the timeline and a fixed price — no surprises.' },
    { n: '03', t: 'Build & review', d: 'We build in short cycles and show you working software, not status reports.' },
    { n: '04', t: 'Launch & support', d: 'We ship it, hand over the code and stay available for changes and fixes.' },
];

export default function ServicesPage() {
    const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', service: SERVICE_OPTIONS[0], budget: '', message: '' });
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!form.name.trim() || !form.email.trim()) {
            setError('Please enter your name and email.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post('/enquiries', form);
            setDone(true);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Could not send. Please try again or email us directly.');
        } finally {
            setSubmitting(false);
        }
    };

    const waText = encodeURIComponent('Hi CodeSprint Labs, I would like to discuss a project.');

    return (
        <div className="min-h-screen bg-cream text-ink-950">
            <Header variant="light" />

            {/* Hero */}
            <section className="pt-32 pb-16">
                <div className={container}>
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-ink-950/70">
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-400 ring-1 ring-ink-950/20" /> Services
                        </div>
                        <h1 className="mt-5 text-[42px] font-bold leading-[1.03] tracking-[-0.045em] md:text-[66px]">
                            We build the software{' '}
                            <span className="font-serif font-normal italic tracking-[-0.02em]">your business runs on.</span>
                        </h1>
                        <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-cream-muted md:text-[18px]">
                            CodeSprint Labs is an IT company in Ahmedabad. We design and build websites, SaaS products, custom AI solutions (generative and
                            agentic AI), AI-generated images, video and audio for your brand, Shopify stores, custom software and mobile apps for businesses, startups and founders — and we train the next generation of developers through our
                            internships, courses, workshops and FDP.
                        </p>
                        <div className="mt-7 flex flex-wrap items-center gap-3">
                            <a href="#enquiry" className="group inline-flex items-center gap-2 rounded-full bg-ink-950 py-3 pl-6 pr-2.5 text-[15px] font-medium text-white transition-colors hover:bg-ink-800">
                                Start a project
                                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-400 text-ink-950 transition-transform group-hover:rotate-45"><ArrowUpRight size={16} /></span>
                            </a>
                            <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-cream/70 px-6 py-3 text-[15px] font-medium transition-colors hover:bg-white">
                                <MessageCircle size={16} /> WhatsApp
                            </a>
                            <a href={`mailto:${CONTACT_EMAIL}?subject=Project%20enquiry`}
                                className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-cream/70 px-6 py-3 text-[15px] font-medium transition-colors hover:bg-white">
                                <Mail size={16} /> Email us
                            </a>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Services grid */}
            <section className="pb-24">
                <div className={container}>
                    <div className="grid grid-flow-row-dense gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {SITE_SERVICES.map((s, i) => (
                            <ServiceCard key={s.slug} service={s} index={i} detailed />
                        ))}
                    </div>
                </div>
            </section>

            {/* How we work */}
            <section className="bg-ink-950 py-24 text-white md:py-28">
                <div className={container}>
                    <h2 className="max-w-2xl text-[36px] font-bold leading-[1.05] tracking-[-0.04em] md:text-[52px]">
                        How we <span className="font-serif font-normal italic tracking-[-0.02em] text-brand-400">work.</span>
                    </h2>
                    <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {STEPS.map((s, i) => (
                            <motion.div key={s.n} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
                                <div className="text-[13px] font-semibold text-brand-400">{s.n}</div>
                                <div className="mt-2 text-[19px] font-semibold">{s.t}</div>
                                <p className="mt-2 text-[15px] leading-relaxed text-white/60">{s.d}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Enquiry */}
            <section id="enquiry" className="py-24 md:py-28">
                <div className={container}>
                    <div className="grid gap-10 lg:grid-cols-2">
                        <div>
                            <h2 className="text-[36px] font-bold leading-[1.05] tracking-[-0.04em] md:text-[52px]">
                                Tell us about <span className="font-serif font-normal italic tracking-[-0.02em]">your project.</span>
                            </h2>
                            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-cream-muted">
                                Share a few details and we will come back with next steps, a timeline and a clear quote. Prefer to talk first?
                                WhatsApp or email us — whatever is easier.
                            </p>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`} target="_blank" rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-white px-5 py-2.5 text-[14px] font-medium transition-colors hover:bg-cream-2">
                                    <MessageCircle size={15} /> Chat on WhatsApp
                                </a>
                                <a href={`mailto:${CONTACT_EMAIL}?subject=Project%20enquiry`}
                                    className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-white px-5 py-2.5 text-[14px] font-medium transition-colors hover:bg-cream-2">
                                    <Mail size={15} /> {CONTACT_EMAIL}
                                </a>
                                <Link href="/contact" className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-white px-5 py-2.5 text-[14px] font-medium transition-colors hover:bg-cream-2">
                                    Contact page
                                </Link>
                            </div>
                            <ul className="mt-8 space-y-2">
                                {['Written scope and fixed quote', 'You own the code', 'Support after launch'].map((t) => (
                                    <li key={t} className="flex items-center gap-2 text-[15px] text-ink-950/80">
                                        <Check size={15} className="rounded-full bg-brand-400 p-0.5 text-ink-950" strokeWidth={3} /> {t}
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="rounded-2xl border border-black/10 bg-[#fffdf7] p-6 shadow-[0_14px_30px_-18px_rgba(0,0,0,0.3)] md:p-8">
                            {done ? (
                                <div className="py-10 text-center">
                                    <CheckCircle2 size={48} className="mx-auto mb-4 text-brand-600" />
                                    <h3 className="text-xl font-bold">Thanks — we have your enquiry.</h3>
                                    <p className="mt-2 text-cream-muted">Our team will get back to you shortly at {form.email}.</p>
                                </div>
                            ) : (
                                <form onSubmit={submit} className="space-y-4">
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Field label="Your name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Full name" />
                                        <Field label="Email *" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="you@company.com" />
                                        <Field label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} placeholder="+91 ..." />
                                        <Field label="Company" value={form.company} onChange={(v) => setForm({ ...form, company: v })} placeholder="Business name" />
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium">Service needed</label>
                                            <select value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })}
                                                className="w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-ink-950">
                                                {SERVICE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                                            </select>
                                        </div>
                                        <Field label="Budget (optional)" value={form.budget} onChange={(v) => setForm({ ...form, budget: v })} placeholder="e.g. ₹25,000 – ₹50,000" />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium">Project details</label>
                                        <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={4}
                                            placeholder="What are you building, and by when?"
                                            className="w-full resize-none rounded-lg border border-black/15 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-ink-950" />
                                    </div>
                                    {error && <p className="text-sm text-red-600">{error}</p>}
                                    <button type="submit" disabled={submitting}
                                        className="w-full rounded-full bg-ink-950 py-3 text-[15px] font-medium text-white transition-colors hover:bg-ink-800 disabled:opacity-60">
                                        {submitting ? 'Sending…' : 'Send enquiry'}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Training cross-link */}
            <section className="bg-brand-400 py-16 text-ink-950">
                <div className={`${container} flex flex-col items-center justify-between gap-6 text-center md:flex-row md:text-left`}>
                    <div>
                        <h3 className="text-[26px] font-bold tracking-[-0.03em] md:text-[32px]">We also train developers.</h3>
                        <p className="mt-2 max-w-xl text-[16px] opacity-80">
                            Internships, self-paced courses, workshops and Faculty Development Programs — run by the same team that ships client work.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Link href="/internships" className="rounded-full bg-ink-950 px-6 py-3 text-[15px] font-medium text-white">Internships</Link>
                        <Link href="/programs" className="rounded-full border border-ink-950/30 px-6 py-3 text-[15px] font-medium">Workshops & FDP</Link>
                    </div>
                </div>
            </section>

            <Footer variant="light" />
        </div>
    );
}

function Field({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
    return (
        <div>
            <label className="mb-1.5 block text-sm font-medium">{label}</label>
            <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
                className="w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-ink-950" />
        </div>
    );
}
