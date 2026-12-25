'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const KEY = 'csl.christmas';
const EVENT = 'csl:christmas';
const Context = createContext(false);

/** True while the Christmas look is on. */
export const useChristmas = () => useContext(Context);

/** Shows a change made in admin settings straight away in this browser. */
export function announceChristmas(on: boolean) {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function ChristmasProvider({ children }: { children: React.ReactNode }) {
    const [on, setOn] = useState(false);

    useEffect(() => {
        const apply = (value: boolean) => {
            setOn(value);
            try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* storage unavailable */ }
        };
        // What it was last time, so it doesn't pop in late; then the real answer.
        try { setOn(localStorage.getItem(KEY) === '1'); } catch { /* storage unavailable */ }
        let active = true;
        fetch('/api/public/theme')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (active && typeof d?.christmas === 'boolean') apply(d.christmas); })
            .catch(() => {});
        const onChange = (e: Event) => { active = false; apply(Boolean((e as CustomEvent).detail)); };
        window.addEventListener(EVENT, onChange);
        return () => { active = false; window.removeEventListener(EVENT, onChange); };
    }, []);

    return (
        <Context.Provider value={on}>
            {children}
            {on && <Sky />}
        </Context.Provider>
    );
}

// [left %, size px, seconds to fall, delay, opacity]. Fixed values: nothing to compute while it runs.
const FLAKES = [
    [3, 6, 13, -2, 0.8], [10, 9, 17, -9, 0.7], [17, 5, 12, -6, 0.9], [24, 7, 15, -12, 0.7], [31, 10, 19, -4, 0.6], [38, 5, 11, -8, 0.9],
    [45, 8, 16, -14, 0.7], [52, 6, 13, -1, 0.8], [59, 9, 18, -11, 0.6], [66, 5, 12, -5, 0.9], [73, 7, 15, -10, 0.7], [80, 10, 20, -16, 0.6],
    [87, 6, 13, -7, 0.8], [94, 8, 17, -3, 0.7],
];

/** Light snowfall, with Santa flying by, on the public pages. The student and admin work areas stay calm. */
function Sky() {
    const pathname = usePathname();
    if (pathname.startsWith('/admin') || pathname.startsWith('/student')) return null;
    return (
        <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden motion-reduce:hidden" aria-hidden>
            {FLAKES.map(([left, size, fall, delay, opacity], i) => (
                <span
                    key={i}
                    className="snowflake"
                    style={{ left: `${left}%`, width: size, height: size, opacity, animationDuration: `${fall}s`, animationDelay: `${delay}s` }}
                />
            ))}
            <SantaSleigh />
        </div>
    );
}

/** Santa cap. Position it with className/style; it fills its box (6:5). */
export function SantaCap({ className, style }: { className?: string; style?: React.CSSProperties }) {
    return (
        <svg viewBox="0 0 120 100" className={cn('pointer-events-none', className)} style={style} aria-hidden>
            <path d="M12 76C12 38 36 6 70 6c28 0 44 20 43 48-6-12-13-17-20-15 6 11 9 24 9 37Z" fill="#d6202f" />
            <path d="M70 6c28 0 44 20 43 48-6-12-13-17-20-15C88 26 80 14 70 6Z" fill="#a91422" />
            <path d="M22 66C25 40 40 20 60 14" fill="none" stroke="#f0525f" strokeWidth="4" strokeLinecap="round" opacity=".7" />
            <circle cx="111" cy="60" r="9" fill="#fff" />
            <circle cx="113" cy="62" r="6" fill="#e9edf2" />
            <rect x="4" y="67" width="104" height="20" rx="10" fill="#fff" />
            <path d="M12 82c26 5 66 5 88 0" fill="none" stroke="#dfe5ec" strokeWidth="4" strokeLinecap="round" />
        </svg>
    );
}

/** Small cap for the corner of a square logo. Shows only while the theme is on. */
export function LogoCap() {
    return useChristmas() ? <SantaCap className="absolute -left-[20%] -top-[32%] h-[62%] w-[74%] -rotate-[18deg]" /> : null;
}

