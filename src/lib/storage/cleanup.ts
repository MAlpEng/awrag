import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

type ServiceRoleClient = SupabaseClient<Database>;

const PAGE_SIZE = 100;

export async function deleteStorageFolder(
  client: ServiceRoleClient,
  bucket: string,
  folderPrefix: string
): Promise<{ deleted: number; errors: string[] }> {
  const errors: string[] = [];
  let totalDeleted = 0;
  let offset = 0;

  while (true) {
    const { data: files, error: listError } = await client.storage
      .from(bucket)
      .list(folderPrefix, { limit: PAGE_SIZE, offset });

    if (listError) {
      errors.push(`list failed for "${folderPrefix}": ${listError.message}`);
      break;
    }

    if (!files || files.length === 0) {
      break;
    }

    const paths = files.map((f) => `${folderPrefix}/${f.name}`);

    const { error: removeError } = await client.storage
      .from(bucket)
      .remove(paths);

    if (removeError) {
      errors.push(`remove failed for "${folderPrefix}": ${removeError.message}`);
    } else {
      totalDeleted += paths.length;
    }

    if (files.length < PAGE_SIZE) {
      break;
    }

    offset += PAGE_SIZE;
  }

  return { deleted: totalDeleted, errors };
}
