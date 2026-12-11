import sql from '@/lib/db';

/**
 * Sends one notification per target user in a single query (INSERT ... SELECT),
 * instead of one round trip per user.
 */
export async function notifyAnnouncement(announcement: Record<string, any>) {
    const message = String(announcement.content || '').slice(0, 100) + '...';
    const audience = announcement.targetAudience || 'all';
    try {
        await sql`
            INSERT INTO notifications ("userId", title, message, type, "read", "createdAt", created_at, updated_at)
            SELECT u.id::text, ${announcement.title}, ${message}, 'announcement', false, NOW(), NOW(), NOW()
            FROM users u
            WHERE CASE ${audience}::text
                WHEN 'students' THEN u.role = 'student' AND u.status = 'active'
                WHEN 'admins' THEN u.role = 'admin'
                ELSE u.status = 'active'
            END
        `;
    } catch (error) {
        console.error('notifyAnnouncement error:', error);
    }
}
