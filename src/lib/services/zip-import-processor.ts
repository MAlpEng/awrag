/**
 * ZIP Import Background Processing Service
 * Two-Phase Architecture:
 *   Phase 1: Upload ALL PDFs using upload-processor.ts
 *   Phase 2: Enrich documents with metadata from citation files
 *
 * @package adm-zip - Required dependency for ZIP file extraction
 */

import { createClient } from '@/lib/supabase/server';
import type { ImportError } from '@/types/import';
import AdmZip from 'adm-zip';
import crypto from 'crypto';
import { processUpload } from './upload-processor';
import { enrichDocumentsWithMetadata } from './metadata-enrichment';

/**
 * Constants
 */
const MAX_PDF_COUNT = 100;  // Maximum PDFs allowed per ZIP
const RATE_LIMIT_DELAY = 100;  // Delay between PDFs in milliseconds

/**
 * Phase 1: Batch upload all PDFs from ZIP
 *
 * Uploads every PDF found in ZIP using existing upload-processor.ts pipeline.
 * Each PDF is ingested with metadata: null.
 *
 * @param zipBuffer - ZIP file buffer
 * @param pdfFiles - Array of PDF entries from ZIP
 * @param userId - User ID
 * @param projectId - Project ID
 * @param projectSlug - Project slug for storage paths
 * @param jobId - Import job ID for progress tracking
 * @returns Array of successfully uploaded document IDs
 */
