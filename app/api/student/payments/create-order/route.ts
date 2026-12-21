import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { createOrder, razorpayKeys } from '@/lib/razorpay';
import { hit, tooMany } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        const limited = await hit(`pay-order:${authUser.id}`, 20, 60 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'payment attempts');

        const keys = razorpayKeys();
        if (!keys) {
            return NextResponse.json({ message: 'Online payments are not available right now. Please contact us.' }, { status: 503 });
        }

        const body = await request.json().catch(() => ({}));
        const courseId = String(body.courseId || '');
        if (!courseId) {
            return NextResponse.json({ message: 'courseId is required' }, { status: 422 });
        }

        const courses = await sql`SELECT id, title, price FROM courses WHERE id::text = ${courseId} LIMIT 1`;
        if (!courses || courses.length === 0) {
            return NextResponse.json({ message: 'Course not found' }, { status: 404 });
        }
        const course = courses[0];
        // Price always comes from the database, never from the browser.
        const amountPaise = Math.round(Number(course.price) * 100);
        if (!(amountPaise > 0)) {
            return NextResponse.json({ message: 'This course is free' }, { status: 422 });
        }

        const order = await createOrder(amountPaise, `c${course.id}-u${authUser.id}-${Date.now()}`, {
            courseId: String(course.id),
            userId: String(authUser.id),
        });

        return NextResponse.json({
            status: 'success',
            data: {
                orderId: order.id,
                amount: order.amount,
                currency: order.currency,
                courseTitle: course.title,
                key: keys.keyId,
            },
        });
    } catch (error: any) {
        console.error('POST /api/student/payments/create-order error:', error);
        return NextResponse.json({ message: 'Could not start the payment. Please try again.' }, { status: 500 });
    }
}
