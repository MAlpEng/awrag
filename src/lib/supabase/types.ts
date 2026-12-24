// Supabase Database Types
// This file will be auto-generated using: supabase gen types typescript

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
          subscription_tier: 'free' | 'starter' | 'pro' | 'enterprise';
        };
        Insert: {
          id?: string;
          email: string;
          name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
          subscription_tier?: 'free' | 'starter' | 'pro' | 'enterprise';
        };
        Update: {
          id?: string;
          email?: string;
          name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
          subscription_tier?: 'free' | 'starter' | 'pro' | 'enterprise';
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
          document_count: number;
          total_size: number;
          is_public: boolean;
          settings: any; // JSON field
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
          document_count?: number;
          total_size?: number;
          is_public?: boolean;
          settings?: any;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          description?: string | null;
          created_at?: string;
          updated_at?: string;
          document_count?: number;
          total_size?: number;
          is_public?: boolean;
          settings?: any;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          id: string;
          project_id: string;
          user_id: string;
          filename: string;
          original_name: string;
          file_type: string;
          file_size: number;
          storage_path: string;
          status: 'uploading' | 'uploaded' | 'processing' | 'processed' | 'failed' | 'deleted';
          created_at: string;
          updated_at: string;
          processed_at: string | null;
          chunk_count: number | null;
          metadata: any; // JSON field
          error_message: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id: string;
          filename: string;
          original_name: string;
          file_type: string;
          file_size: number;
          storage_path: string;
          status?: 'uploading' | 'uploaded' | 'processing' | 'processed' | 'failed' | 'deleted';
          created_at?: string;
          updated_at?: string;
          processed_at?: string | null;
          chunk_count?: number | null;
          metadata?: any;
          error_message?: string | null;
        };
        Update: {
          id?: string;
          project_id?: string;
          user_id?: string;
          filename?: string;
          original_name?: string;
          file_type?: string;
          file_size?: number;
          storage_path?: string;
          status?: 'uploading' | 'uploaded' | 'processing' | 'processed' | 'failed' | 'deleted';
          created_at?: string;
          updated_at?: string;
          processed_at?: string | null;
          chunk_count?: number | null;
          metadata?: any;
          error_message?: string | null;
        };
        Relationships: [];
      };
      document_chunks: {
        Row: {
          id: string;
          document_id: string;
          content: string;
          embedding: number[];
          metadata: any; // JSON field
          created_at: string;
          page_number: number | null;
          chunk_index: number;
        };
        Insert: {
          id?: string;
          document_id: string;
          content: string;
          embedding: number[];
          metadata?: any;
          created_at?: string;
          page_number?: number | null;
          chunk_index: number;
        };
        Update: {
          id?: string;
          document_id?: string;
          content?: string;
          embedding?: number[];
          metadata?: any;
          created_at?: string;
          page_number?: number | null;
          chunk_index?: number;
        };
        Relationships: [];
      };
      mcp_connections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          provider: 'openai' | 'anthropic' | 'google' | 'cohere' | 'custom';
          api_key_encrypted: string;
          model_name: string;
          created_at: string;
          updated_at: string;
          last_used: string;
          is_active: boolean;
          settings: any; // JSON field
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          provider: 'openai' | 'anthropic' | 'google' | 'cohere' | 'custom';
          api_key_encrypted: string;
          model_name: string;
          created_at?: string;
          updated_at?: string;
          last_used?: string;
          is_active?: boolean;
          settings?: any;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          provider?: 'openai' | 'anthropic' | 'google' | 'cohere' | 'custom';
          api_key_encrypted?: string;
          model_name?: string;
          created_at?: string;
          updated_at?: string;
          last_used?: string;
          is_active?: boolean;
          settings?: any;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          id: string;
          user_id: string;
          key_hash: string;
          key_prefix: string;
          name: string | null;
          created_at: string;
          last_used_at: string | null;
          scopes: string[];
          project_ids: string[] | null;
          expires_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          key_hash: string;
          key_prefix: string;
          name?: string | null;
          created_at?: string;
          last_used_at?: string | null;
          scopes?: string[];
          project_ids?: string[] | null;
          expires_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          key_hash?: string;
          key_prefix?: string;
          name?: string | null;
          created_at?: string;
          last_used_at?: string | null;
          scopes?: string[];
          project_ids?: string[] | null;
          expires_at?: string | null;
        };
        Relationships: [];
      };
      api_usage: {
        Row: {
          id: string;
          user_id: string;
          date: string;
          embedding_requests: number;
          embedding_tokens: number;
          query_requests: number;
          storage_used: number;
          api_calls: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          date: string;
          embedding_requests?: number;
          embedding_tokens?: number;
          query_requests?: number;
          storage_used?: number;
          api_calls?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          date?: string;
          embedding_requests?: number;
          embedding_tokens?: number;
          query_requests?: number;
          storage_used?: number;
          api_calls?: number;
        };
        Relationships: [];
      };
      embedding_jobs: {
        Row: {
          id: string;
          user_id: string;
          status: string;
          payload: any;
          result: any | null;
          attempts: number;
          error_message: string | null;
          created_at: string;
          started_at: string | null;
          completed_at: string | null;
          next_retry_at: string | null;
          target: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          status?: string;
          payload: any;
          result?: any | null;
          attempts?: number;
          error_message?: string | null;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
          next_retry_at?: string | null;
          target?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          status?: string;
          payload?: any;
          result?: any | null;
          attempts?: number;
          error_message?: string | null;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
          next_retry_at?: string | null;
          target?: string;
        };
        Relationships: [];
      };
      gpu_server_state: {
        Row: {
          id: number;
          status: string;
          started_at: string | null;
          last_job_at: string | null;
          gpu_needed: boolean;
          updated_at: string;
        };
        Insert: {
          id?: number;
          status?: string;
          started_at?: string | null;
          last_job_at?: string | null;
          gpu_needed?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: number;
          status?: string;
          started_at?: string | null;
          last_job_at?: string | null;
          gpu_needed?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscription_plans: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          fastspring_product_id: string | null;
          fastspring_product_path: string;
          price_monthly: number;
          currency: string;
          limits: {
            documents: number;
            searches_per_month: number;
            reranked_searches_per_month: number;
            document_mode_calls_per_month: number;
          };
          features: string[];
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          fastspring_product_id?: string | null;
          fastspring_product_path: string;
          price_monthly: number;
          currency?: string;
          limits?: {
            documents: number;
            searches_per_month: number;
            reranked_searches_per_month: number;
          };
          features?: string[];
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          fastspring_product_id?: string | null;
          fastspring_product_path?: string;
          price_monthly?: number;
          currency?: string;
          limits?: {
            documents: number;
            searches_per_month: number;
            reranked_searches_per_month: number;
          };
          features?: string[];
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string | null;
          fastspring_subscription_id: string | null;
          fastspring_account_id: string | null;
          fastspring_order_id: string | null;
          status: 'free' | 'on_trial' | 'active' | 'paused' | 'past_due' | 'unpaid' | 'cancelled' | 'expired';
          billing_email: string | null;
          billing_name: string | null;
          trial_ends_at: string | null;
          renews_at: string | null;
          ends_at: string | null;
          current_usage: {
            documents_used: number;
            searches_used: number;
            reranked_searches_used: number;
            document_mode_calls_used: number;
            period_start: string | null;
            period_end: string | null;
          };
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan_id?: string | null;
          fastspring_subscription_id?: string | null;
          fastspring_account_id?: string | null;
          fastspring_order_id?: string | null;
          status?: 'free' | 'on_trial' | 'active' | 'paused' | 'past_due' | 'unpaid' | 'cancelled' | 'expired';
          billing_email?: string | null;
          billing_name?: string | null;
          trial_ends_at?: string | null;
          renews_at?: string | null;
          ends_at?: string | null;
          current_usage?: {
            documents_used: number;
            searches_used: number;
            reranked_searches_used: number;
            document_mode_calls_used: number;
            period_start: string | null;
            period_end: string | null;
          };
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          plan_id?: string | null;
          fastspring_subscription_id?: string | null;
          fastspring_account_id?: string | null;
          fastspring_order_id?: string | null;
          status?: 'free' | 'on_trial' | 'active' | 'paused' | 'past_due' | 'unpaid' | 'cancelled' | 'expired';
          billing_email?: string | null;
          billing_name?: string | null;
          trial_ends_at?: string | null;
          renews_at?: string | null;
          ends_at?: string | null;
          current_usage?: {
            documents_used: number;
            searches_used: number;
            reranked_searches_used: number;
            document_mode_calls_used: number;
            period_start: string | null;
            period_end: string | null;
          };
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      webhook_events: {
        Row: {
          id: string;
          fastspring_event_id: string | null;
          event_name: string;
          processed: boolean;
          processing_error: string | null;
          payload: any;
          created_at: string;
          processed_at: string | null;
        };
        Insert: {
          id?: string;
          fastspring_event_id?: string | null;
          event_name: string;
          processed?: boolean;
          processing_error?: string | null;
          payload: any;
          created_at?: string;
          processed_at?: string | null;
        };
        Update: {
          id?: string;
          fastspring_event_id?: string | null;
          event_name?: string;
          processed?: boolean;
          processing_error?: string | null;
          payload?: any;
          created_at?: string;
          processed_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      match_documents: {
        Args: {
          query_embedding: number[];
          match_threshold: number;
          match_count: number;
          project_id?: string;
        };
        Returns: {
          id: string;
          content: string;
          similarity: number;
          metadata: any;
          document: any;
        }[];
      };
      // Chunk-level hybrid (vector + keyword) search with RRF fusion.
      // Vector params use number[] to match the project's existing convention
      // (see match_documents) and how the routes pass embeddings.
      hybrid_search: {
        Args: {
          query_text: string;
          query_embedding: number[];
          user_id_param: string;
          similarity_threshold?: number;
          keyword_limit?: number;
          match_count?: number;
          project_ids_param?: string[] | null;
          date_range_param?: { from: string; to: string } | null;
          document_ids_filter?: string[] | null;
          keyword_query?: string | null;
          basket_guarantee?: boolean;
        };
        Returns: {
          chunk_id: string;
          document_id: string;
          content: string;
          chunk_index: number;
          similarity: number;
          keyword_rank: number;
          rrf_score: number;
          search_type: string;
          document_name: string;
          filename: string;
          created_at: string;
          project_id: string;
          project_name: string;
        }[];
      };
      // Stage 1 document-level basket retrieval (vector-only + optional
      // explicit document/author/title reference shortcut).
      hybrid_document_search: {
        Args: {
          query_embedding: number[];
          user_id_param: string;
          similarity_threshold?: number;
          match_count?: number;
          project_ids_param?: string[] | null;
          date_range_param?: { from: string; to: string } | null;
          explicit_doc_reference?: string | null;
        };
        Returns: {
          document_id: string;
          document_name: string;
          document_summary: string;
          similarity: number;
          keyword_rank: number;
          rrf_score: number;
          search_type: string;
          project_id: string;
        }[];
      };
      // Karte t_9fec4a66: Selbstheilung fuer Dokumente, die auf 'processing'
      // mit fehlenden Embeddings haengen (vom CPU-Worker alle 60 s gerufen).
      requeue_stuck_document_embeddings: {
        Args: {
          p_min_age_seconds?: number;
          p_max_requeues?: number;
        };
        Returns: {
          stuck_processing_jobs_killed: number;
          chunks_jobs_created: number;
          summary_jobs_created: number;
        }[];
      };
    };
    Enums: {
      subscription_tier: 'free' | 'starter' | 'pro' | 'enterprise';
      document_status: 'uploading' | 'uploaded' | 'processing' | 'processed' | 'failed' | 'deleted';
      mcp_provider: 'openai' | 'anthropic' | 'google' | 'cohere' | 'custom';
      subscription_status: 'free' | 'on_trial' | 'active' | 'paused' | 'past_due' | 'unpaid' | 'cancelled' | 'expired';
    };
  };
}