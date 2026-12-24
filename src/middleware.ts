import { NextRequest, NextResponse } from 'next/server';
import { isCountryBlockedServer } from './lib/services/geolocationService';

async function getCountryFromAPI(ip: string): Promise<string> {
  try {
    const response = await fetch(`https://ipapi.co/${ip}/country_code/`);
    if (response.ok) {
      const countryCode = await response.text();
      return countryCode.trim().toUpperCase();
    }
  } catch (error) {
    console.error('Failed to fetch country from API:', error);
  }
  return 'UNKNOWN';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for static files and API routes that don't need geo-blocking
  if (
    pathname.startsWith('/_next/static') ||
    pathname.startsWith('/_next/image') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/robots') ||
    pathname.startsWith('/sitemap') ||
    pathname === '/blocked'
  ) {
    return NextResponse.next();
  }

  // Get IP address for geolocation
  const ip = request.ip || request.headers.get('x-forwarded-for') || 'unknown';

  // Get country from available sources
  let country = 'UNKNOWN';

  // 1. Try Cloudflare country header (if using Cloudflare CDN)
  if (request.headers.get('cf-ipcountry')) {
    country = request.headers.get('cf-ipcountry')!.toUpperCase();
  }
  // 2. Fallback to API call
  else if (ip !== 'unknown' && process.env.NODE_ENV !== 'development') {
    country = await getCountryFromAPI(ip);
  }

  // Check if country is blocked
  const blockedCountries = process.env.NEXT_PUBLIC_BLOCKED_COUNTRIES;
  if (blockedCountries && isCountryBlockedServer(country, blockedCountries)) {
    // Redirect to blocked page
    const blockedUrl = new URL('/blocked', request.url);
    return NextResponse.redirect(blockedUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};