import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApiUser } from '@/lib/shipping/auth';
import { createShipmentForOrder } from '@/lib/shipping/service';

const bodySchema = z.object({
  orderId: z.string().uuid('Valid orderId is required'),
  weightKg: z.number().positive().max(50).optional(),
  lengthCm: z.number().positive().max(300).optional(),
  breadthCm: z.number().positive().max(300).optional(),
  heightCm: z.number().positive().max(300).optional(),
  isCod: z.boolean().optional(),
  codAmount: z.number().nonnegative().optional(),
  pickupLocation: z.string().min(1).max(100).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAdminApiUser();
  if (!auth.ok) return auth.response;

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || 'Invalid request.' },
      { status: 400 }
    );
  }

  const result = await createShipmentForOrder(parsed.data.orderId, {
    dimensions: {
      weightKg: parsed.data.weightKg,
      lengthCm: parsed.data.lengthCm,
      breadthCm: parsed.data.breadthCm,
      heightCm: parsed.data.heightCm,
    },
    isCod: parsed.data.isCod,
    codAmount: parsed.data.codAmount,
    pickupLocation: parsed.data.pickupLocation,
  });

  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
