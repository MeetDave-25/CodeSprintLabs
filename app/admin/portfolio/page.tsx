'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Briefcase, Eye, EyeOff, ExternalLink, ImagePlus, Pencil, Plus, Star, Trash2, Upload, X,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { PORTFOLIO_CATEGORIES, type PortfolioProject } from '@/lib/portfolio-shared';

interface Draft {
    id?: number;
    title: string;
    category: string;
    client: string;
    summary: string;
    description: string;
    techStack: string;
    coverImage: string;
    liveUrl: string;
    repoUrl: string;
    year: string;
    highlights: string;
    isPublished: boolean;
    isFeatured: boolean;
    order: string;
}

const empty = (): Draft => ({
    title: '', category: PORTFOLIO_CATEGORIES[0], client: '', summary: '', description: '', techStack: '',
    coverImage: '', liveUrl: '', repoUrl: '', year: String(new Date().getFullYear()), highlights: '',
    isPublished: true, isFeatured: false, order: '0',
});

const toDraft = (p: PortfolioProject): Draft => ({
    id: p.id,
    title: p.title,
    category: p.category || '',
    client: p.client || '',
    summary: p.summary || '',
    description: p.description || '',
    techStack: p.techStack || '',
    coverImage: p.coverImage || '',
    liveUrl: p.liveUrl || '',
    repoUrl: p.repoUrl || '',
    year: p.year ? String(p.year) : '',
    highlights: (p.highlights || []).join('\n'),
    isPublished: p.isPublished,
    isFeatured: p.isFeatured,
    order: String(p.order ?? 0),
});

const inputCls =
    'w-full px-3.5 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm placeholder-gray-500 focus:outline-none focus:border-brand-500';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <div>
            <label className="mb-1.5 block text-sm font-medium">
                {label} {hint && <span className="font-normal text-gray-500">{hint}</span>}
            </label>
            {children}
        </div>
    );
}

