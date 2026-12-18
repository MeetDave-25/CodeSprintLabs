import React from 'react';

/*
 * Vector versions of the story's offer-letter and certificate cards, so the
 * sample student name is editable text rather than baked into a PNG.
 */

export const SAMPLE_FIRST_NAME = 'Meet';
export const SAMPLE_FULL_NAME = 'Meet Dave';

const SANS = { fontFamily: 'var(--font-inter), system-ui, sans-serif' };
const SERIF = { fontFamily: 'var(--font-serif), Georgia, serif', fontStyle: 'italic' as const };
const MONO = { fontFamily: 'var(--font-mono), ui-monospace, monospace' };

function Shadow({ id }: { id: string }) {
    return (
        <filter id={id} x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="28" stdDeviation="30" floodColor="#000" floodOpacity="0.22" />
        </filter>
    );
}

export function OfferCard({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 1032 942" className={className} role="img" aria-label={`Offer letter for ${SAMPLE_FULL_NAME}`}>
            <defs><Shadow id="story-offer-shadow" /></defs>
            <rect x="96" y="96" width="840" height="750" rx="28" fill="#fcfbf5" filter="url(#story-offer-shadow)" />

            <rect x="160" y="160" width="56" height="56" rx="12" fill="#0a0a0a" />
            <g transform="translate(174 174) scale(1.17)" fill="none" stroke="#c6ff2e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
            </g>
            <text x="232" y="198" fontSize="27" fontWeight="700" fill="#0a0a0a" style={SANS}>CodeSprint Labs</text>
            <text x="872" y="196" fontSize="18" letterSpacing="4" textAnchor="end" fill="#777" style={SANS}>OFFER LETTER</text>

            <text x="160" y="314" fontSize="45" fontWeight="700" letterSpacing="-1" fill="#0a0a0a" style={SANS}>
                Welcome aboard, {SAMPLE_FIRST_NAME}.
            </text>
            <g fontSize="22.5" fill="#555" style={SANS}>
                <text x="160" y="372">We are pleased to offer you a place on the Web Development</text>
                <text x="160" y="411">internship, starting Monday. You will receive daily tasks and</text>
                <text x="160" y="449">mentor reviews throughout the program.</text>
            </g>

            <g fill="#e8e6da">
                <rect x="160" y="500" width="712" height="12" rx="6" />
                <rect x="160" y="528" width="656" height="12" rx="6" />
                <rect x="160" y="556" width="684" height="12" rx="6" />
                <rect x="160" y="584" width="428" height="12" rx="6" />
            </g>
            <line x1="160" y1="653" x2="872" y2="653" stroke="#dddbd2" strokeWidth="2" />

            <text x="160" y="736" fontSize="48" fill="#0a0a0a" style={SERIF}>CodeSprint Labs</text>
            <text x="160" y="774" fontSize="19" letterSpacing="3" fill="#777" style={SANS}>PROGRAM TEAM</text>

            <circle cx="824" cy="734" r="48" fill="#c6ff2e" />
            <path d="M806 735l12 12 24-25" fill="none" stroke="#0a0a0a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

export function CertificateCard({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 1312 942" className={className} role="img" aria-label={`Certificate of completion for ${SAMPLE_FULL_NAME}`}>
            <defs><Shadow id="story-cert-shadow" /></defs>
            <rect x="96" y="96" width="1120" height="750" rx="30" fill="#fcfbf5" filter="url(#story-cert-shadow)" />
            <rect x="122" y="122" width="1068" height="698" rx="22" fill="none" stroke="#0a0a0a" strokeWidth="4" />

            <circle cx="656" cy="236" r="48" fill="#0a0a0a" />
            <g transform="translate(638 218) scale(1.5)" fill="none" stroke="#c6ff2e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="6" />
                <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
            </g>

            <g textAnchor="middle" style={SANS}>
                <text x="656" y="330" fontSize="20" letterSpacing="5" fill="#666">CERTIFICATE OF COMPLETION</text>
                <text x="656" y="390" fontSize="25" fill="#666">This certifies that</text>
                <text x="656" y="482" fontSize="88" fill="#0a0a0a" style={SERIF}>{SAMPLE_FULL_NAME}</text>
                <text x="656" y="550" fontSize="25" fill="#666">has successfully completed the</text>
                <text x="656" y="615" fontSize="43" fontWeight="700" letterSpacing="-1" fill="#0a0a0a">Web Development Internship</text>
            </g>

            <rect x="424" y="682" width="464" height="72" rx="36" fill="#f1efe8" />
            <text x="464" y="727" fontSize="24" fill="#0a0a0a" style={MONO}>CERT-2026-8F3K2Q1M</text>
            <g transform="translate(756 706)" fill="none" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
            </g>
            <text x="792" y="727" fontSize="24" fontWeight="700" fill="#0a0a0a" style={SANS}>Valid</text>
        </svg>
    );
}
