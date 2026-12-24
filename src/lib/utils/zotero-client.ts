/**
 * Zotero API client for importing libraries into RAGBox
 * Documentation: https://www.zotero.org/support/dev/web_api/v3/basics
 */

const ZOTERO_API_BASE = 'https://api.zotero.org';

export interface ZoteroCollection {
  key: string;
  version: number;
  library: {
    type: string;
    id: number;
    name: string;
  };
  data: {
    key: string;
    version: number;
    name: string;
    parentCollection?: string;
  };
  itemCount?: number;
}

export interface ZoteroItem {
  key: string;
  version: number;
  library: {
    type: string;
    id: number;
    name: string;
  };
  data: {
    key: string;
    version: number;
    itemType: string;
    title?: string;
    creators?: Array<{
      creatorType: string;
      firstName?: string;
      lastName?: string;
      name?: string;
    }>;
    abstractNote?: string;
    publicationTitle?: string;
    date?: string;
    DOI?: string;
    tags?: Array<{
      tag: string;
    }>;
    // Extended fields from Zotero API
    conferenceName?: string;
    proceedingsTitle?: string;
    publisher?: string;
    place?: string;
    pages?: string;
    volume?: string;
    issue?: string;
    series?: string;
    seriesNumber?: string;
    edition?: string;
    numPages?: string;
    numberOfVolumes?: string;
    ISBN?: string;
    ISSN?: string;
    url?: string;
    accessDate?: string;
    archive?: string;
    archiveLocation?: string;
    libraryCatalog?: string;
    callNumber?: string;
    rights?: string;
    extra?: string;
    shortTitle?: string;
    language?: string;
    dateAdded?: string;
    dateModified?: string;
    [key: string]: any; // Allow other Zotero fields
  };
}

export interface ZoteroAttachment {
  key: string;
  data: {
    itemType: 'attachment';
    linkMode: string;
    contentType: string;
    filename: string;
  };
}

export interface ZoteroLibraryStats {
  collections: ZoteroCollection[];
  totalItems: number;
  estimatedCost: number;
}

/**
 * Fetch all collections from a Zotero library
 */
export async function fetchZoteroCollections(
  userId: string,
  apiKey: string
): Promise<ZoteroCollection[]> {
  const collections: ZoteroCollection[] = [];
  let start = 0;
  const limit = 100;

  while (true) {
    const url = `${ZOTERO_API_BASE}/users/${userId}/collections?start=${start}&limit=${limit}`;

    const response = await fetch(url, {
      headers: {
        'Zotero-API-Key': apiKey,
        'Zotero-API-Version': '3',
        'User-Agent': 'RAGBox/1.0 (https://awrag.io)'
      }
    });

    await handleRateLimit(response);

    if (!response.ok) {
      throw new Error(`Failed to fetch collections: ${response.status} ${response.statusText}`);
    }

    const batch: ZoteroCollection[] = await response.json();
    collections.push(...batch);

    // Check if we've reached the end
    if (batch.length < limit) {
      break;
    }

    start += limit;
  }

  return collections;
}

/**
 * Fetch items from a Zotero library with optional collection filter
 */
export async function fetchZoteroItems(
  userId: string,
  apiKey: string,
  options: {
    collectionKey?: string;
    start?: number;
    limit?: number;
  } = {}
): Promise<{ items: ZoteroItem[]; totalResults: number }> {
  const { collectionKey, start = 0, limit = 100 } = options;

  // Build URL with correct endpoint path for collection filtering
  let url;
  if (collectionKey) {
    // Use collection-specific endpoint when filtering by collection
    url = `${ZOTERO_API_BASE}/users/${userId}/collections/${collectionKey}/items?itemType=-attachment&start=${start}&limit=${limit}`;
  } else {
    // Use general items endpoint for all items
    url = `${ZOTERO_API_BASE}/users/${userId}/items?itemType=-attachment&start=${start}&limit=${limit}`;
  }

  const response = await fetch(url, {
    headers: {
      'Zotero-API-Key': apiKey,
      'Zotero-API-Version': '3',
      'User-Agent': 'RAGBox/1.0 (https://awrag.io)'
    }
  });

  await handleRateLimit(response);

  if (!response.ok) {
    throw new Error(`Failed to fetch items: ${response.status} ${response.statusText}`);
  }

  const items: ZoteroItem[] = await response.json();
  const totalResults = parseInt(response.headers.get('Total-Results') || '0', 10);

  return { items, totalResults };
}

