import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import sql from '@/lib/db';

/**
 * Connection to the Team Hub (separate app). HUB_SSO_SECRET must be the same in both projects.
 * Tickets name one website user, last 60 seconds, and are never sent to the browser except the
 * one-time login ticket.
 */
export const HUB_URL = (process.env.HUB_URL || 'https://codesprintlabs-hub.vercel.app').replace(/\/+$/, '');

export const hubConfigured = () => (process.env.HUB_SSO_SECRET || '').length >= 32;

/** 'codesprintlabs-hub' signs a person in; 'codesprintlabs-hub-api' is for our server's own calls. */
export function hubTicket(userId: string | number, audience: 'codesprintlabs-hub' | 'codesprintlabs-hub-api') {
    return jwt.sign({}, process.env.HUB_SSO_SECRET as string, {
        algorithm: 'HS256',
        expiresIn: 60,
        issuer: 'codesprintlabs.com',
        audience,
        subject: String(userId),
        jwtid: randomUUID(),
    });
}

/** Why this user can't use the hub, or null when they can. The hub checks again itself. */
export async function hubBlockedReason(user: { id: string | number; role: string }) {
    if (!hubConfigured()) return { status: 503, message: 'Team Hub is not connected yet. Please try again later.' };
    if (user.role === 'admin') return null;
    const enrolled = await sql`
        SELECT 1 FROM enrollment_requests
        WHERE "userId"::text = ${String(user.id)}
          AND status IN ('approved', 'completion_requested', 'completed')
        LIMIT 1
    `;
    return enrolled.length > 0 ? null : { status: 403, message: 'This opens once your internship application is approved.' };
}
