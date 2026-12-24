import { NextResponse, type NextRequest } from 'next/server';

// These backoffice endpoints are for local demo sessions and Sandbox checkout only.
const sandboxRoutes = [
  '/api/auth/demo',
  '/api/player/demo',
  '/api/player/topup-checkouts',
  '/api/player/me-coin/orders',
  '/api/player/me-coin/game-wallet',
  '/api/player/me-coin/game-topups',
  '/api/player/me-coin/game-topup-history',
];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname.toLowerCase().replace(/\/+$/, '');
  if (process.env.NEXT_PUBLIC_GG_LOCAL_PAYMENT_SANDBOX === '1' &&
    ['127.0.0.1','localhost'].includes(request.nextUrl.hostname) && pathname === '/api/player/demo') {
    return NextResponse.next();
  }
  if (pathname === '/api/player/me-coin' ||
    sandboxRoutes.some(route => pathname === route || pathname.startsWith(route + '/'))) {
    return NextResponse.json({ error: 'ไม่พบช่องทางนี้' }, { status: 404 });
  }
  return NextResponse.next();
}

export const config = { matcher: ['/api/:path*'] };