/**
 * Fetch attachments for a specific Zotero item
 */
export async function fetchZoteroItemAttachments(
  userId: string,
  itemKey: string,
  apiKey: string
): Promise<ZoteroAttachment[]> {
  const url = `${ZOTERO_API_BASE}/users/${userId}/items/${itemKey}/children`;

  const response = await fetch(url, {
    headers: {
      'Zotero-API-Key': apiKey,
      'Zotero-API-Version': '3',
      'User-Agent': 'RAGBox/1.0 (https://awrag.io)'
    }
  });

  await handleRateLimit(response);

  if (!response.ok) {
    throw new Error(`Failed to fetch item attachments: ${response.status} ${response.statusText}`);
  }

  const children: ZoteroAttachment[] = await response.json();

  // Filter for PDF attachments only
  return children.filter(child =>
    child.data.itemType === 'attachment' &&
    child.data.contentType === 'application/pdf' &&
    child.data.linkMode === 'imported_file'
  );
}

/**
 * Download a PDF attachment from Zotero
 * Note: This endpoint redirects to AWS, so we need to follow redirects
 */
export async function downloadZoteroPDF(
  userId: string,
  attachmentKey: string,
  apiKey: string
): Promise<Buffer> {
  const url = `${ZOTERO_API_BASE}/users/${userId}/items/${attachmentKey}/file`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Zotero-API-Key': apiKey,
      'Zotero-API-Version': '3',
      'User-Agent': 'RAGBox/1.0 (https://awrag.io)'
    },
    redirect: 'follow' // Follow redirects to AWS
  });

  await handleRateLimit(response);

  if (!response.ok) {
    throw new Error(`Failed to download PDF: ${response.status} ${response.statusText}`);
  }

  if (response.headers.get('Content-Type') !== 'application/pdf') {
    throw new Error(`Expected PDF but got: ${response.headers.get('Content-Type')}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Handle Zotero API rate limiting
 * Checks for Backoff and Retry-After headers and implements delays
 */
export async function handleRateLimit(response: Response): Promise<void> {
  // Check for Backoff header (preferred by Zotero)
  const backoffHeader = response.headers.get('Backoff');
  if (backoffHeader) {
    const backoffSeconds = parseInt(backoffHeader, 10);
    console.log(`Zotero API backoff requested: ${backoffSeconds}s`);
    await new Promise(resolve => setTimeout(resolve, backoffSeconds * 1000));
    return;
  }

  // Check for Retry-After header on 429 responses
  if (response.status === 429) {
    const retryAfterHeader = response.headers.get('Retry-After');
    if (retryAfterHeader) {
      const retryAfterSeconds = parseInt(retryAfterHeader, 10);
      console.log(`Zotero API rate limited: retry after ${retryAfterSeconds}s`);
      await new Promise(resolve => setTimeout(resolve, retryAfterSeconds * 1000));
      return;
    }

    // Fallback exponential backoff if no Retry-After header
    console.log('Zotero API rate limited: using exponential backoff');
    await new Promise(resolve => setTimeout(resolve, 5000)); // 5 second default
  }
}

/**
 * Get item count for a specific collection
 */
async function fetchCollectionItemCount(
  userId: string,
  apiKey: string,
  collectionKey: string
): Promise<number> {
  console.log(`Fetching item count for collection: ${collectionKey}`);
  const { totalResults } = await fetchZoteroItems(userId, apiKey, {
    collectionKey,
    limit: 1  // We only need the count, not the items
  });
  console.log(`Collection ${collectionKey} has ${totalResults} items`);
  return totalResults;
}

/**
 * Get library statistics for preview
 */
export async function getZoteroLibraryStats(
  userId: string,
  apiKey: string
): Promise<ZoteroLibraryStats> {
  // Fetch collections first
  const collections = await fetchZoteroCollections(userId, apiKey);

  // Get total items count (first page to get Total-Results header)
  const { totalResults } = await fetchZoteroItems(userId, apiKey, { limit: 1 });

  // Fetch real item counts for each collection in parallel
  const collectionsWithCounts = await Promise.all(
    collections.map(async (col) => ({
      ...col,
      itemCount: await fetchCollectionItemCount(userId, apiKey, col.key)
    }))
  );

  console.log('Collections with counts:', collectionsWithCounts.map(c => ({
    key: c.key,
    name: c.data.name,
    itemCount: c.itemCount
  })));

  // Estimate cost (rough calculation based on Cohere pricing)
  // Assuming average 10 pages per paper, ~500 tokens per page = 5000 tokens per paper
  // Cohere Embed v4: $0.1 per 1M tokens
  const estimatedTokens = totalResults * 5000;
  const estimatedCost = (estimatedTokens / 1_000_000) * 0.1;

  return {
    collections: collectionsWithCounts,
    totalItems: totalResults,
    estimatedCost: Math.round(estimatedCost * 100) / 100 // Round to 2 decimal places
  };
}

/**
 * Extract clean metadata from Zotero item for storage
 * Extracts ALL available fields from Zotero API response
 */
export function extractZoteroMetadata(item: ZoteroItem): Record<string, any> {
  const { data } = item;

  // Extract authors from creators
  const authors = data.creators?.map(creator => {
    if (creator.name) {
      return creator.name;
    }
    return [creator.firstName, creator.lastName].filter(Boolean).join(' ');
  }).filter(Boolean) || [];

  // Extract year from date
  let year: number | null = null;
  if (data.date) {
    const yearMatch = data.date.match(/\d{4}/);
    if (yearMatch) {
      year = parseInt(yearMatch[0], 10);
    }
  }

  // Extract tags
  const tags = data.tags?.map(tag => tag.tag) || [];

  // Extract ISSN from extra field if present
  let issn: string | null = null;
  if (data.extra) {
    const issnMatch = data.extra.match(/ISSN:\s*([0-9]{4}-[0-9]{3}[0-9Xx])/i);
    if (issnMatch) {
      issn = issnMatch[1];
    }
  }

  // Build comprehensive metadata object with ALL available fields
  return {
    // Core fields (always present)
    title: data.title || 'Untitled',
    authors,
    year,
    doi: data.DOI || null,
    journal: data.publicationTitle || null,
    tags,

    // Extended fields (optional)
    itemType: data.itemType || null,
    abstract: data.abstractNote || null,

    // Publication details
    publicationTitle: data.publicationTitle || null,
    conferenceName: data.conferenceName || null,
    proceedingsTitle: data.proceedingsTitle || null,
    publisher: data.publisher || null,
    series: data.series || null,
    edition: data.edition || null,

    // Volume, issue, pages
    volume: data.volume || null,
    issue: data.issue || null,
    pages: data.pages || null,

    // Location and dates
    place: data.place || null,
    date: data.date || null,
    accessDate: data.accessDate || null,

    // Identifiers
    isbn: data.ISBN || null,
    issn: issn || data.ISSN || null,
    callNumber: data.callNumber || null,

    // URLs and archives
    url: data.url || null,
    archiveLocation: data.archiveLocation || data.archive || null,

    // Language and rights
    language: data.language || null,
    rights: data.rights || null,

    // Zotero-specific
    zoteroKey: data.key,
    zoteroVersion: data.version,
    extra: data.extra || null,
    shortTitle: data.shortTitle || null,

    // Dates (metadata tracking)
    dateAdded: data.dateAdded || null,
    dateModified: data.dateModified || null,
  };
}

/**
 * Validate Zotero API credentials using /keys/current endpoint
 */
export async function validateZoteroCredentials(
  userId: string,
  apiKey: string
): Promise<{ valid: boolean; error?: string; actualUserId?: string }> {
  try {
    // Use /keys/current endpoint to validate API key and get user info
    const url = `${ZOTERO_API_BASE}/keys/current`;

    const response = await fetch(url, {
      headers: {
        'Zotero-API-Key': apiKey,
        'Zotero-API-Version': '3',
        'User-Agent': 'RAGBox/1.0 (https://awrag.io)'
      }
    });

    if (response.status === 403) {
      return { valid: false, error: 'Invalid API key or insufficient permissions' };
    }

    if (response.status === 404) {
      return { valid: false, error: 'API key not found' };
    }

    if (!response.ok) {
      return { valid: false, error: `API error: ${response.status} ${response.statusText}` };
    }

    // Parse the response to get actual user ID
    const keyInfo = await response.json();

    // Extract the user ID from the key info response
    // The response should contain access permissions including userID
    if (keyInfo && keyInfo.access && keyInfo.access.user) {
      const actualUserId = keyInfo.access.user.id?.toString();

      // If a userId was provided, verify it matches the key's actual user
      if (userId && actualUserId && userId !== actualUserId) {
        return {
          valid: false,
          error: `User ID mismatch: provided ${userId} but API key belongs to user ${actualUserId}`
        };
      }

      return { valid: true, actualUserId };
    }

    return { valid: true };
  } catch (error) {
    return { valid: false, error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}