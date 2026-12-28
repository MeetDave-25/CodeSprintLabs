'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Flame, Heart, Loader2, Trophy, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { cn, getInitials } from '@/lib/utils';

interface Person { id: string; name: string; color: string }
interface Player extends Person {
    xp: number; weekXp: number; streak: number; level: number; levelName: string;
    nextLevelXp: number | null; progress: number; badges: string[];
}
interface PointsRow {
    id: string; name: string; color: string | null; me: boolean;
    points: number; weekPoints: number; tasks: number; weekTasks: number; rank: number; weekRank: number;
}
interface Team {
    me: { id: string; role: string };
    mine: Player | null;
    players: Player[];
    /** Marks from approved tasks on this website. */
    points?: PointsRow[];
    shipper: (Player & { lastWeekXp: number }) | null;
    badges: { id: string; emoji: string; name: string; hint: string; earnedBy: number }[];
    rules: { label: string; xp: string }[];
    kudos: { id: string; emoji: string; message: string; createdAt: string; from: Person; to: Person }[];
    people: { id: string; name: string; title: string }[];
    emoji: string[];
    perDay: number;
}

const REFRESH_MS = 3 * 60_000;
/** The hub refuses shorter messages. */
const MIN_CHARS = 20;
const card = 'rounded-2xl border border-white/[0.12] bg-[#141414]';

function Face({ p, size = 36 }: { p: Person; size?: number }) {
    return (
        <span
            aria-hidden
            className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
            style={{ width: size, height: size, backgroundColor: p.color, fontSize: size * 0.38 }}
        >
            {getInitials(p.name.trim() || '?')}
        </span>
    );
}

