'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useDocumentStatusListener } from '@/hooks/useDocumentStatusListener';

/**
 * Client component wrapper for document status Realtime listener
 *
 * Fetches current user and subscribes to document processing completion events.
 * Shows toast notifications when documents finish processing.
 */
export function DocumentStatusListener() {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();

    // Get current user
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id || null);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id || null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Use the Realtime listener hook
  useDocumentStatusListener(userId);

  return null; // This component doesn't render anything
}
