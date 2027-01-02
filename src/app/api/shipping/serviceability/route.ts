import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit } from '@/lib/rate-limit';
import { checkServiceability } from '@/lib/shipping/service';

const bodySchema = z.object({
  deliveryPostcode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  cod: z.boolean().optional(),
  weightKg: z.number().positive().max(50).optional(),
  declaredValue: z.number().nonnegative().optional(),
});

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';
    const rl = await rateLimit(`shipping:serviceability:${ip}`, 30, 60_000);
    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please try again shortly.' },
        { status: 429 }
      );
    }

    const json = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid pincode.' },
        { status: 400 }
      );
    }

    const result = await checkServiceability({
      deliveryPostcode: parsed.data.deliveryPostcode,
      cod: parsed.data.cod,
      weightKg: parsed.data.weightKg,
      declaredValue: parsed.data.declaredValue,
      includeAllCouriers: false,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err) {
    console.error('[API] /api/shipping/serviceability error:', err);
    return NextResponse.json(
      { success: false, error: "Couldn't check delivery for this pincode right now. Please try again." },
      { status: 500 }
    );
  }
}
