import sql from '@/lib/db';

/** Client project enquiries submitted from the Services page. */
let ensured = false;

export async function ensureEnquiriesSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS enquiries (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT,
            company TEXT,
            service TEXT,
            budget TEXT,
            message TEXT,
            status TEXT DEFAULT 'new',
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    ensured = true;
}
