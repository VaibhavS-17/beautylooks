import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  let next = searchParams.get('next') ?? '/account';
  if (!next.startsWith('/') || next.startsWith('//')) {
    next = '/account';
  }

  // Forward token_hash links to the POST confirmation page so email scanners don't burn the token
  if (tokenHash && type) {
    const confirmUrl = new URL('/auth/confirm', origin);
    confirmUrl.searchParams.set('token_hash', tokenHash);
    confirmUrl.searchParams.set('type', type);
    confirmUrl.searchParams.set('next', next);
    return NextResponse.redirect(confirmUrl);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // Auth error — redirect to login with error flag
  return NextResponse.redirect(`${origin}/login?error=auth`);
}
