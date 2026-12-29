import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApiUser } from '@/lib/shipping/auth';
import { schedulePickupForShipment } from '@/lib/shipping/service';

const bodySchema = z.object({
  shipmentId: z.string().uuid('Valid shipmentId is required'),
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

  const result = await schedulePickupForShipment(parsed.data.shipmentId);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
