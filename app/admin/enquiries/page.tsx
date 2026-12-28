'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Phone, Briefcase, Inbox } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import api from '@/lib/api';

interface Enquiry {
    id: string;
    name: string;
    email: string;
    phone?: string;
    company?: string;
    service?: string;
    budget?: string;
    message?: string;
    created_at: string;
}

export default function AdminEnquiriesPage() {
    const [items, setItems] = useState<Enquiry[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get('/admin/enquiries')
            .then((res) => setItems(res.data?.data || []))
            .catch(() => setItems([]))
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="p-4 sm:p-6 space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold">Enquiries</h1>
                <p className="text-gray-400">Projects from the Services page, and people who want an internship.</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <Card><CardContent className="p-5 flex items-center gap-4">
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center text-brand-400 bg-brand-400/15"><Inbox size={22} /></div>
                    <div><p className="text-xs text-gray-400">Total enquiries</p><p className="text-2xl font-bold">{items.length}</p></div>
                </CardContent></Card>
            </div>

            {loading ? (
                <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 bg-white/5 rounded-xl animate-pulse" />)}</div>
            ) : items.length === 0 ? (
                <Card><CardContent className="p-12 text-center">
                    <Inbox className="mx-auto text-gray-500 mb-4" size={48} />
                    <h3 className="text-xl font-semibold mb-2">No enquiries yet</h3>
                    <p className="text-gray-400">Project and internship enquiries will appear here.</p>
                </CardContent></Card>
            ) : (
                <div className="space-y-3">
                    {items.map((e) => (
                        <motion.div key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                            <Card><CardContent className="p-5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <div className="font-semibold text-lg">{e.name}{e.company ? <span className="text-gray-400 font-normal"> · {e.company}</span> : null}</div>
                                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-400">
                                            <a href={`mailto:${e.email}`} className="flex items-center gap-1 hover:text-white"><Mail size={13} /> {e.email}</a>
                                            {e.phone && <a href={`tel:${e.phone}`} className="flex items-center gap-1 hover:text-white"><Phone size={13} /> {e.phone}</a>}
                                        </div>
                                    </div>
                                    <div className="sm:text-right">
                                        {e.service && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-400/15 text-brand-400 text-xs font-semibold"><Briefcase size={12} /> {e.service}</span>}
                                        <div className="text-xs text-gray-500 mt-1">{new Date(e.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                    </div>
                                </div>
                                {e.budget && <div className="mt-2 text-sm text-gray-400">Budget: <span className="text-white">{e.budget}</span></div>}
                                {e.message && <p className="mt-2 text-sm text-gray-300 whitespace-pre-line">{e.message}</p>}
                            </CardContent></Card>
                        </motion.div>
                    ))}
                </div>
            )}
        </div>
    );
}