/** Kudos wall, ranks and badges, shared live with the Team Hub: both read and write the same data. */
export default function TeamWall() {
    const [team, setTeam] = useState<Team | null>(null);
    const [error, setError] = useState('');
    const [mode, setMode] = useState<'week' | 'all'>('all');
    const [board, setBoard] = useState<'points' | 'xp'>('points');
    const [giving, setGiving] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await api.get('/hub/team');
            setTeam(res.data);
            setError('');
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not load. Please check your internet and try again.');
        }
    }, []);

    // Kudos given in the hub show up here too: refresh now and then while the tab is on screen.
    useEffect(() => {
        let last = Date.now();
        load();
        const refresh = () => {
            if (document.visibilityState !== 'visible' || Date.now() - last < REFRESH_MS - 1000) return;
            last = Date.now();
            load();
        };
        const timer = setInterval(refresh, REFRESH_MS);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [load]);

    if (!team) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center p-6 text-center">
                {error ? (
                    <div className="max-w-sm">
                        <h1 className="text-2xl font-bold text-white">Kudos & Ranks</h1>
                        <p role="alert" className="mt-2 text-gray-300">{error}</p>
                        <Button variant="primary" className="mt-5" onClick={() => { setError(''); load(); }}>Try again</Button>
                    </div>
                ) : <Loader2 className="h-7 w-7 animate-spin text-brand-400" aria-label="Loading" />}
            </div>
        );
    }

    const { me, mine, shipper } = team;
    const score = (p: Player) => (mode === 'week' ? p.weekXp : p.xp);
    const ranked = [...team.players].sort((a, b) => score(b) - score(a) || b.xp - a.xp);
    const week = mode === 'week';
    const byPoints = (team.points ?? [])
        .map((p) => ({ ...p, score: week ? p.weekPoints : p.points, n: week ? p.weekTasks : p.tasks, place: week ? p.weekRank : p.rank }))
        .filter((p) => p.score > 0)
        .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
    const nameOf = (p: Person) => (p.id === me.id ? 'You' : p.name);

    return (
        <div className="space-y-6 p-4 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white sm:text-4xl">Kudos & Ranks</h1>
                    <p className="mt-1 text-gray-400">Thank your teammates and see who is leading. Shared with the Team Hub.</p>
                </div>
                <Button variant="primary" onClick={() => setGiving(true)}>
                    <Heart size={16} className="mr-2" /> Give kudos
                </Button>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="min-w-0 space-y-6">
                    {shipper && (
                        <section className={cn(card, 'flex items-center gap-4 border-brand-400/40 p-5')}>
                            <Face p={shipper} size={56} />
                            <div className="min-w-0">
                                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-300"><Trophy size={14} /> Shipper of the week</p>
                                <p className="truncate text-xl font-bold text-white">{shipper.name}</p>
                                <p className="text-sm text-gray-400">{shipper.lastWeekXp} XP last week · Level {shipper.level} {shipper.levelName}</p>
                            </div>
                        </section>
                    )}

                    {mine && me.role === 'intern' && (
                        <section className={cn(card, 'p-5')}>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-sm text-gray-400">Your progress</p>
                                    <p className="text-2xl font-bold text-white">Level {mine.level} · <span className="text-brand-300">{mine.levelName}</span></p>
                                </div>
                                <span className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold', mine.streak ? 'bg-orange-500 text-white' : 'bg-white/10 text-gray-300')}>
                                    <Flame size={15} /> {mine.streak} {mine.streak === 1 ? 'day' : 'days'}
                                </span>
                            </div>
                            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10">
                                <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.max(3, mine.progress * 100)}%` }} />
                            </div>
                            <p className="mt-2 flex justify-between gap-3 text-xs text-gray-400">
                                <span><b className="text-white">{mine.xp}</b> XP · {mine.weekXp} this week</span>
                                <span>{mine.nextLevelXp ? `${mine.nextLevelXp - mine.xp} XP to level ${mine.level + 1}` : 'Top level'}</span>
                            </p>
                        </section>
                    )}

                    <section className={cn(card, 'overflow-hidden')}>
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                            <h2 className="text-lg font-bold text-white">Ranks</h2>
                            <div className="flex rounded-lg bg-white/5 p-1">
                                {([['week', 'This week'], ['all', 'All time']] as const).map(([v, label]) => (
                                    <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)}
                                        className={cn('rounded-md px-3 py-1.5 text-sm font-medium', mode === v ? 'on-neon bg-brand-400' : 'text-gray-300 hover:text-white')}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="space-y-2 border-b border-white/10 px-4 py-3">
                            <div className="flex rounded-lg bg-white/5 p-1 sm:inline-flex">
                                {([['points', 'Task points'], ['xp', 'XP']] as const).map(([v, label]) => (
                                    <button key={v} type="button" aria-pressed={board === v} onClick={() => setBoard(v)}
                                        className={cn('flex-1 whitespace-nowrap rounded-md px-4 py-1.5 text-sm font-medium', board === v ? 'on-neon bg-brand-400' : 'text-gray-300 hover:text-white')}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <p className="text-xs text-gray-400">{board === 'points' ? 'Marks from approved tasks on this website.' : 'From daily reports, focus sprints and kudos in the Team Hub.'}</p>
                        </div>
                        {board === 'points' ? (byPoints.length === 0 ? (
                            <p className="p-6 text-center text-gray-400">{week ? 'No tasks approved this week yet.' : 'No task points yet.'}</p>
                        ) : (
                            <ol className="divide-y divide-white/[0.07]">
                                {byPoints.map((p) => (
                                    <li key={p.id} className={cn('flex items-center gap-3 px-4 py-3', p.me && 'bg-brand-400/10')}>
                                        <span className={cn('w-7 shrink-0 text-center font-bold', p.place <= 3 ? 'text-xl' : 'text-sm text-gray-400')}>{['🥇', '🥈', '🥉'][p.place - 1] ?? p.place}</span>
                                        <Face p={{ ...p, color: p.color || '#6a45f5' }} />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold text-white">{p.name}{p.me ? ' (you)' : ''}</div>
                                            <div className="truncate text-xs text-gray-400">{p.n} {p.n === 1 ? 'task' : 'tasks'} approved</div>
                                        </div>
                                        <div className="shrink-0 font-bold tabular-nums text-white">{p.score} <span className="text-xs font-medium text-gray-400">points</span></div>
                                    </li>
                                ))}
                            </ol>
                        )) : ranked.length === 0 ? (
                            <p className="p-6 text-center text-gray-400">No one is ranked yet. Send a daily report in the Team Hub to start.</p>
                        ) : (
                            <ol className="divide-y divide-white/[0.07]">
                                {ranked.map((p, i) => (
                                    <li key={p.id} className={cn('flex items-center gap-3 px-4 py-3', p.id === me.id && 'bg-brand-400/10')}>
                                        <span className={cn('w-7 shrink-0 text-center font-bold', i < 3 ? 'text-xl' : 'text-sm text-gray-400')}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                                        <Face p={p} />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold text-white">{p.name}{p.id === me.id ? ' (you)' : ''}</div>
                                            <div className="truncate text-xs text-gray-400">
                                                Level {p.level} {p.levelName}{p.streak ? ` · ${p.streak}-day streak` : ''}{p.badges.length ? ` · ${p.badges.length} ${p.badges.length === 1 ? 'badge' : 'badges'}` : ''}
                                            </div>
                                        </div>
                                        <div className="shrink-0 font-bold tabular-nums text-white">{score(p)} <span className="text-xs font-medium text-gray-400">XP</span></div>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </section>

                    <section>
                        <h2 className="mb-3 text-lg font-bold text-white">Badges</h2>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {team.badges.map((b) => {
                                const has = !!mine?.badges.includes(b.id);
                                return (
                                    <div key={b.id} className={cn(card, 'flex items-center gap-3 p-3.5', has && 'border-brand-400/60')}>
                                        <span aria-hidden className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl', has ? 'bg-brand-400/20' : 'bg-white/5 opacity-50 grayscale')}>{b.emoji}</span>
                                        <div className="min-w-0">
                                            <div className="text-sm font-semibold text-white">{b.name}{has ? ' ✓' : ''}</div>
                                            <div className="text-xs text-gray-400">{b.hint} · {b.earnedBy} earned</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="mt-3 rounded-2xl border border-dashed border-white/20 p-4 text-sm">
                            <p className="font-semibold text-white">How to earn XP</p>
                            <p className="mt-0.5 text-gray-400">These are for daily reports and focus sprints in the Team Hub. Your website tasks earn points separately, when they are approved.</p>
                            <ul className="mt-2 space-y-1 text-gray-300">
                                {team.rules.map((r) => <li key={r.label} className="flex justify-between gap-4"><span>{r.label}</span><b className="text-right text-white">{r.xp}</b></li>)}
                            </ul>
                        </div>
                    </section>
                </div>

                <section className="min-w-0">
                    <h2 className="mb-3 text-lg font-bold text-white">Kudos wall</h2>
                    {team.kudos.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/20 p-6 text-center">
                            <p className="text-3xl" aria-hidden>🙌</p>
                            <p className="mt-2 text-gray-300">No kudos yet. Thank someone who helped you this week!</p>
                        </div>
                    ) : (
                        <ul className="space-y-2">
                            {team.kudos.map((k) => (
                                <li key={k.id} className={cn(card, 'flex gap-3 p-4')}>
                                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-400/15 text-2xl">{k.emoji}</span>
                                    <div className="min-w-0">
                                        <p className="text-sm text-white [overflow-wrap:anywhere]"><b>{nameOf(k.from)}</b> <span className="text-gray-400">to</span> <b>{nameOf(k.to)}</b></p>
                                        <p className="mt-1 text-[15px] leading-relaxed text-gray-200 [overflow-wrap:anywhere]">{k.message}</p>
                                        <time dateTime={k.createdAt} className="mt-1 block text-xs text-gray-400">{new Date(k.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</time>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            {giving && <GiveKudos team={team} onClose={() => setGiving(false)} onSent={load} />}
        </div>
    );
}

function GiveKudos({ team, onClose, onSent }: { team: Team; onClose: () => void; onSent: () => void }) {
    const [to, setTo] = useState('');
    const [emoji, setEmoji] = useState(team.emoji[0]);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sentTo, setSentTo] = useState('');

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener('keydown', onKey);
        };
    }, [onClose]);

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await api.post('/hub/team', { to, emoji, message });
            setSentTo(team.people.find((p) => p.id === to)?.name || 'your teammate');
            onSent();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not send. Please check your internet and try again.');
        } finally {
            setBusy(false);
        }
    };

    const field = 'w-full rounded-lg border border-white/20 bg-[#1c1c1c] px-3 py-3 text-white placeholder-gray-500 focus:border-brand-400 focus:outline-none';
    return (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/85 sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="Give kudos">
            <div data-lenis-prevent onClick={(e) => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border border-white/15 bg-[#121212] p-5 sm:rounded-2xl">
                <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-white">Give kudos</h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-gray-300 hover:bg-white/10"><X size={20} /></button>
                </div>
                {sentTo ? (
                    <div className="py-4 text-center">
                        <p className="text-5xl" aria-hidden>{emoji}</p>
                        <p role="status" className="mt-3 text-lg font-bold text-white">Kudos sent to {sentTo}!</p>
                        <p className="mt-1 text-sm text-gray-400">They will get a notification.</p>
                        <Button variant="primary" className="mt-6 w-full" onClick={onClose}>Done</Button>
                    </div>
                ) : (
                    <form onSubmit={send} className="space-y-4">
                        <div>
                            <label htmlFor="kudos-to" className="mb-1.5 block text-sm font-medium text-white">Who helped you with your work?</label>
                            <select id="kudos-to" required value={to} onChange={(e) => setTo(e.target.value)} className={field}>
                                <option value="" disabled>Pick a teammate</option>
                                {team.people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.title ? ` · ${p.title}` : ''}</option>)}
                            </select>
                        </div>
                        <div>
                            <p className="mb-1.5 text-sm font-medium text-white">Pick an emoji</p>
                            <div className="grid grid-cols-8 gap-1.5">
                                {team.emoji.map((e) => (
                                    <button key={e} type="button" aria-pressed={emoji === e} onClick={() => setEmoji(e)}
                                        className={cn('flex aspect-square items-center justify-center rounded-lg border text-xl', emoji === e ? 'border-brand-400 bg-brand-400/25' : 'border-white/15 bg-white/5')}>
                                        {e}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label htmlFor="kudos-msg" className="mb-1.5 block text-sm font-medium text-white">What did they help you with?</label>
                            <textarea id="kudos-msg" required minLength={MIN_CHARS} maxLength={280} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Thanks for helping me fix the login page!" className={field} />
                            <p className="mt-1 text-xs text-gray-400">{message.length}/280 · up to {team.perDay} a day, only for work · everyone on the team can see it</p>
                        </div>
                        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                        <Button type="submit" variant="primary" className="w-full" disabled={busy || !to || message.trim().length < MIN_CHARS}>
                            {busy ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Heart size={16} className="mr-2" />} {busy ? 'Sending...' : 'Send kudos'}
                        </Button>
                    </form>
                )}
            </div>
        </div>
    );
}
