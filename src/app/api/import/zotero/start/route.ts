import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/utils/supabase-service';
import type { MetadataEnvelope } from '@/types/metadata';
import {
  fetchZoteroCollections,
  fetchZoteroItems,
  fetchZoteroItemAttachments,
  downloadZoteroPDF,
  extractZoteroMetadata,
  validateZoteroCredentials
} from '@/lib/utils/zotero-client';
import {
  createImport,
  startImport,
  completeImport,
  failImport,
  addError,
  incrementProcessed,
  setCurrentCollection,
  generateImportId
} from '@/lib/utils/import-progress';
import { processUpload } from '@/lib/services/upload-processor';
import { cleanMetadata } from '@/lib/services/metadata-enrichment';

export const maxDuration = 300; // 5 minutes for large file processing

export async function POST(request: NextRequest) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Check user authentication
    let user;
    try {
      const { data: { user: authenticatedUser }, error: authError } = await Promise.race([
        supabase.auth.getUser(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Auth timeout')), 8000)
        )
      ]) as any;

      if (authError || !authenticatedUser) {
        return NextResponse.json(
          { success: false, error: 'Authentication required' },
          { status: 401 }
        );
      }

      user = authenticatedUser;
    } catch (authTimeoutError) {
      console.error('Auth timeout:', authTimeoutError);
      return NextResponse.json(
        { success: false, error: 'Authentication service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Parse request body
    const { userId, apiKey, selectedCollections } = await request.json();

    if (!userId || !apiKey || !selectedCollections || !Array.isArray(selectedCollections)) {
      return NextResponse.json(
        { success: false, error: 'Missing required parameters: userId, apiKey, and selectedCollections' },
        { status: 400 }
      );
    }

    // Check document quota (subscription limits) before starting import
    const { data: userSubscription } = await supabase
      .from('subscriptions')
      .select('plan:subscription_plans(limits)')
      .eq('user_id', user.id)
      .single();

    const { count: currentDocCount } = await supabase
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const docLimit = (userSubscription?.plan as any)?.limits?.documents || 50;

    // Get rough estimate of total items to be imported
    let totalItems = 0;
    try {
      for (const collectionKey of selectedCollections) {
        const { totalResults } = await fetchZoteroItems(userId, apiKey, { collectionKey, limit: 1 });
        totalItems += totalResults;
      }
    } catch (error) {
      console.error('Failed to estimate total items:', error);
      totalItems = selectedCollections.length * 10; // Rough fallback estimate
    }

    if ((currentDocCount || 0) + totalItems > docLimit) {
      console.log(`Document limit would be exceeded: ${currentDocCount}/${docLimit} docs + ${totalItems} new docs would exceed limit`);
      return NextResponse.json(
        {
          success: false,
          error: `Document limit would be exceeded (${docLimit} documents). Please delete some documents to import new ones or upgrade your plan.`,
          currentCount: currentDocCount,
          limit: docLimit,
          requestedCount: totalItems
        },
        { status: 403 }
      );
    }

    console.log(`Starting Zotero import for user: ${userId}, collections: ${selectedCollections.length}`);

    // Validate credentials
    const credentialValidation = await validateZoteroCredentials(userId, apiKey);
    if (!credentialValidation.valid) {
      return NextResponse.json(
        { success: false, error: credentialValidation.error || 'Invalid Zotero credentials' },
        { status: 400 }
      );
    }

    // Use the validated user ID (from API response) if available, fallback to provided userId
    const validatedUserId = credentialValidation.actualUserId || userId;

    // Generate import ID
    const importId = generateImportId();

    // Create import tracking
    createImport({
      id: importId,
      userId: user.id,
      zoteroUserId: validatedUserId,
      selectedCollections,
      totalItems
    });

    // Start import process asynchronously (don't await)
    processZoteroImport(importId, userId, apiKey, selectedCollections, user.id)
      .catch(error => {
        console.error('Import process failed:', error);
        failImport(importId, error.message || 'Import process failed');
      });

    return NextResponse.json({
      success: true,
      data: {
        importId,
        status: 'started',
        totalItems,
        message: 'Import started successfully. Use the importId to track progress.'
      }
    });

  } catch (error) {
    console.error('Import start error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to start import'
      },
      { status: 500 }
    );
  }
}

/**
 * Main import processing function - runs asynchronously
 */
