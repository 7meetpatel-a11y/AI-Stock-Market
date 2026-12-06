import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=missing_code', request.url));
  }

  try {
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/auth/callback/google`;

    const response = await fetch(`${BACKEND_URL}/auth/google/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code, redirect_uri: redirectUri }),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(data.detail || 'Authentication failed')}`, request.url));
    }

    // Store tokens in cookies and redirect to dashboard
    const response_redirect = NextResponse.redirect(new URL('/dashboard', request.url));

    // Set cookies for access token and refresh token
    if (data.access_token) {
      response_redirect.cookies.set('access_token', data.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: '/',
      });
    }
    if (data.refresh_token) {
      response_redirect.cookies.set('refresh_token', data.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: '/',
      });
    }

    return response_redirect;
  } catch (error) {
    return NextResponse.redirect(new URL('/login?error=connection_failed', request.url));
  }
}