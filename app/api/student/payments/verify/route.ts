import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { fetchOrder, validSignature } from '@/lib/razorpay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Records a Razorpay payment only after proving it:
 * 1. the checkout signature matches (HMAC with our secret),
 * 2. Razorpay confirms the order is paid, for this student and this course,
 * 3. the payment was not recorded before.
 * The amount stored is what Razorpay says was paid, never what the browser sends.
 */
export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const orderId = String(body.razorpay_order_id || '');
        const paymentId = String(body.razorpay_payment_id || '');
        const signature = String(body.razorpay_signature || '');

        if (!validSignature(orderId, paymentId, signature)) {
            return NextResponse.json({ message: 'Payment could not be verified' }, { status: 400 });
        }

        const order = await fetchOrder(orderId);
        if (!order || order.status !== 'paid' || order.notes?.userId !== String(authUser.id) || !order.notes?.courseId) {
            return NextResponse.json({ message: 'Payment could not be verified' }, { status: 400 });
        }
        const courseId = order.notes.courseId;

        const already = await sql`SELECT id FROM payments WHERE "razorpayPaymentId" = ${paymentId} LIMIT 1`;
        if (already.length > 0) {
            return NextResponse.json({ status: 'success', message: 'Payment already recorded' });
        }

        const courseRows = await sql`SELECT title FROM courses WHERE id::text = ${courseId} LIMIT 1`;
        await sql`
            INSERT INTO payments (
                "studentId", "studentName", "courseId", "courseTitle", amount, currency, status,
                "paymentMethod", "razorpayOrderId", "razorpayPaymentId", "razorpaySignature",
                "paymentDate", created_at, updated_at
            ) VALUES (
                ${String(authUser.id)}, ${authUser.name || ''}, ${courseId},
                ${courseRows[0]?.title || null}, ${(Number(order.amount_paid) || Number(order.amount)) / 100}, 'INR', 'completed',
                'razorpay', ${orderId}, ${paymentId}, ${signature},
                NOW(), NOW(), NOW()
            )
        `;

        return NextResponse.json({ status: 'success', message: 'Payment verified and recorded' });
    } catch (error: any) {
        console.error('POST /api/student/payments/verify error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