async function batchUploadPDFs(
  zipBuffer: Buffer,
  pdfFiles: AdmZip.IZipEntry[],
  userId: string,
  projectId: string,
  projectSlug: string,
  jobId: string
): Promise<string[]> {
  console.log(`\n📦 Phase 1: Batch Upload (${pdfFiles.length} PDFs)`);

  const supabase = await createClient();
  const documentIds: string[] = [];
  let successCount = 0;
  let failCount = 0;
  const errors: Array<{ file: string; error: string }> = [];

  const zip = new AdmZip(zipBuffer);

  for (const pdfEntry of pdfFiles) {
    const fileName = pdfEntry.entryName.split('/').pop() || pdfEntry.entryName;

    try {
      console.log(`\n🔄 Uploading: ${fileName}`);

      // Check for duplicate
      const { data: existingDoc } = await supabase
        .from('documents')
        .select('id')
        .eq('original_name', fileName)
        .eq('file_size', pdfEntry.header.size)
        .eq('user_id', userId)
        .single();

      if (existingDoc) {
        console.log(`  ⏭️  Skipping duplicate: ${fileName}`);
        successCount++;
        continue;
      }

      // Generate UUID for document
      const documentId = crypto.randomUUID();
      const storagePath = `${userId}/${projectSlug}/${documentId}.pdf`;

      // Extract PDF bytes from ZIP
      const pdfBuffer = Buffer.from(pdfEntry.getData());
      console.log(`  📄 Extracted: ${pdfBuffer.length} bytes`);

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('ragbox-docs')
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: false
        });

      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`);
      }

      console.log(`  📤 Uploaded to storage: ${storagePath}`);

      // Create document record with status: processing
      const { error: docError } = await supabase
        .from('documents')
        .insert({
          id: documentId,
          filename: fileName,
          original_name: fileName,
          storage_path: storagePath,
          file_size: pdfEntry.header.size,
          status: 'processing',
          project_id: projectId,
          user_id: userId,
          metadata: null  // Will be enriched in Phase 2
        });

      if (docError) {
        throw new Error(`Document creation failed: ${docError.message}`);
      }

      console.log(`  ✅ Document record created: ${documentId}`);

      // Process via existing upload pipeline (text extraction, chunking, embeddings)
      await processUpload(
        userId,
        documentId,
        storagePath,
        fileName,
        pdfEntry.header.size
      );

      documentIds.push(documentId);
      successCount++;
      console.log(`  ✅ Upload complete: ${fileName}`);

    } catch (error: any) {
      console.error(`  ❌ Failed to upload ${fileName}:`, error);
      failCount++;
      errors.push({
        file: fileName,
        error: error.message || 'Unknown error'
      });
    }

    // Update job progress
    await supabase
      .from('import_jobs')
      .update({ processed_files: successCount + failCount })
      .eq('id', jobId);

    // Rate limiting delay
    await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_DELAY));
  }

  console.log(`\n✅ Phase 1 Complete: ${successCount} uploaded, ${failCount} failed`);

  return documentIds;
}

/**
 * Main ZIP import processing function - runs asynchronously in background
 *
 * Two-Phase Architecture:
 * - Phase 1: Upload all PDFs (reuses upload-processor.ts)
 * - Phase 2: Enrich documents with metadata from citation files
 *
 * @param jobId - Import job ID (import_jobs table)
 * @param userId - Supabase user ID
 * @param projectId - Project UUID where documents will be imported
 * @param storagePath - Supabase storage path to ZIP file
 */
export async function processZipImport(
  jobId: string,
  userId: string,
  projectId: string,
  storagePath: string
) {
  try {
    console.log(`\n🗂️  Starting ZIP import processing`);
    console.log(`   Job ID: ${jobId}`);
    console.log(`   User: ${userId}`);
    console.log(`   Project: ${projectId}`);
    console.log(`   Storage Path: ${storagePath}`);

    // Initialize Supabase client
    const supabase = await createClient();

    // ===================================================================
    // STEP 1: Update job status to 'processing'
    // ===================================================================
    const { error: updateError } = await supabase
      .from('import_jobs')
      .update({
        status: 'processing',
        started_at: new Date().toISOString()
      })
      .eq('id', jobId);

    if (updateError) {
      console.error('Failed to update job status to processing:', updateError);
      throw new Error(`Failed to update job status: ${updateError.message}`);
    }

    console.log('✅ Job status updated to: processing');

    // ===================================================================
    // STEP 2: Download ZIP from Supabase Storage
    // ===================================================================
    console.log('📦 Downloading ZIP file from storage...');

    const { data: zipData, error: downloadError } = await supabase.storage
      .from('ragbox-docs')
      .download(storagePath);

    if (downloadError || !zipData) {
      console.error('Failed to download ZIP:', downloadError);

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          errors: [{ file: 'zip', error: 'Failed to download ZIP from storage' }],
          completed_at: new Date().toISOString()
        })
        .eq('id', jobId);

      throw new Error(`Failed to download ZIP: ${downloadError?.message}`);
    }

    console.log(`✅ ZIP downloaded: ${zipData.size} bytes`);

    // ===================================================================
    // STEP 3: Extract ZIP and list files
    // ===================================================================
    console.log('📂 Extracting ZIP and listing files...');

    let pdfFiles: AdmZip.IZipEntry[];
    let zipEntries: AdmZip.IZipEntry[];
    let zipBuffer: Buffer;

    try {
      const arrayBuffer = await zipData.arrayBuffer();
      zipBuffer = Buffer.from(arrayBuffer);

      const zip = new AdmZip(zipBuffer);
      zipEntries = zip.getEntries();

      // Filter for PDF files only (exclude __MACOSX and ._ resource fork files)
      pdfFiles = zipEntries.filter(entry => {
        if (entry.isDirectory) return false;
        if (!entry.entryName.toLowerCase().endsWith('.pdf')) return false;

        // Exclude MacOS metadata files
        if (entry.entryName.includes('__MACOSX/')) return false;
        if (entry.entryName.includes('/._')) return false;
        if (entry.entryName.startsWith('._')) return false;

        return true;
      });

      console.log(`✅ ZIP extracted: ${zipEntries.length} total files, ${pdfFiles.length} PDFs`);
      console.log('PDF files found:');
      pdfFiles.forEach((file, index) => {
        console.log(`  ${index + 1}. ${file.entryName} (${file.header.size} bytes)`);
      });

    } catch (zipError) {
      console.error('Failed to extract ZIP:', zipError);

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          errors: [{
            file: 'zip',
            error: `ZIP extraction failed: ${zipError instanceof Error ? zipError.message : 'Unknown error'}`
          }],
          completed_at: new Date().toISOString()
        })
        .eq('id', jobId);

      throw zipError;
    }

    // ===================================================================
    // STEP 4: Validate PDF count
    // ===================================================================
    console.log('🔍 Validating PDF count...');

    if (pdfFiles.length > MAX_PDF_COUNT) {
      console.warn(`❌ Too many PDFs: ${pdfFiles.length} (max: ${MAX_PDF_COUNT})`);

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          errors: [{
            file: 'zip',
            error: `ZIP contains ${pdfFiles.length} PDFs, maximum allowed is ${MAX_PDF_COUNT}`
          }],
          completed_at: new Date().toISOString()
        })
        .eq('id', jobId);

      return;
    }

    if (pdfFiles.length === 0) {
      console.warn('❌ No PDF files found in ZIP');

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          errors: [{ file: 'zip', error: 'No PDF files found in ZIP' }],
          completed_at: new Date().toISOString()
        })
        .eq('id', jobId);

      return;
    }

    console.log(`✅ PDF count valid: ${pdfFiles.length} PDFs`);

    // ===================================================================
    // STEP 5: Quota Enforcement
    // ===================================================================
    console.log('🔒 Checking document quota...');

    const { data: userSubscription } = await supabase
      .from('subscriptions')
      .select('plan:subscription_plans(limits)')
      .eq('user_id', userId)
      .single();

    const { count: currentDocCount } = await supabase
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    const docLimit = (userSubscription?.plan as any)?.limits?.documents || 50;

    if ((currentDocCount || 0) + pdfFiles.length > docLimit) {
      console.warn(`❌ Quota exceeded: ${currentDocCount}/${docLimit} docs + ${pdfFiles.length} PDFs would exceed limit`);

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          completed_at: new Date().toISOString(),
          errors: [{
            file: 'quota',
            error: `Quota exceeded: ${pdfFiles.length} PDFs would exceed limit of ${docLimit} (current: ${currentDocCount})`
          }]
        })
        .eq('id', jobId);

      return;
    }

    console.log(`✅ Quota check passed: ${currentDocCount}/${docLimit} docs, ${pdfFiles.length} PDFs to import`);

    // ===================================================================
    // STEP 6: Fetch Project Details for Storage Path
    // ===================================================================
    console.log('📂 Fetching project details...');

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('name')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      console.error('Project not found:', projectError);

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          completed_at: new Date().toISOString(),
          errors: [{ file: 'project', error: 'Project not found' }]
        })
        .eq('id', jobId);

      return;
    }

    const projectSlug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    console.log(`✅ Project found: ${project.name} (slug: ${projectSlug})`);

    // Update job with total_files before processing
    await supabase
      .from('import_jobs')
      .update({ total_files: pdfFiles.length })
      .eq('id', jobId);

    // ===================================================================
    // PHASE 1: Batch Upload All PDFs
    // ===================================================================
    const documentIds = await batchUploadPDFs(
      zipBuffer,
      pdfFiles,
      userId,
      projectId,
      projectSlug,
      jobId
    );

    // ===================================================================
    // PHASE 2: Metadata Enrichment (Graceful Degradation)
    // ===================================================================
    let enrichmentStats = { matchedCount: 0, unmatchedMetadata: 0 };

    try {
      enrichmentStats = await enrichDocumentsWithMetadata(
        zipBuffer,
        userId,
        projectId
      );
    } catch (enrichmentError: any) {
      console.error('⚠️  Metadata enrichment failed (continuing):', enrichmentError.message);
      // Don't fail job - documents already ingested
      enrichmentStats.unmatchedMetadata = -1; // Indicates enrichment error
    }

    // ===================================================================
    // STEP 7: Final Job Status Update
    // ===================================================================
    const finalStatus = documentIds.length > 0 ? 'completed' : 'failed';

    await supabase
      .from('import_jobs')
      .update({
        status: finalStatus,
        successful_files: documentIds.length,
        failed_files: pdfFiles.length - documentIds.length,
        matched_count: enrichmentStats.matchedCount,
        unmatched_metadata: enrichmentStats.unmatchedMetadata,
        completed_at: new Date().toISOString()
      })
      .eq('id', jobId);

    console.log(`\n✅ ZIP import ${finalStatus}`);
    console.log(`   Job ID: ${jobId}`);
    console.log(`   Total PDFs: ${pdfFiles.length}`);
    console.log(`   ────────────────────────────────────`);
    console.log(`   ✅ Uploaded: ${documentIds.length}`);
    console.log(`   📋 Metadata Matched: ${enrichmentStats.matchedCount}`);
    console.log(`   ⏭️  Unmatched Metadata: ${enrichmentStats.unmatchedMetadata}`);
    console.log(`   ────────────────────────────────────`);
    console.log(`   Status: ${finalStatus}`);

  } catch (error) {
    console.error('\n❌ ZIP import processing failed:', error);

    try {
      const supabase = await createClient();

      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      const errors: ImportError[] = [{ file: 'zip', error: errorMessage }];

      await supabase
        .from('import_jobs')
        .update({
          status: 'failed',
          errors: errors,
          completed_at: new Date().toISOString()
        })
        .eq('id', jobId);

      console.log('Job marked as failed in database');
    } catch (dbError) {
      console.error('Failed to update job status to failed:', dbError);
    }

    throw error;

  } finally {
    // ===================================================================
    // ZIP Cleanup: Always delete ZIP after processing
    // ===================================================================
    try {
      const supabase = await createClient();

      console.log('\n🗑️  Cleaning up ZIP file...');

      const { error: deleteError } = await supabase.storage
        .from('ragbox-docs')
        .remove([storagePath]);

      if (deleteError) {
        console.error('Failed to delete ZIP file:', deleteError);
      } else {
        console.log(`✅ ZIP file cleaned up: ${storagePath}`);
      }
    } catch (cleanupError) {
      console.error('ZIP cleanup error (non-fatal):', cleanupError);
    }
  }
}
