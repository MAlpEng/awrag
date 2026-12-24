import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

/*
 * Der Code-Tausch passiert serverseitig. Danach geht es entweder auf `next`
 * (interner Pfad, z. B. /update-password nach einem Recovery-Link), auf die
 * Checkout-Bestaetigung bei gesetztem `plan`, sonst auf das Dashboard.
 *
 * Wichtig: `redirect()` arbeitet in Next ueber ein geworfenes Signal. Steht der
 * Aufruf in einem try/catch, schluckt der catch-Block auch die erfolgreiche
 * Weiterleitung und die Seite landet immer im Fehlerzweig. Deshalb wird das
 * Ziel hier berechnet und erst nach dem try/catch angesteuert.
 */
function isInternalPath(value: string | undefined): value is string {
  return !!value && value.startsWith('/') && !value.startsWith('//');
}

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: {
    code?: string;
    error?: string;
    error_description?: string;
    plan?: string;
    next?: string;
  };
}) {
  const { code, error, error_description, plan, next } = searchParams;

  if (error) {
    // Handle auth error (e.g., invalid token, expired link)
    console.error('Auth callback error:', error, error_description);
    redirect('/login?error=' + encodeURIComponent(error_description || error));
  }

  if (code) {
    const supabase = await createClient();
    let destination = '/app/dashboard';

    try {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError) {
        console.error('Code exchange error:', exchangeError);
        destination =
          '/login?error=' + encodeURIComponent('Failed to confirm email. Please try again.');
      } else {
        // Success! Log plan parameter for debugging
        console.log('[Auth Callback] Email confirmed successfully');
        console.log('[Auth Callback] Plan parameter:', plan);
        console.log('[Auth Callback] All searchParams:', searchParams);

        if (isInternalPath(next)) {
          console.log('[Auth Callback] Redirecting to requested internal path:', next);
          destination = next;
        } else if (plan && ['professional', 'team'].includes(plan)) {
          console.log(
            '[Auth Callback] ✅ Valid paid plan selected, redirecting to confirmation page'
          );
          // Redirect to confirmation page (NOT directly to checkout)
          destination = `/app/checkout/confirm?plan=${plan}`;
        } else if (plan) {
          console.warn(
            '[Auth Callback] ⚠️ Invalid plan parameter:',
            plan,
            '- redirecting to dashboard'
          );
        } else {
          console.log('[Auth Callback] No plan parameter, redirecting to dashboard (free tier)');
        }
      }
    } catch (err) {
      console.error('Unexpected auth error:', err);
      destination =
        '/login?error=' + encodeURIComponent('An unexpected error occurred. Please try again.');
    }

    redirect(destination);
  }

  // No code provided, redirect to login
  redirect('/login');
}
