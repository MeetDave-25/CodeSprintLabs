'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Presentation, GraduationCap, Clock, MapPin, Calendar, Users, IndianRupee, Check, ArrowLeft, CheckCircle2, ExternalLink } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import Button from '@/components/ui/Button';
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
    highlights: string[];
    lmsUrl?: string;
}

const fmtDate = (d: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

export default function ProgramDetailPage() {
    const { id } = useParams();
    const [program, setProgram] = useState<Program | null>(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    const [form, setForm] = useState({ name: '', email: '', phone: '', organisation: '', message: '' });
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        api.get(`/programs/${id}`)
            .then((res) => setProgram(res.data?.data || null))
            .catch(() => setNotFound(true))
            .finally(() => setLoading(false));
    }, [id]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!form.name.trim() || !form.email.trim()) {
            setError('Please enter your name and email.');
            return;
        }
        setSubmitting(true);
        try {
            await api.post(`/programs/${id}/register`, form);
            setDone(true);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Could not submit. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen"><Header /><div className="container mx-auto px-4 pt-32"><div className="h-80 rounded-xl bg-white/5 animate-pulse" /></div><Footer /></div>
        );
    }
    if (notFound || !program) {
        return (
            <div className="min-h-screen"><Header />
                <div className="container mx-auto px-4 pt-40 pb-32 text-center">
                    <p className="text-2xl font-bold mb-3">Program not found</p>
                    <Link href="/programs" className="text-brand-400 hover:underline">Back to Workshops & FDP</Link>
                </div>
                <Footer />
            </div>
        );
    }

    const TypeIcon = program.type === 'fdp' ? GraduationCap : Presentation;

    return (
        <div className="min-h-screen">
            <Header />
            <section className="pt-28 pb-16">
                <div className="container mx-auto px-4 max-w-5xl">
                    <Link href={`/programs?type=${program.type}`} className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-6">
                        <ArrowLeft size={16} /> Back to {program.type === 'fdp' ? 'FDP' : 'Workshops'}
                    </Link>

                    <div className="grid lg:grid-cols-5 gap-8">
                        {/* Left: details */}
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="lg:col-span-3">
                            <div className="rounded-2xl overflow-hidden mb-6 bg-gradient-to-br from-brand-400/30 to-purple-500/30 h-56 flex items-center justify-center">
                                {program.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={program.image} alt={program.title} className="w-full h-full object-cover" />
                                ) : (
                                    <TypeIcon size={72} className="text-white/70" />
                                )}
                            </div>
                            <span className="px-3 py-1 rounded-full bg-brand-400/15 text-brand-400 text-xs font-semibold uppercase tracking-wide">
                                {program.type === 'fdp' ? 'Faculty Development Program' : 'Workshop'}
                            </span>
                            <h1 className="text-3xl md:text-4xl font-bold mt-4 mb-4">{program.title}</h1>
                            <p className="text-gray-300 leading-relaxed whitespace-pre-line">{program.description}</p>

                            <div className="grid sm:grid-cols-2 gap-4 mt-8">
                                {program.trainer && <Info icon={Users} label="Trainer / Speaker" value={program.trainer} />}
                                {fmtDate(program.startDate) && <Info icon={Calendar} label="Date" value={fmtDate(program.startDate)!} />}
                                {program.duration && <Info icon={Clock} label="Duration" value={program.duration} />}
                                {(program.mode || program.location) && <Info icon={MapPin} label="Mode / Venue" value={[program.mode, program.location].filter(Boolean).join(' · ')} />}
                                {program.fee && <Info icon={IndianRupee} label="Fee" value={program.fee} />}
                                {program.seats ? <Info icon={Users} label="Seats" value={String(program.seats)} /> : null}
                            </div>

                            {program.highlights.length > 0 && (
                                <div className="mt-8">
                                    <h3 className="text-lg font-semibold mb-3">What you'll gain</h3>
                                    <ul className="space-y-2">
                                        {program.highlights.map((h, i) => (
                                            <li key={i} className="flex items-start gap-2 text-gray-300">
                                                <Check size={18} className="text-brand-400 mt-0.5 shrink-0" /> {h}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </motion.div>

                        {/* Right: registration */}
                        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="lg:col-span-2">
                            <div className="sticky top-24 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                                {done ? (
                                    <div className="text-center py-8">
                                        <CheckCircle2 size={48} className="text-brand-400 mx-auto mb-4" />
                                        <h3 className="text-xl font-bold mb-2">Registration received!</h3>
                                        <p className="text-gray-400">Thank you. Our team will get back to you about <span className="text-white">{program.title}</span>.</p>
                                        {program.lmsUrl && (
                                            <div className="mt-6 border-t border-white/10 pt-6">
                                                <p className="mb-4 text-sm text-gray-400">
                                                    Next, create your free account in our learning portal (LMS) with the same email. If it asks for an access code, use the one we share with you.
                                                </p>
                                                <LmsLink href={program.lmsUrl} primary />
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        <h3 className="text-xl font-bold mb-1">Register your interest</h3>
                                        <p className="text-sm text-gray-400 mb-5">Fill this in and our team will contact you.</p>
                                        <form onSubmit={submit} className="space-y-3">
                                            <Field label="Full name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Your name" />
                                            <Field label="Email *" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="you@example.com" />
                                            <Field label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} placeholder="+91 ..." />
                                            <Field label="College / Organisation" value={form.organisation} onChange={(v) => setForm({ ...form, organisation: v })} placeholder="Where you are from" />
                                            <div>
                                                <label className="block text-sm mb-1 text-gray-300">Message (optional)</label>
                                                <textarea
                                                    value={form.message}
                                                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                                                    rows={3}
                                                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 resize-none"
                                                    placeholder="Anything you'd like us to know"
                                                />
                                            </div>
                                            {error && <p className="text-sm text-red-400">{error}</p>}
                                            <Button type="submit" variant="primary" className="w-full" isLoading={submitting}>Register</Button>
                                        </form>
                                        {program.lmsUrl && (
                                            <div className="mt-5 border-t border-white/10 pt-5">
                                                <p className="mb-3 text-sm text-gray-400">Already registered? Your lessons, quizzes and certificate are in the LMS.</p>
                                                <LmsLink href={program.lmsUrl} />
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>
            <Footer />
        </div>
    );
}

function LmsLink({ href, primary }: { href: string; primary?: boolean }) {
    return (
        <a href={href} target="_blank" rel="noopener"
            className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[15px] font-semibold transition-colors ${primary ? 'bg-brand-400 text-ink-950 hover:bg-brand-300' : 'border border-white/20 text-white hover:bg-white/10'}`}>
            Open in LMS <ExternalLink size={16} aria-hidden />
        </a>
    );
}

function Info({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
    return (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 text-xs text-gray-400 mb-1"><Icon size={14} /> {label}</div>
            <div className="font-medium">{value}</div>
        </div>
    );
}

function Field({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
    return (
        <div>
            <label className="block text-sm mb-1 text-gray-300">{label}</label>
            <input
                type={type}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
            />
        </div>
    );
}
