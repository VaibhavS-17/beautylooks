import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApiUser } from '@/lib/shipping/auth';
import { getShippingRates } from '@/lib/shipping/service';

const bodySchema = z.object({
  deliveryPostcode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  cod: z.boolean().optional(),
  weightKg: z.number().positive().max(50).optional(),
  lengthCm: z.number().positive().max(300).optional(),
  breadthCm: z.number().positive().max(300).optional(),
  heightCm: z.number().positive().max(300).optional(),
  declaredValue: z.number().nonnegative().optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdminApiUser();
  if (!auth.ok) return auth.response;

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid input.' },
      { status: 400 }
    );
  }

  const result = await getShippingRates(parsed.data);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
