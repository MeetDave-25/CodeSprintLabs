import sql from '@/lib/db';
import { pushToAdmins, pushToUsers } from '@/lib/push';

export interface NotifyInput {
    userId: string | number;
    title: string;
    message: string;
    /** Category shown in the bell menu, e.g. 'enrollment', 'task', 'certificate'. */
    type?: string;
    /** Page to open from the bell menu and when the phone notification is tapped. */
    link?: string;
    /** Same tag replaces an older phone notification instead of stacking. */
    tag?: string;
}

/**
 * In-app notification (bell menu) + phone/desktop push, in one call.
 * Never throws: a failed notification must not fail the action that caused it.
 */
export async function notifyUser(n: NotifyInput) {
    const userId = String(n.userId);
    try {
        await sql`
            INSERT INTO notifications ("userId", title, message, type, "read", link, "createdAt", created_at, updated_at)
            VALUES (${userId}, ${n.title}, ${n.message}, ${n.type || 'info'}, false, ${n.link || null}, NOW(), NOW(), NOW())
        `;
    } catch (error) {
        console.error('notifyUser insert error:', error);
    }
    await pushToUsers([userId], { title: n.title, body: n.message, url: n.link, tag: n.tag });
}

/** Notify every admin (bell menu + phone push). Never throws. */
export async function notifyAdmins(n: Omit<NotifyInput, 'userId'>) {
    try {
        await sql`
            INSERT INTO notifications ("userId", title, message, type, "read", link, "createdAt", created_at, updated_at)
            SELECT u.id::text, ${n.title}, ${n.message}, ${n.type || 'info'}, false, ${n.link || null}, NOW(), NOW(), NOW()
            FROM users u WHERE u.role = 'admin'
        `;
    } catch (error) {
        console.error('notifyAdmins insert error:', error);
    }
    await pushToAdmins({ title: n.title, body: n.message, url: n.link, tag: n.tag });
}

/**
 * Sends one notification per target user in a single query (INSERT ... SELECT),
 * instead of one round trip per user, then pushes it to their phones.
 */
export async function notifyAnnouncement(announcement: Record<string, any>) {
    const content = String(announcement.content || '');
    const message = content.length > 100 ? content.slice(0, 100) + '...' : content;
    const audience = announcement.targetAudience || 'all';
    try {
        const rows = await sql`
            INSERT INTO notifications ("userId", title, message, type, "read", "createdAt", created_at, updated_at)
            SELECT u.id::text, ${announcement.title}, ${message}, 'announcement', false, NOW(), NOW(), NOW()
            FROM users u
            WHERE CASE ${audience}::text
                WHEN 'students' THEN u.role = 'student' AND u.status = 'active'
                WHEN 'admins' THEN u.role = 'admin'
                ELSE u.status = 'active'
            END
            RETURNING "userId"
        `;
        await pushToUsers(
            (rows as any[]).map((r) => r.userId),
            { title: String(announcement.title || 'Announcement'), body: message, url: '/student/dashboard', tag: 'announcement' }
        );
    } catch (error) {
        console.error('notifyAnnouncement error:', error);
    }
}