function Reindeer({ x, y, lead }: { x: number; y: number; lead?: boolean }) {
    const leg = (lx: number, back?: boolean) => (
        <path d={`M${lx} 60v24`} className={back ? 'reindeer-leg back' : 'reindeer-leg'} stroke={back ? '#7d4c26' : '#9a6234'} strokeWidth="5" strokeLinecap="round" />
    );
    return (
        <g transform={`translate(${x} ${y})`} fill="none">
            {leg(22, true)}
            {leg(52, true)}
            <path d="M12 46q-7-3-9-9 8 0 12 5Z" fill="#fff3e2" />
            <path d="M12 52c0-11 12-14 26-13 8 0 12-2 16-10l5-9 13 5-5 18c-2 13-8 22-20 23-14 2-35 2-35-14Z" fill="#b0743f" />
            <path d="M20 60c9 5 24 5 32 1 5-3 8-8 10-14 1 14-6 20-16 20-9 1-20 1-26-7Z" fill="#d9a873" />
            {leg(28)}
            {leg(58)}
            <path d="M60 11 53-6m3 7-10-4m13-2 5-9M67 10l5-17m-2 7 10-5m-9-3-2-9" stroke="#8a5a30" strokeWidth="3" strokeLinecap="round" />
            <path d="M57 14q-9-4-12 2 5 5 12 3Z" fill="#9a6234" />
            <path d="M56 17c1-8 14-10 19-3l12 8c4 4 1 10-5 10H67c-8 0-12-7-11-15Z" fill="#b0743f" />
            <path d="M75 23l12-1c4 4 1 10-5 10h-8Z" fill="#d9a873" />
            <circle cx="70" cy="18" r="2.2" fill="#22150b" />
            {lead && <circle cx="88" cy="23" r="9" fill="#ff3b3b" opacity=".3" />}
            <circle cx="88" cy="23" r={lead ? 5 : 3.2} fill={lead ? '#ff2b2b' : '#22150b'} />
            <path d="M54 30l15 7" stroke="#d6202f" strokeWidth="5" strokeLinecap="round" />
            <circle cx="63" cy="38" r="3.4" fill="#ffd23f" />
            <path d="M38 39v27" stroke="#d6202f" strokeWidth="4" />
        </g>
    );
}

/** Santa in his sleigh, pulled by three reindeer. Flies left to right. */
function SantaSleigh() {
    return (
        <svg viewBox="0 -24 520 164" className="santa-sleigh overflow-visible" fill="none">
            {/* reins */}
            <path d="M128 58C200 82 330 56 462 36" stroke="#7a1a22" strokeWidth="2.5" />
            <Reindeer x={196} y={24} />
            <Reindeer x={296} y={14} />
            <Reindeer x={400} y={2} lead />

            {/* sack of gifts */}
            <path d="M22 66C12 34 30 14 48 16c22 0 34 24 28 52Z" fill="#8a5a30" />
            <path d="M34 20q14 8 28-1" stroke="#ffd23f" strokeWidth="4" strokeLinecap="round" />
            <path d="M24 2h19v18H24Z" fill="#3ddc84" /><path d="M33.5 2v18M24 10h19" stroke="#fff" strokeWidth="3" />
            <path d="M46-2l17 4-4 17-16-4Z" fill="#4da3ff" /><path d="M54 0l-4 17" stroke="#fff" strokeWidth="3" />

            {/* Santa */}
            <path d="M76 80C74 52 84 40 100 40s28 14 28 40Z" fill="#d6202f" />
            <path d="M76 71h51" stroke="#22150b" strokeWidth="6" /><rect x="97" y="66" width="11" height="10" rx="2" fill="#ffd23f" />
            <path d="M106 52q14 2 24 6" stroke="#a91422" strokeWidth="11" strokeLinecap="round" />
            <circle cx="133" cy="59" r="6.5" fill="#fff" />
            <circle cx="104" cy="26" r="15" fill="#f6c7a4" />
            <path d="M91 27c-2 18 6 28 15 28s17-9 14-25c-4 5-8 3-11 2-5 3-12 3-18-5Z" fill="#fff" />
            <circle cx="117" cy="26" r="3.6" fill="#ee9b80" />
            <circle cx="110" cy="21" r="1.9" fill="#22150b" />
            <path d="M88 16C88-2 98-12 108-8c6 2 11 12 12 23Z" fill="#d6202f" />
            <path d="M100-8C88-14 74-6 72 6c8-6 14-4 18 2Z" fill="#a91422" />
            <circle cx="72" cy="8" r="6" fill="#fff" />
            <path d="M88 16q16-6 33-1" stroke="#fff" strokeWidth="8" strokeLinecap="round" />

            {/* sleigh */}
            <path d="M8 58c-4-12 10-18 16-8 6 12 14 18 32 18h68c12 0 16-10 24-18 8-6 18 2 12 12-10 14-10 42-42 42H52C22 104 14 84 8 58Z" fill="#c21a28" />
            <path d="M22 72c8 8 18 10 32 10h70c12 0 18-4 24-12" stroke="#ffd23f" strokeWidth="4" strokeLinecap="round" />
            <path d="M52 104v14M116 104v14" stroke="#e0a526" strokeWidth="5" />
            <path d="M22 120h122c16 0 24-8 22-18" stroke="#ffd23f" strokeWidth="6" strokeLinecap="round" />
        </svg>
    );
}
