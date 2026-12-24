import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import { getUserSubscription, type UserSubscription } from '@/lib/fastspring/subscription';

export interface DashboardMetrics {
  overview: {
    totalProjects: number;
    totalDocuments: number;
    totalStorage: number;
    processedDocuments: number;
  };
  usage: {
    documentsUsed: number;
    documentsLimit: number;
    searchesUsed: number;
    searchesLimit: number;
  };
  subscription: UserSubscription;
}

export async function getDashboardMetrics(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<DashboardMetrics> {
  const [projectsCount, allDocuments, subscription] = await Promise.all([
    supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId),

    supabase
      .from('documents')
      .select('file_size, status')
      .eq('user_id', userId),

    getUserSubscription(supabase, userId),
  ]);

  const totalProjects = projectsCount.count || 0;
  const totalDocuments = allDocuments.data?.length || 0;
  const totalStorage = allDocuments.data?.reduce((sum, d) => sum + (d.file_size || 0), 0) || 0;
  const processedDocuments = allDocuments.data?.filter(d => d.status === 'completed').length || 0;

  const sub = subscription || {
    id: 'free',
    user_id: userId,
    plan_id: null,
    status: 'free' as const,
    billing_email: null,
    renews_at: null,
    ends_at: null,
    trial_ends_at: null,
    current_usage: {
      documents_used: 0,
      searches_used: 0,
      reranked_searches_used: 0,
      period_start: null,
      period_end: null,
    },
    plan: {
      slug: 'free',
      name: 'Free',
      limits: {
        documents: 50,
        searches_per_month: 100,
        reranked_searches_per_month: 10,
      },
    },
  };

  return {
    overview: {
      totalProjects,
      totalDocuments,
      totalStorage,
      processedDocuments,
    },
    usage: {
      documentsUsed: totalDocuments,
      documentsLimit: sub.plan?.limits.documents || 100,
      searchesUsed: sub.current_usage.searches_used,
      searchesLimit: sub.plan?.limits.searches_per_month || 100,
    },
    subscription: sub,
  };
}
