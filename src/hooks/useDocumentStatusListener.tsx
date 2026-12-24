'use client';

import { useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useSuccessToast } from './useToast';

/**
 * Supabase Realtime listener for document processing completion
 *
 * Listens for document status changes and shows toast notifications when
 * documents finish processing. Works across all pages since it's used in layout.
 */
export function useDocumentStatusListener(userId: string | null) {
  const successToast = useSuccessToast();

  useEffect(() => {
    if (!userId) {
      return; // Don't subscribe if user not logged in
    }

    const supabase = createClient();

    // Subscribe to document status changes for this user
    const channel = supabase
      .channel('document-status-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'documents',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newDocument = payload.new as {
            id: string;
            status: string;
            original_name: string;
          };

          // Only show toast when document becomes processed
          if (newDocument.status === 'processed') {
            successToast(
              `✅ ${newDocument.original_name} is now searchable`,
              'Your document has been processed and is ready for AI querying'
            );
          }
        }
      )
      .subscribe();

    // Cleanup subscription on unmount
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, successToast]);
}
