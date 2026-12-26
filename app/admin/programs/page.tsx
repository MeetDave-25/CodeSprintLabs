'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
    Plus, Search, Edit, Trash2, Eye, EyeOff, X, Save, Presentation, GraduationCap, Users, Image as ImageIcon, Mail, Phone,
} from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { Card, CardContent } from '@/components/ui/Card';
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
    lmsUrl: string;
    isActive: boolean;
    isFeatured: boolean;
    order: number;
}

const EMPTY = {
    type: 'workshop' as 'workshop' | 'fdp',
    title: '', description: '', trainer: '', mode: 'Online', location: '',
    startDate: '', duration: '', fee: '', seats: '', image: '', highlights: '', lmsUrl: '',
    isActive: true, isFeatured: false, order: 0,
};

export default function AdminProgramsPage() {
    const [programs, setPrograms] = useState<Program[]>([]);
    const [stats, setStats] = useState({ total: 0, workshops: 0, fdp: 0, active: 0, registrations: 0 });
    const [loading, setLoading] = useState(true);
    const [typeFilter, setTypeFilter] = useState<'all' | 'workshop' | 'fdp'>('all');
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editing, setEditing] = useState<Program | null>(null);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [form, setForm] = useState({ ...EMPTY });

    const [regsFor, setRegsFor] = useState<Program | null>(null);
    const [regs, setRegs] = useState<any[]>([]);

    const load = async () => {
        setLoading(true);
        try {
            const params: any = {};
            if (typeFilter !== 'all') params.type = typeFilter;
            if (search) params.search = search;
            const res = await api.get('/admin/programs', { params });
            setPrograms(res.data?.data || []);
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };
    const loadStats = async () => {
        try { const res = await api.get('/admin/programs/stats'); setStats(res.data); } catch {}
    };

    useEffect(() => { load(); loadStats(); /* eslint-disable-next-line */ }, [typeFilter, search]);

    const openAdd = () => { setEditing(null); setForm({ ...EMPTY }); setShowModal(true); };
    const openEdit = (p: Program) => {
        setEditing(p);
        setForm({
            type: p.type, title: p.title, description: p.description || '', trainer: p.trainer || '',
            mode: p.mode || 'Online', location: p.location || '',
            startDate: p.startDate ? p.startDate.slice(0, 10) : '', duration: p.duration || '',
            fee: p.fee || '', seats: p.seats != null ? String(p.seats) : '', image: p.image || '',
            highlights: (p.highlights || []).join('\n'), lmsUrl: p.lmsUrl || '', isActive: p.isActive, isFeatured: p.isFeatured, order: p.order || 0,
        });
        setShowModal(true);
    };

    const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
        if (file.size > 8 * 1024 * 1024) { alert('Please choose an image under 8 MB.'); return; }
        setUploading(true);
        const reader = new FileReader();
        reader.onload = () => {
            const img = new window.Image();
            img.onload = () => {
                const MAX = 900;
                const scale = Math.min(1, MAX / Math.max(img.width, img.height));
                const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
                const c = document.createElement('canvas'); c.width = w; c.height = h;
                const ctx = c.getContext('2d'); if (!ctx) { setUploading(false); return; }
                ctx.drawImage(img, 0, 0, w, h);
                setForm((f) => ({ ...f, image: c.toDataURL('image/jpeg', 0.82) }));
                setUploading(false);
            };
            img.onerror = () => { alert('Could not read that image.'); setUploading(false); };
            img.src = reader.result as string;
        };
        reader.readAsDataURL(file);
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.title.trim()) { alert('Title is required'); return; }
        setSaving(true);
        try {
            const payload = {
                ...form,
                seats: form.seats === '' ? null : Number(form.seats),
                order: Number(form.order) || 0,
                startDate: form.startDate || null,
                highlights: form.highlights.split('\n').map((s) => s.trim()).filter(Boolean),
            };
            if (editing) await api.put(`/admin/programs/${editing.id}`, payload);
            else await api.post('/admin/programs', payload);
            setShowModal(false);
            load(); loadStats();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Failed to save');
        } finally { setSaving(false); }
    };

    const del = async (id: string) => {
        if (!confirm('Delete this program?')) return;
        try { await api.delete(`/admin/programs/${id}`); load(); loadStats(); }
        catch (err: any) { alert(err.response?.data?.message || 'Failed to delete'); }
    };
    const toggle = async (id: string) => {
        try { await api.post(`/admin/programs/${id}/toggle-status`); load(); loadStats(); } catch {}
    };
    const viewRegs = async (p: Program) => {
        setRegsFor(p); setRegs([]);
        try { const res = await api.get('/admin/program-registrations', { params: { programId: p.id } }); setRegs(res.data?.data || []); } catch {}
    };

    const statCards = [
        { label: 'Total', value: stats.total, icon: Presentation, c: 'text-brand-400 bg-brand-400/15' },
        { label: 'Workshops', value: stats.workshops, icon: Presentation, c: 'text-blue-400 bg-blue-500/15' },
        { label: 'FDP', value: stats.fdp, icon: GraduationCap, c: 'text-purple-400 bg-purple-500/15' },
        { label: 'Registrations', value: stats.registrations, icon: Users, c: 'text-green-400 bg-green-500/15' },
    ];

    return (
        <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold">Workshops & FDP</h1>
                    <p className="text-gray-400">Manage workshops and Faculty Development Programs shown on the website.</p>
                </div>
                <Button onClick={openAdd} variant="primary"><Plus size={18} className="mr-2" />Add Program</Button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {statCards.map((s) => (
                    <Card key={s.label}><CardContent className="p-5 flex items-center gap-4">
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${s.c}`}><s.icon size={22} /></div>
                        <div><p className="text-xs text-gray-400">{s.label}</p><p className="text-2xl font-bold">{s.value}</p></div>
                    </CardContent></Card>
                ))}
            </div>

            <Card><CardContent className="p-4 flex flex-col md:flex-row gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title or trainer..."
                        className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500" />
                </div>
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as any)}
                    className="px-4 py-2 bg-[#1a1a2e] border border-white/10 rounded-lg text-white [&>option]:bg-[#1a1a2e]">
                    <option value="all">All types</option>
                    <option value="workshop">Workshops</option>
                    <option value="fdp">FDP</option>
                </select>
            </CardContent></Card>

            {loading ? (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">{[1, 2, 3].map((i) => <div key={i} className="h-64 bg-white/5 rounded-xl animate-pulse" />)}</div>
            ) : programs.length === 0 ? (
                <Card><CardContent className="p-12 text-center">
                    <Presentation className="mx-auto text-gray-500 mb-4" size={48} />
                    <h3 className="text-xl font-semibold mb-2">No programs yet</h3>
                    <p className="text-gray-400 mb-4">Add your first workshop or FDP to show it on the website.</p>
                    <Button onClick={openAdd} variant="primary"><Plus size={18} className="mr-2" />Add Program</Button>
                </CardContent></Card>
            ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {programs.map((p) => (
                        <motion.div key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                            <Card className={`h-full ${!p.isActive ? 'opacity-60' : ''}`}>
                                <div className="h-28 rounded-t-xl overflow-hidden bg-gradient-to-br from-brand-400/30 to-purple-500/30 flex items-center justify-center">
                                    {p.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={p.image} alt={p.title} className="w-full h-full object-cover" />
                                    ) : (p.type === 'fdp' ? <GraduationCap size={38} className="text-white/70" /> : <Presentation size={38} className="text-white/70" />)}
                                </div>
                                <CardContent className="p-4">
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <span className="px-2 py-0.5 rounded-full bg-brand-400/15 text-brand-400 text-[10px] font-semibold uppercase">{p.type === 'fdp' ? 'FDP' : 'Workshop'}</span>
                                        {p.lmsUrl && <span className="px-2 py-0.5 rounded-full bg-green-500/15 text-green-400 text-[10px] font-semibold">LMS linked</span>}
                                        {!p.isActive && <span className="px-2 py-0.5 rounded bg-gray-700 text-[10px]">Hidden</span>}
                                    </div>
                                    <h3 className="font-semibold">{p.title}</h3>
                                    {p.trainer && <p className="text-sm text-gray-400">{p.trainer}</p>}
                                    <div className="flex flex-wrap gap-2 mt-4">
                                        <Button variant="ghost" size="sm" onClick={() => openEdit(p)} className="flex-1"><Edit size={14} className="mr-1" />Edit</Button>
                                        <Button variant="ghost" size="sm" onClick={() => viewRegs(p)} title="Registrations"><Users size={14} /></Button>
                                        <Button variant="ghost" size="sm" onClick={() => toggle(p.id)}>{p.isActive ? <EyeOff size={14} /> : <Eye size={14} />}</Button>
                                        <Button variant="ghost" size="sm" onClick={() => del(p.id)} className="text-red-400 hover:text-red-300"><Trash2 size={14} /></Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    ))}
                </div>
            )}

            {/* Add / Edit modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                        className="bg-[#1a1a2e] border border-white/10 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between p-6 border-b border-white/10">
                            <h2 className="text-xl font-bold">{editing ? 'Edit Program' : 'Add Program'}</h2>
                            <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white"><X size={24} /></button>
                        </div>
                        <form onSubmit={save} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium mb-2">Type</label>
                                <div className="flex flex-wrap gap-2">
                                    {(['workshop', 'fdp'] as const).map((t) => (
                                        <button key={t} type="button" onClick={() => setForm({ ...form, type: t })}
                                            className={`flex-1 py-2 rounded-lg border ${form.type === t ? 'border-brand-400 bg-brand-400/15 text-brand-400' : 'border-white/10 bg-white/5 text-gray-400'}`}>
                                            {t === 'fdp' ? 'FDP' : 'Workshop'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Cover image */}
                            <div>
                                <label className="block text-sm font-medium mb-2">Cover image</label>
                                <div className="flex items-center gap-4">
                                    <div className="w-28 h-20 rounded-lg overflow-hidden bg-white/5 flex items-center justify-center shrink-0">
                                        {form.image ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={form.image} alt="Preview" className="w-full h-full object-cover" />
                                        ) : <ImageIcon size={24} className="text-gray-500" />}
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        <label className="inline-flex items-center gap-2 px-3 py-2 bg-white/5 border border-white/10 rounded-lg cursor-pointer hover:bg-white/10 text-sm w-fit">
                                            <Plus size={16} />{uploading ? 'Processing…' : form.image ? 'Change image' : 'Upload image'}
                                            <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" disabled={uploading} />
                                        </label>
                                        {form.image && <button type="button" onClick={() => setForm({ ...form, image: '' })} className="text-xs text-red-400 hover:text-red-300 w-fit">Remove image</button>}
                                    </div>
                                </div>
                            </div>

                            <Input label="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. AI & Machine Learning Workshop" required />
                            <div>
                                <label className="block text-sm font-medium mb-2">Description</label>
                                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3}
                                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" placeholder="What is this program about?" />
                            </div>
                            <div className="grid md:grid-cols-2 gap-4">
                                <Input label="Trainer / Speaker" value={form.trainer} onChange={(e) => setForm({ ...form, trainer: e.target.value })} placeholder="Name" />
                                <Input label="Duration" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="e.g. 2 days / 6 hours" />
                                <Input label="Start date" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                                <div>
                                    <label className="block text-sm font-medium mb-2">Mode</label>
                                    <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-[#1a1a2e] border border-white/10 rounded-lg text-white [&>option]:bg-[#1a1a2e]">
                                        <option>Online</option><option>Offline</option><option>Hybrid</option>
                                    </select>
                                </div>
                                <Input label="Venue / Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Ahmedabad / Zoom" />
                                <Input label="Fee" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} placeholder="e.g. Free / ₹499" />
                                <Input label="Seats" type="number" value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} placeholder="e.g. 50" />
                                <Input label="Display order" type="number" value={String(form.order)} onChange={(e) => setForm({ ...form, order: Number(e.target.value) || 0 })} />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-2">Highlights (one per line)</label>
                                <textarea value={form.highlights} onChange={(e) => setForm({ ...form, highlights: e.target.value })} rows={3}
                                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" placeholder={'Hands-on sessions\nCertificate of participation\nIndustry mentor'} />
                            </div>
                            <Input label="LMS link (optional)" inputMode="url" value={form.lmsUrl} onChange={(e) => setForm({ ...form, lmsUrl: e.target.value })}
                                placeholder="https://codesprintlabs-lms.vercel.app/programs/..."
                                hint="Open this program in the LMS and paste its page link here. An “Open in LMS” button then shows on the website." />
                            <div className="flex flex-wrap items-center gap-6">
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="w-4 h-4" /> Show on website</label>
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} className="w-4 h-4" /> Featured</label>
                            </div>
                            <div className="flex flex-wrap gap-3 pt-4 border-t border-white/10">
                                <Button type="button" variant="ghost" onClick={() => setShowModal(false)} className="flex-1">Cancel</Button>
                                <Button type="submit" variant="primary" isLoading={saving} className="flex-1"><Save size={18} className="mr-2" />{editing ? 'Update' : 'Add'}</Button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}

            {/* Registrations modal */}
            {regsFor && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
                        className="bg-[#1a1a2e] border border-white/10 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
                        <div className="flex items-center justify-between p-6 border-b border-white/10">
                            <div><h2 className="text-lg font-bold">Registrations</h2><p className="text-sm text-gray-400">{regsFor.title}</p></div>
                            <button onClick={() => setRegsFor(null)} className="text-gray-400 hover:text-white"><X size={24} /></button>
                        </div>
                        <div className="p-6 space-y-3">
                            {regs.length === 0 ? (
                                <p className="text-center text-gray-400 py-8">No registrations yet.</p>
                            ) : regs.map((r) => (
                                <div key={r.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="font-medium">{r.name}</div>
                                        <div className="text-xs text-gray-500">{new Date(r.created_at).toLocaleDateString('en-IN')}</div>
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-400">
                                        <a href={`mailto:${r.email}`} className="flex items-center gap-1 hover:text-white"><Mail size={13} /> {r.email}</a>
                                        {r.phone && <a href={`tel:${r.phone}`} className="flex items-center gap-1 hover:text-white"><Phone size={13} /> {r.phone}</a>}
                                        {r.organisation && <span>{r.organisation}</span>}
                                    </div>
                                    {r.message && <p className="mt-2 text-sm text-gray-300">{r.message}</p>}
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    );
}
