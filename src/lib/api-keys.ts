import { createHash, randomBytes } from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type ApiScope =
  | 'search'
  | 'projects:read'
  | 'projects:write'
  | 'documents:read'
  | 'documents:write';

/**
 * Check whether a key is allowed to perform an action.
 * An empty or missing scope list means full access (legacy keys).
 */
export function hasScope(
  scopes: string[] | null | undefined,
  scope: ApiScope
): boolean {
  if (!scopes || scopes.length === 0) {
    return true;
  }
  return scopes.includes(scope);
}

/**
 * Generate a secure API key
 * Format: rbx_ + 32 random alphanumeric characters
 */
export function generateApiKey(): string {
  // Generate 24 random bytes (will give us 32 base64-url-safe chars)
  const randomBuffer = randomBytes(24);

  // Convert to base64url format (URL-safe, no padding)
  const randomString = randomBuffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');

  // Return with rbx_ prefix
  return `rbx_${randomString}`;
}

/**
 * Hash an API key using SHA-256
 * This is a one-way hash that cannot be reversed
 */
export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/**
 * Extract the key prefix for display
 * Shows first 8 characters for identification
 */
export function getKeyPrefix(key: string): string {
  return key.substring(0, 8);
}

/**
 * Create a Supabase client with service role for bypassing RLS
 * This is needed for API key validation
 */
function createServiceRoleClient() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}

/**
 * Validate an API key against the database
 * Returns user_id if valid, null if invalid
 */
export async function validateApiKeyFromDb(key: string): Promise<{
  isValid: boolean;
  userId?: string;
  keyId?: string;
  scopes?: string[];
  projectIds?: string[] | null;
  expiresAt?: string | null;
  error?: string;
}> {
  try {
    // Hash the provided key
    const keyHash = hashApiKey(key);

    // Create Supabase client with service role for bypassing RLS
    const supabase = createServiceRoleClient();

    // Query the api_keys table for matching hash
    const { data: apiKey, error } = await supabase
      .from('api_keys')
      .select('user_id, id, scopes, project_ids, expires_at')
      .eq('key_hash', keyHash)
      .single();

    if (error || !apiKey) {
      return {
        isValid: false,
        error: 'Invalid API key'
      };
    }

    // Reject expired keys without touching last_used_at
    if (apiKey.expires_at && Date.parse(apiKey.expires_at) <= Date.now()) {
      return {
        isValid: false,
        error: 'API key expired'
      };
    }

    // Update last_used_at timestamp
    await supabase
      .from('api_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', apiKey.id);

    return {
      isValid: true,
      userId: apiKey.user_id,
      keyId: apiKey.id,
      scopes: apiKey.scopes ?? [],
      projectIds: apiKey.project_ids ?? null,
      expiresAt: apiKey.expires_at ?? null
    };
  } catch (error) {
    console.error('API key validation error:', error);
    return {
      isValid: false,
      error: 'Failed to validate API key'
    };
  }
}

/**
 * Create a new API key for a user
 * Returns the plaintext key (only shown once) and metadata
 */
export async function createApiKey(
  userId: string,
  name?: string,
  opts?: { scopes?: ApiScope[]; projectIds?: string[]; expiresAt?: string }
): Promise<{
  success: boolean;
  key?: string;
  prefix?: string;
  id?: string;
  error?: string;
}> {
  try {
    // Generate new API key
    const apiKey = generateApiKey();
    const keyHash = hashApiKey(apiKey);
    const keyPrefix = getKeyPrefix(apiKey);

    // TEMPORARY LOGGING FOR HASH INVESTIGATION
    console.log('🔐 API KEY CREATION - Hash Comparison Debug', {
      auth_mode: 'api_key_creation',
      key_preview: apiKey.substring(0, 10),
      key_hash: keyHash.substring(0, 16) + '...',
      timestamp: new Date().toISOString()
    });

    // Create Supabase client
    const supabase = await createClient();

    // Insert into database
    const { data, error } = await supabase
      .from('api_keys')
      .insert({
        user_id: userId,
        key_hash: keyHash,
        key_prefix: keyPrefix,
        name: name || null,
        scopes: opts?.scopes ?? [],
        project_ids: opts?.projectIds ?? null,
        expires_at: opts?.expiresAt ?? null
      })
      .select('id, created_at')
      .single();

    if (error) {
      console.error('Failed to create API key:', error);
      return {
        success: false,
        error: 'Failed to create API key'
      };
    }

    // Return the plaintext key (only time it's available)
    return {
      success: true,
      key: apiKey,
      prefix: keyPrefix,
      id: data.id
    };
  } catch (error) {
    console.error('API key creation error:', error);
    return {
      success: false,
      error: 'Failed to generate API key'
    };
  }
}

/**
 * List all API keys for a user
 * Returns metadata only, no plaintext keys
 */
export async function listApiKeys(userId: string) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('api_keys')
      .select('id, name, key_prefix, created_at, last_used_at, scopes, project_ids, expires_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return {
      success: true,
      data: data || []
    };
  } catch (error) {
    console.error('Failed to list API keys:', error);
    return {
      success: false,
      error: 'Failed to list API keys',
      data: []
    };
  }
}

/**
 * Delete an API key
 * Verifies ownership via RLS
 */
export async function deleteApiKey(keyId: string, userId: string) {
  try {
    const supabase = await createClient();

    const { error } = await supabase
      .from('api_keys')
      .delete()
      .eq('id', keyId)
      .eq('user_id', userId);

    if (error) {
      throw error;
    }

    return {
      success: true,
      message: 'API key deleted successfully'
    };
  } catch (error) {
    console.error('Failed to delete API key:', error);
    return {
      success: false,
      error: 'Failed to delete API key'
    };
  }
}