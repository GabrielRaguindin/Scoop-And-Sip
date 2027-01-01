import { NextResponse } from 'next/server';
import { COOKIE } from './lib/server/session.js';

// Only checks that a cookie exists. API routes verify the session with requireUser.
export function proxy(request) {
  if (request.cookies.get(COOKIE)?.value) return NextResponse.next();
  const login = new URL('/login', request.url);
  login.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/pos/:path*', '/purchase-orders/:path*', '/petty-cash/:path*', '/menu/:path*', '/report/:path*', '/staff/:path*', '/import/:path*', '/history/:path*'],
};
