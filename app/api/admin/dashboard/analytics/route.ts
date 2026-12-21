import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/dashboard/analytics
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const months = Math.min(12, Math.max(1, parseInt(searchParams.get('months') || '6')));

        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
        const since = start.toISOString();

        // One grouped query per metric, run in parallel (was months x 3 sequential queries).
        const [students, submissions, revenue] = await Promise.all([
            sql`SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS m, COUNT(*)::int AS n
                FROM users WHERE role = 'student' AND created_at >= ${since} GROUP BY 1`,
            sql`SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS m, COUNT(*)::int AS n
                FROM submissions WHERE created_at >= ${since} GROUP BY 1`,
            sql`SELECT to_char(date_trunc('month', COALESCE("paymentDate", created_at)), 'YYYY-MM') AS m,
                    COALESCE(SUM(amount), 0)::float AS n
                FROM payments
                WHERE status IN ('paid', 'completed') AND COALESCE("paymentDate", created_at) >= ${since}
                GROUP BY 1`,
        ]);

        const toMap = (rows: any[]) => new Map<string, number>(rows.map((r) => [r.m, Number(r.n) || 0]));
        const s = toMap(students);
        const sub = toMap(submissions);
        const rev = toMap(revenue);

        const monthlyData = [];
        for (let i = months - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            monthlyData.push({
                month: d.toLocaleString('en-US', { month: 'short' }),
                students: s.get(key) || 0,
                submissions: sub.get(key) || 0,
                revenue: rev.get(key) || 0,
            });
        }

        return NextResponse.json({ status: 'success', data: monthlyData });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
