import { NextResponse } from 'next/server';

/** Lightweight check that the Vercel/Next process itself is alive. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'billing-frontend',
    hasApiOrigin: Boolean(process.env.API_ORIGIN || process.env.NEXT_PUBLIC_API_URL),
  });
}