function PortfolioAdmin() {
    const params = useSearchParams();
    const [items, setItems] = useState<PortfolioProject[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [formError, setFormError] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);
    const openedFromQuery = useRef(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/admin/portfolio');
            const list: PortfolioProject[] = res.data?.data || [];
            setItems(list);
            // Opened from "Publish to website" on an internship project: jump straight into editing that draft.
            const editId = Number(params.get('edit'));
            if (editId && !openedFromQuery.current) {
                const p = list.find((x) => x.id === editId);
                if (p) { openedFromQuery.current = true; setDraft(toDraft(p)); }
            }
        } catch {
            alert('Could not load portfolio projects');
        } finally {
            setLoading(false);
        }
    }, [params]);

    useEffect(() => { load(); }, [load]);

    const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

    const uploadCover = async (file: File) => {
        if (file.size > 3 * 1024 * 1024) { setFormError('Image must be 3 MB or smaller.'); return; }
        setUploading(true);
        setFormError('');
        try {
            const form = new FormData();
            form.append('image', file);
            const res = await api.post('/admin/portfolio/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
            set({ coverImage: res.data.url });
        } catch (e: any) {
            setFormError(e?.response?.data?.message || 'Could not upload the image.');
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const save = async () => {
        if (!draft) return;
        if (!draft.title.trim()) { setFormError('Give the project a title.'); return; }
        setSaving(true);
        setFormError('');
        const payload = { ...draft, year: draft.year ? Number(draft.year) : null, order: Number(draft.order) || 0 };
        try {
            if (draft.id) await api.patch(`/admin/portfolio/${draft.id}`, payload);
            else await api.post('/admin/portfolio', payload);
            setDraft(null);
            await load();
        } catch (e: any) {
            setFormError(e?.response?.data?.message || 'Could not save the project.');
        } finally {
            setSaving(false);
        }
    };

    const quickUpdate = async (p: PortfolioProject, patch: Partial<PortfolioProject>) => {
        try {
            await api.patch(`/admin/portfolio/${p.id}`, { ...p, ...patch });
            await load();
        } catch (e: any) {
            alert(e?.response?.data?.message || 'Could not update the project.');
        }
    };

    const remove = async (p: PortfolioProject) => {
        if (!confirm(`Delete "${p.title}" from the portfolio?`)) return;
        try {
            await api.delete(`/admin/portfolio/${p.id}`);
            await load();
        } catch (e: any) {
            alert(e?.response?.data?.message || 'Could not delete the project.');
        }
    };

    const published = items.filter((p) => p.isPublished).length;

    return (
        <div className="p-4 sm:p-6">
            <div className="mx-auto max-w-7xl space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold">Portfolio</h1>
                        <p className="mt-1 text-gray-400">
                            Projects shown on the public <a href="/projects" target="_blank" className="text-brand-300 hover:underline">Our Work</a> page
                            · {published} published, {items.length - published} hidden
                        </p>
                    </div>
                    <Button variant="primary" onClick={() => { setDraft(empty()); setFormError(''); }}>
                        <Plus size={16} className="mr-1" /> Add project
                    </Button>
                </div>

                {loading && items.length === 0 ? (
                    <div className="py-16 text-center text-gray-400">Loading…</div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 px-6 py-16 text-center">
                        <Briefcase size={30} className="mx-auto text-gray-500" />
                        <p className="mt-3 font-medium">No portfolio projects yet</p>
                        <p className="mt-1 text-sm text-gray-400">
                            Add the websites, SaaS, AI and app projects you have built. You can also publish an internship project from its internship page.
                        </p>
                        <Button variant="primary" size="sm" className="mt-5" onClick={() => setDraft(empty())}>
                            <Plus size={16} className="mr-1" /> Add first project
                        </Button>
                    </div>
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((p) => (
                            <div key={p.id} className={`overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10 ${p.isPublished ? '' : 'opacity-70'}`}>
                                <div className="relative aspect-[16/10] bg-white/5">
                                    {p.coverImage ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={p.coverImage} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <div className="flex h-full items-center justify-center text-gray-600"><ImagePlus size={28} /></div>
                                    )}
                                    <div className="absolute left-3 top-3 flex gap-1.5">
                                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.isPublished ? 'bg-emerald-500/90 text-white' : 'bg-black/70 text-gray-300'}`}>
                                            {p.isPublished ? 'Published' : 'Hidden'}
                                        </span>
                                        {p.isFeatured && <span className="rounded-full bg-brand-400 px-2 py-0.5 text-[11px] font-semibold text-ink-950">Featured</span>}
                                    </div>
                                </div>
                                <div className="p-4">
                                    <div className="text-xs text-gray-500">{[p.category, p.client, p.year].filter(Boolean).join(' · ')}</div>
                                    <h3 className="mt-1 truncate font-semibold">{p.title}</h3>
                                    {p.summary && <p className="mt-1 line-clamp-2 text-sm text-gray-400">{p.summary}</p>}
                                    <div className="mt-4 flex items-center gap-1">
                                        <button onClick={() => { setDraft(toDraft(p)); setFormError(''); }} className="rounded-md p-2 text-gray-400 hover:bg-white/10 hover:text-white" title="Edit"><Pencil size={15} /></button>
                                        <button onClick={() => quickUpdate(p, { isPublished: !p.isPublished })} className="rounded-md p-2 text-gray-400 hover:bg-white/10 hover:text-white" title={p.isPublished ? 'Hide from website' : 'Publish'}>
                                            {p.isPublished ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                        <button onClick={() => quickUpdate(p, { isFeatured: !p.isFeatured })} className={`rounded-md p-2 hover:bg-white/10 ${p.isFeatured ? 'text-brand-300' : 'text-gray-400 hover:text-white'}`} title="Toggle featured">
                                            <Star size={15} fill={p.isFeatured ? 'currentColor' : 'none'} />
                                        </button>
                                        {p.isPublished && (
                                            <a href={`/projects/${p.slug}`} target="_blank" className="rounded-md p-2 text-gray-400 hover:bg-white/10 hover:text-white" title="View on website"><ExternalLink size={15} /></a>
                                        )}
                                        <button onClick={() => remove(p)} className="ml-auto rounded-md p-2 text-gray-400 hover:bg-red-500/10 hover:text-red-300" title="Delete"><Trash2 size={15} /></button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <AnimatePresence>
                {draft && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/60 p-4"
                        data-lenis-prevent
                        onClick={() => !saving && setDraft(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
                            className="my-auto w-full max-w-3xl rounded-2xl bg-[#111] p-6 ring-1 ring-white/10"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <h3 className="text-xl font-semibold">{draft.id ? 'Edit project' : 'Add project'}</h3>
                                <button onClick={() => setDraft(null)} className="text-gray-400 hover:text-white" aria-label="Close"><X size={20} /></button>
                            </div>

                            <div className="mt-5 grid gap-4 md:grid-cols-2">
                                <div className="md:col-span-2">
                                    <Field label="Title *">
                                        <input className={inputCls} value={draft.title} maxLength={160} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Shiksha Setu — AI tutor for schools" />
                                    </Field>
                                </div>
                                <Field label="Category">
                                    <select className={`${inputCls} bg-[#141414] [&>option]:bg-[#141414]`} value={draft.category} onChange={(e) => set({ category: e.target.value })}>
                                        {!PORTFOLIO_CATEGORIES.includes(draft.category as any) && draft.category && <option value={draft.category}>{draft.category}</option>}
                                        {PORTFOLIO_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </Field>
                                <div className="grid grid-cols-2 gap-4">
                                    <Field label="Client" hint="(optional)">
                                        <input className={inputCls} value={draft.client} maxLength={120} onChange={(e) => set({ client: e.target.value })} placeholder="Company name" />
                                    </Field>
                                    <Field label="Year">
                                        <input className={inputCls} type="number" value={draft.year} onChange={(e) => set({ year: e.target.value })} />
                                    </Field>
                                </div>
                                <div className="md:col-span-2">
                                    <Field label="One-line summary" hint="(shown on cards)">
                                        <input className={inputCls} value={draft.summary} maxLength={300} onChange={(e) => set({ summary: e.target.value })} placeholder="What it is and the result, in one sentence" />
                                    </Field>
                                </div>
                                <div className="md:col-span-2">
                                    <Field label="Case study" hint="(problem, what we built, outcome)">
                                        <textarea className={inputCls} rows={6} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
                                    </Field>
                                </div>
                                <div className="md:col-span-2">
                                    <Field label="Highlights" hint="(one per line)">
                                        <textarea className={inputCls} rows={3} value={draft.highlights} onChange={(e) => set({ highlights: e.target.value })} placeholder={'Launched in 6 weeks\n3x faster checkout'} />
                                    </Field>
                                </div>
                                <div className="md:col-span-2">
                                    <Field label="Tech stack">
                                        <input className={inputCls} value={draft.techStack} maxLength={300} onChange={(e) => set({ techStack: e.target.value })} placeholder="Next.js, Postgres, OpenAI" />
                                    </Field>
                                </div>
                                <Field label="Live link" hint="(optional)">
                                    <input className={inputCls} value={draft.liveUrl} onChange={(e) => set({ liveUrl: e.target.value })} placeholder="https://…" />
                                </Field>
                                <Field label="Repository" hint="(optional)">
                                    <input className={inputCls} value={draft.repoUrl} onChange={(e) => set({ repoUrl: e.target.value })} placeholder="https://github.com/…" />
                                </Field>

                                <div className="md:col-span-2">
                                    <Field label="Cover image" hint="(PNG, JPG or WebP, up to 3 MB, ideally 1600×1000)">
                                        <div className="flex flex-wrap items-center gap-4">
                                            <div className="relative aspect-[16/10] w-48 overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10">
                                                {draft.coverImage ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={draft.coverImage} alt="" className="h-full w-full object-cover" />
                                                ) : (
                                                    <div className="flex h-full items-center justify-center text-gray-600"><ImagePlus size={22} /></div>
                                                )}
                                            </div>
                                            <div className="flex flex-col gap-2">
                                                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                                                    onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCover(f); }} />
                                                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                                                    <Upload size={14} className="mr-1" /> {uploading ? 'Uploading…' : 'Upload image'}
                                                </Button>
                                                {draft.coverImage && (
                                                    <button onClick={() => set({ coverImage: '' })} className="text-left text-xs text-gray-400 hover:text-red-300">Remove image</button>
                                                )}
                                            </div>
                                        </div>
                                    </Field>
                                </div>

                                <div className="flex flex-wrap items-center gap-6 md:col-span-2">
                                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                                        <input type="checkbox" checked={draft.isPublished} onChange={(e) => set({ isPublished: e.target.checked })} className="h-4 w-4 accent-[#c6ff2e]" />
                                        Show on website
                                    </label>
                                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                                        <input type="checkbox" checked={draft.isFeatured} onChange={(e) => set({ isFeatured: e.target.checked })} className="h-4 w-4 accent-[#c6ff2e]" />
                                        Featured (shown large, first)
                                    </label>
                                    <label className="flex items-center gap-2 text-sm">
                                        Order
                                        <input type="number" value={draft.order} onChange={(e) => set({ order: e.target.value })} className="w-20 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-sm" />
                                    </label>
                                </div>
                            </div>

                            {formError && <p className="mt-4 text-sm text-red-300">{formError}</p>}
                            <div className="mt-6 flex gap-3">
                                <Button variant="primary" className="flex-1" onClick={save} disabled={saving || uploading}>
                                    {saving ? 'Saving…' : draft.id ? 'Save changes' : 'Add project'}
                                </Button>
                                <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>Cancel</Button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default function AdminPortfolioPage() {
    return (
        <Suspense fallback={<div className="p-6 text-gray-400">Loading…</div>}>
            <PortfolioAdmin />
        </Suspense>
    );
}
