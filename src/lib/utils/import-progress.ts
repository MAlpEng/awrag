/**
 * In-memory store for tracking Zotero import progress
 * Can be upgraded to Redis for production scaling
 */

export interface ImportState {
  id: string;
  userId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  totalItems: number;
  processedItems: number;
  currentCollection: string;
  errors: string[];
  startedAt: Date;
  completedAt?: Date;
  zoteroUserId: string;
  selectedCollections: string[];
}

// Simple in-memory store - can be upgraded to Redis later
const imports = new Map<string, ImportState>();

/**
 * Create a new import tracking entry
 */
export function createImport(importData: {
  id: string;
  userId: string;
  zoteroUserId: string;
  selectedCollections: string[];
  totalItems: number;
}): ImportState {
  const importState: ImportState = {
    id: importData.id,
    userId: importData.userId,
    status: 'pending',
    totalItems: importData.totalItems,
    processedItems: 0,
    currentCollection: '',
    errors: [],
    startedAt: new Date(),
    zoteroUserId: importData.zoteroUserId,
    selectedCollections: importData.selectedCollections
  };

  imports.set(importData.id, importState);
  console.log(`Created import tracking: ${importData.id}`);

  return importState;
}

/**
 * Update import progress
 */
export function updateProgress(
  importId: string,
  updates: Partial<ImportState>
): ImportState | null {
  const existing = imports.get(importId);

  if (!existing) {
    console.error(`Import not found: ${importId}`);
    return null;
  }

  // Merge updates
  const updated: ImportState = {
    ...existing,
    ...updates
  };

  // Set completion time if status is completed or failed
  if (updates.status === 'completed' || updates.status === 'failed') {
    updated.completedAt = new Date();
  }

  imports.set(importId, updated);

  console.log(`Updated import progress: ${importId}`, {
    status: updated.status,
    progress: `${updated.processedItems}/${updated.totalItems}`,
    collection: updated.currentCollection,
    errors: updated.errors.length
  });

  return updated;
}

/**
 * Get import progress by ID
 */
export function getProgress(importId: string): ImportState | null {
  return imports.get(importId) || null;
}

/**
 * Get all imports for a user (for debugging/admin purposes)
 */
export function getUserImports(userId: string): ImportState[] {
  return Array.from(imports.values()).filter(imp => imp.userId === userId);
}

/**
 * Mark import as started
 */
export function startImport(importId: string): ImportState | null {
  return updateProgress(importId, {
    status: 'running',
    startedAt: new Date()
  });
}

/**
 * Mark import as completed
 */
export function completeImport(importId: string): ImportState | null {
  return updateProgress(importId, {
    status: 'completed',
    completedAt: new Date()
  });
}

/**
 * Mark import as failed
 */
export function failImport(importId: string, error: string): ImportState | null {
  const existing = imports.get(importId);
  if (!existing) return null;

  return updateProgress(importId, {
    status: 'failed',
    errors: [...existing.errors, error],
    completedAt: new Date()
  });
}

/**
 * Add an error to the import
 */
export function addError(importId: string, error: string): ImportState | null {
  const existing = imports.get(importId);
  if (!existing) return null;

  return updateProgress(importId, {
    errors: [...existing.errors, error]
  });
}

/**
 * Increment processed items count
 */
export function incrementProcessed(importId: string, collection?: string): ImportState | null {
  const existing = imports.get(importId);
  if (!existing) return null;

  const updates: Partial<ImportState> = {
    processedItems: existing.processedItems + 1
  };

  if (collection) {
    updates.currentCollection = collection;
  }

  return updateProgress(importId, updates);
}

/**
 * Set current collection being processed
 */
export function setCurrentCollection(importId: string, collectionName: string): ImportState | null {
  return updateProgress(importId, {
    currentCollection: collectionName
  });
}

/**
 * Clean up old import records (older than 2 hours)
 * Should be called periodically to prevent memory leaks
 */
export function cleanupOldImports(): number {
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  let cleanedCount = 0;

  for (const [id, importState] of imports.entries()) {
    // Clean up completed, failed, or very old imports
    const isOld = importState.startedAt < twoHoursAgo;
    const isFinished = importState.status === 'completed' || importState.status === 'failed';

    if (isOld || isFinished) {
      imports.delete(id);
      cleanedCount++;
    }
  }

  if (cleanedCount > 0) {
    console.log(`Cleaned up ${cleanedCount} old import records`);
  }

  return cleanedCount;
}

/**
 * Get total number of tracked imports (for monitoring)
 */
export function getImportCount(): number {
  return imports.size;
}

/**
 * Generate a unique import ID
 */
export function generateImportId(): string {
  return `import_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Check if an import exists
 */
export function importExists(importId: string): boolean {
  return imports.has(importId);
}

/**
 * Delete an import (for cleanup or cancellation)
 */
export function deleteImport(importId: string): boolean {
  return imports.delete(importId);
}