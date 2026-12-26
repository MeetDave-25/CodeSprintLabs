import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { parseLmsUrl } from '@/lib/programs';

/**
 * Connection to the LMS (separate app). LMS_SSO_SECRET must be the same in both projects.
 * Tickets last 60 seconds and only our server sends them.
 */
export type LmsResult =
    | { ok: true; openUrl: string; setupUrl: string | null; published: boolean }
    | { ok: false; status: number; message: string };

interface Person { name: string; email: string; phone?: string | null; organisation?: string | null }

/** Adds a person to the LMS program behind `lmsUrl`. Safe to call again for the same person. */
export async function addToLms(lmsUrl: string, person: Person, faculty: boolean): Promise<LmsResult> {
    const secret = process.env.LMS_SSO_SECRET || '';
    if (secret.length < 32) return { ok: false, status: 503, message: 'The LMS is not connected yet: add LMS_SSO_SECRET in Vercel, then redeploy.' };
    const link = parseLmsUrl(lmsUrl);
    if ('error' in link || !link.url) return { ok: false, status: 422, message: 'The LMS link of this program is not valid. Edit the program and paste it again.' };
    const { origin, pathname } = new URL(link.url);

    const ticket = jwt.sign({}, secret, {
        algorithm: 'HS256', expiresIn: 60, issuer: 'codesprintlabs.com', audience: 'codesprintlabs-lms-api', jwtid: randomUUID(),
    });
    let res: Response;
    let data: any;
    try {
        res = await fetch(`${origin}/api/bridge/enroll`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${ticket}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                slug: pathname.split('/').pop(), name: person.name, email: person.email,
                phone: person.phone || undefined, organisation: person.organisation || undefined, faculty,
            }),
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(20_000),
        });
        data = await res.json();
    } catch (error) {
        console.error('LMS unreachable:', error);
        return { ok: false, status: 502, message: 'The LMS is not answering right now. Please try again in a moment.' };
    }
    if (!res.ok || !data?.ok) {
        const message =
            data?.error === 'program-not-found' ? 'This program was not found in the LMS. Check its LMS link.'
                : data?.error === 'invalid' ? `The LMS did not accept this person's ${data.field || 'details'}.`
                    : res.status === 401 || res.status === 503 ? 'The LMS did not accept the connection: LMS_SSO_SECRET must be the same in both Vercel projects.'
                        : 'The LMS could not add this person. Please try again.';
        return { ok: false, status: 502, message };
    }
    return { ok: true, openUrl: link.url, setupUrl: data.setupPath ? origin + data.setupPath : null, published: !!data.published };
}
