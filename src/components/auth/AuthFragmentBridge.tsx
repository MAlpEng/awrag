'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';

/*
 * GoTrue schneidet bei Recovery- und Bestaetigungslinks den Pfad aus
 * redirect_to ab, es landet immer die nackte Startseite mit der Session im
 * URL-Fragment (#access_token=...&type=recovery). Diese Komponente haengt im
 * Root-Layout, uebernimmt die Session und schickt den Nutzer auf die richtige
 * Seite. Sie greift nicht ein, solange kein Auth-Fragment in der Adresse steht.
 */
export default function AuthFragmentBridge() {
  useEffect(() => {
    const rawHash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : '';
    if (!rawHash) return;

    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const type = params.get('type');

    const supabase = createClient();

    /*
     * Kommt ein PKCE-Code auf einer beliebigen Seite an (Weiterleitungen
     * koennen den Pfad verlieren), wird er hier getauscht und der Nutzer auf
     * die Passwortseite geschickt. Der Tausch muss im Browser passieren.
     */
    const code = new URLSearchParams(window.location.search).get('code');
    if (code && !accessToken) {
      supabase.auth
        .exchangeCodeForSession(code)
        .then(({ error }) => {
          if (error) return;
          window.location.replace('/update-password');
        })
        .catch(() => undefined);
      return;
    }

    if (!accessToken || !refreshToken) return;

    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) return;

        const target =
          type === 'recovery'
            ? '/update-password'
            : type === 'signup' || type === 'email'
              ? '/app'
              : null;

        if (!target) {
          window.history.replaceState(null, '', window.location.pathname);
          return;
        }

        // replace, damit der Token nicht im Verlauf bleibt
        window.location.replace(target);
      })
      .catch(() => undefined);
  }, []);

  return null;
}