async function processZoteroImport(
  importId: string,
  zoteroUserId: string,
  apiKey: string,
  selectedCollections: string[],
  ragboxUserId: string
) {
  try {
    console.log(`\n🚀 Starting Zotero import: ${importId}`);
    const importStartTime = Date.now();

    // Mark import as running
    startImport(importId);

    // Initialize Supabase client for server operations
    const supabase = await createClient();

    // Get collections info
    const collections = await fetchZoteroCollections(zoteroUserId, apiKey);
    const collectionMap = new Map(collections.map(c => [c.key, c.data.name]));

    let processedCount = 0;

    // Process each selected collection
    for (const collectionKey of selectedCollections) {
      const collectionName = collectionMap.get(collectionKey) || collectionKey;
      console.log(`Processing collection: ${collectionName}`);

      setCurrentCollection(importId, collectionName);

      // Ensure project exists for this collection
      let projectId: string;
      try {
        // Try to find existing project for this collection
        const { data: existingProject } = await supabase
          .from('projects')
          .select('id')
          .eq('name', collectionName)
          .eq('user_id', ragboxUserId)
          .single();

        if (existingProject) {
          projectId = existingProject.id;
        } else {
          const { data: newProject, error: projectError } = await supabase
            .from('projects')
            .insert({
              name: collectionName,
              description: `Imported from Zotero collection: ${collectionName}`,
              user_id: ragboxUserId
            })
            .select('id')
            .single();

          if (projectError) {
            if (projectError.code === '23505') {
              const { data: fallback } = await supabase
                .from('projects')
                .select('id')
                .eq('name', collectionName)
                .eq('user_id', ragboxUserId)
                .single();

              if (fallback) {
                projectId = fallback.id;
              } else {
                throw new Error(`Project ${collectionName} vanished after constraint hit`);
              }
            } else {
              throw new Error(`Failed to create project for collection ${collectionName}: ${projectError.message}`);
            }
          } else if (newProject) {
            projectId = newProject.id;
          }
        }
      } catch (projectError) {
        console.error('Project creation/lookup failed:', projectError);
        addError(importId, `Failed to create project for collection ${collectionName}`);
        continue; // Skip this collection but continue with others
      }

      // Fetch items in this collection with pagination
      let start = 0;
      const limit = 50; // Process in smaller batches to avoid timeouts
      let hasMore = true;

      while (hasMore) {
        try {
          const { items } = await fetchZoteroItems(zoteroUserId, apiKey, {
            collectionKey,
            start,
            limit
          });

          if (items.length === 0) {
            hasMore = false;
            break;
          }

          // Process each item
          for (const item of items) {
            try {
              await processZoteroItem(
                importId,
                item,
                zoteroUserId,
                apiKey,
                projectId,
                ragboxUserId,
                collectionName
              );
              processedCount++;
              incrementProcessed(importId);
            } catch (itemError) {
              console.error(`Failed to process item ${item.key}:`, itemError);
              addError(importId, `Failed to process item "${item.data.title || item.key}": ${itemError.message}`);
            }

            // Add small delay to be nice to APIs
            await new Promise(resolve => setTimeout(resolve, 100));
          }

          start += limit;
          hasMore = items.length === limit;

        } catch (collectionError) {
          console.error(`Failed to fetch items for collection ${collectionName}:`, collectionError);
          addError(importId, `Failed to fetch items from collection ${collectionName}: ${collectionError.message}`);
          hasMore = false; // Stop processing this collection
        }
      }

      // Add delay between collections
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Mark import as completed
    completeImport(importId);
    const totalImportTime = ((Date.now() - importStartTime) / 1000).toFixed(2);
    console.log(`\n🎉 Import completed: ${importId}`);
    console.log(`   Total time: ${totalImportTime}s`);
    console.log(`   Items processed: ${processedCount}`);
    console.log(`   Average per item: ${(parseFloat(totalImportTime) / Math.max(processedCount, 1)).toFixed(2)}s\n`);

  } catch (error) {
    console.error('Import processing failed:', error);
    failImport(importId, error instanceof Error ? error.message : 'Import processing failed');
  }
}

async function processZoteroItem(
  importId: string,
  item: any,
  zoteroUserId: string,
  apiKey: string,
  projectId: string,
  ragboxUserId: string,
  collectionName: string
) {
  let documentId: string | null = null;
  let storagePath: string | null = null;

  try {
    console.log(`\n========================================`);
    console.log(`📄 [${item.key}] Starting item: ${item.data.title}`);
    const itemStartTime = Date.now();

    const attachments = await fetchZoteroItemAttachments(zoteroUserId, item.key, apiKey);

    const pdfAttachments = attachments.filter(
      att => att.data.contentType === 'application/pdf'
    );

    if (pdfAttachments.length === 0) {
      console.log(`No PDF attachments found for item: ${item.data.title || item.key}`);
      return;
    }

    const attachment = pdfAttachments[0];

    try {
      // ==============================================================
      // PHASE A: Download + Metadata
      // ==============================================================
      console.log(`⏱️ [${item.key}] Starting download from Zotero...`);
      const downloadStart = Date.now();

      const pdfBuffer = await downloadZoteroPDF(zoteroUserId, attachment.key, apiKey);

      const downloadTime = ((Date.now() - downloadStart) / 1000).toFixed(2);
      const fileSizeMB = (pdfBuffer.length / 1024 / 1024).toFixed(2);
      console.log(`📥 [${item.key}] Download complete: ${downloadTime}s, Size: ${fileSizeMB}MB`);

      const zoteroMetadata = extractZoteroMetadata(item);
      const metadataEnvelope: MetadataEnvelope = {
        source: 'zotero',
        raw: zoteroMetadata,
        normalized: cleanMetadata(zoteroMetadata)
      };

      // ==============================================================
      // PHASE B: Storage + Document Record
      // ==============================================================
      const supabase = await createClient();

      const fileName = attachment.data.filename || `${item.key}.pdf`;
      documentId = crypto.randomUUID();
      const fileExtension = fileName.split('.').pop()?.toLowerCase() || 'pdf';
      const projectSlug = collectionName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      storagePath = `${ragboxUserId}/${projectSlug}/${documentId}.${fileExtension}`;

      console.log(`⏱️ [${item.key}] Starting upload to Supabase...`);
      const uploadStart = Date.now();

      const { error: uploadError } = await supabase.storage
        .from('ragbox-docs')
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: false
        });

      const uploadTime = ((Date.now() - uploadStart) / 1000).toFixed(2);

      if (uploadError) {
        console.error(`❌ [${item.key}] Upload FAILED after ${uploadTime}s: ${uploadError.message}`);
        throw new Error(`Failed to upload PDF file: ${uploadError.message}`);
      }
      console.log(`📤 [${item.key}] Upload complete: ${uploadTime}s`);

      const { error: docError } = await supabase
        .from('documents')
        .insert({
          id: documentId,
          filename: fileName,
          original_name: attachment.data.filename || `${item.data.title || 'Untitled'}.pdf`,
          storage_path: storagePath,
          file_size: pdfBuffer.length,
          status: 'processing',
          project_id: projectId,
          user_id: ragboxUserId,
          zotero_key: item.key,
          metadata: null,
          document_summary: null,
          summary_embedding: null
        });

      if (docError) {
        throw new Error(`Failed to store document record: ${docError.message}`);
      }

      console.log(`✅ [${item.key}] Document record created: ${documentId}`);

      // ==============================================================
      // PHASE C: Process via upload pipeline
      // Handles: extraction, markdown persistence, summary, chunking,
      // embedding enqueue (fire-and-forget). Workers update status.
      // ==============================================================
      console.log(`⏱️ [${item.key}] Starting processUpload...`);
      const processStart = Date.now();

      await processUpload(ragboxUserId, documentId, storagePath, fileName, pdfBuffer.length);

      const processTime = ((Date.now() - processStart) / 1000).toFixed(2);
      console.log(`🔧 [${item.key}] processUpload complete: ${processTime}s`);

      // ==============================================================
      // PHASE D: Zotero Metadata Overlay
      // Overwrites summary_extraction metadata with richer source:'zotero'
      // On failure: log warning, don't fail (doc still has summary_extraction)
      // ==============================================================
      try {
        await supabase
          .from('documents')
          .update({ metadata: metadataEnvelope })
          .eq('id', documentId);

        console.log(`✅ [${item.key}] Zotero metadata overlay applied`);
      } catch (overlayError) {
        console.warn(`⚠️ [${item.key}] Zotero metadata overlay failed (continuing):`, overlayError);
      }

      const totalItemTime = ((Date.now() - itemStartTime) / 1000).toFixed(2);
      console.log(`✅ [${item.key}] Item complete in ${totalItemTime}s`);
      console.log(`   Breakdown: Download: ${downloadTime}s | Upload: ${uploadTime}s | Process: ${processTime}s`);
      console.log(`========================================\n`);

    } catch (itemError) {
      const failTime = ((Date.now() - itemStartTime) / 1000).toFixed(2);
      console.error(`❌ [${item.key}] Failed after ${failTime}s:`, itemError);
      console.error(`   File: ${item.data.title || item.key}`);
      console.error(`   Error: ${itemError instanceof Error ? itemError.message : String(itemError)}`);
      addError(importId, `Failed to process "${item.data.title || item.key}": ${itemError instanceof Error ? itemError.message : String(itemError)}`);

      if (documentId) {
        try {
          const supabase = await createClient();

          await supabase
            .from('document_chunks')
            .delete()
            .eq('document_id', documentId);

          if (storagePath) {
            try {
              const serviceClient = createServiceRoleClient();
              const markdownPath = storagePath.replace(/\.[^.]+$/, '.md');
              const { error: storageError } = await serviceClient.storage
                .from('ragbox-docs')
                .remove([storagePath, markdownPath]);

              if (storageError) {
                console.error(`⚠️ [${item.key}] Failed to delete storage file:`, storageError);
              } else {
                console.log(`✅ [${item.key}] Storage file deleted`);
              }
            } catch (storageError) {
              console.error(`⚠️ [${item.key}] Storage deletion error (continuing):`, storageError);
            }
          }

          await supabase
            .from('documents')
            .delete()
            .eq('id', documentId);
          console.log(`🗑️ [${item.key}] Document deleted (complete rollback)`);
        } catch (deleteError) {
          console.error(`Failed to delete document during rollback:`, deleteError);
        }
      }
    }

  } catch (error) {
    console.error(`Failed to process item ${item.key}:`, error);
    throw error;
  }
}