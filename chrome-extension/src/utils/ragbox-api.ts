import type { RAGBoxSearchResponse, RAGBoxSearchResult, Project } from '../types';
import { RAGBOX_CONFIG } from '../types';
import { AuthManager } from './auth';
import { ProjectManager } from './project-manager';
import { formatDocumentsContext } from './context-format';

export class RAGBoxAPI {
  static async search(query: string, limit: number = 10): Promise<RAGBoxSearchResponse> {
    const apiKey = await AuthManager.getApiKey();

    if (!apiKey) {
      throw new Error('Not authenticated');
    }

    // Get selected projects and build request body
    const selectedProjectIds = await ProjectManager.getSelectedProjectIds();
    const body: any = {
      query,
      limit,
      enable_multi_concept: false // Changed from true to false as default
    };

    // Only add project_ids if specific projects are selected
    if (selectedProjectIds && selectedProjectIds.length > 0) {
      body.project_ids = selectedProjectIds;
    }

    const response = await fetch(`${RAGBOX_CONFIG.apiUrl}/search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      if (response.status === 401) {
        await AuthManager.clearAuthState();
        throw new Error('Invalid API key');
      }
      const errorBody = await response.json().catch(() => null);
      const serverMessage = errorBody?.error || response.statusText || `HTTP ${response.status}`;
      throw new Error(`Search failed: ${serverMessage}`);
    }

    const data: RAGBoxSearchResponse = await response.json();

    console.log('[awRAG Extension] 🔍 API Response received:', {
      success: data.success,
      resultCount: data.data?.results?.length || 0,
      totalUniqueDocuments: data.data?.total_unique_documents || 0,
      totalChunks: data.data?.total_chunks || 0
    });

    return data;
  }

  static formatContext(response: RAGBoxSearchResponse): string {
    console.log('[awRAG Extension] 📝 Formatting context...');

    // Handle nested response structure from backend
    if (!response.success || !response.data) {
      console.log('[awRAG Extension] ❌ No results to format');
      return '<documents/>';
    }

    const results = response.data.results ?? [];

    if (results.length === 0) {
      console.log('[awRAG Extension] ❌ No results to format');
      return '<documents/>';
    }

    console.log('[awRAG Extension] 📊 Response data structure:', {
      hasResults: true,
      resultCount: response.data.result_count,
      totalUniqueDocuments: response.data.total_unique_documents,
      totalChunks: response.data.total_chunks
    });

    // Format v2: `<documents>`/`<document>`/`<passage>` with explicit ids and
    // metadata in attributes. Scores never enter the context (see context-format.ts).
    return formatDocumentsContext(results);
  }

  static async generateAnswer(
    query: string,
    context: string,
    docsOnly: boolean,
    taskInstruction: string | undefined,
    onChunk: (text: string) => void,
    onDone: () => void,
    onError: (error: string) => void
  ): Promise<void> {
    const apiKey = await AuthManager.getApiKey();
    if (!apiKey) {
      onError('Not authenticated');
      return;
    }

    const appUrl = 'https://awrag.io';
    const body: Record<string, unknown> = { query, context, docsOnly };
    if (taskInstruction) {
      body.taskInstruction = taskInstruction;
    }

    let response: Response;
    try {
      response = await fetch(`${appUrl}/api/v1/answer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      onError('Network error — please check your connection');
      return;
    }

    if (!response.ok) {
      if (response.status === 401) {
        await AuthManager.clearAuthState();
        onError('Invalid API key');
      } else {
        onError(`Answer generation failed: ${response.statusText}`);
      }
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      onError('No stream available');
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          try {
            const data = JSON.parse(raw);
            if (data.type === 'text_delta' && data.text) {
              onChunk(data.text);
            } else if (data.type === 'done') {
              onDone();
              return;
            }
          } catch { /* skip unparseable lines */ }
        }
      }
      onDone();
    } catch (err) {
      onError('Stream interrupted — please try again');
    }
  }

  static async fetchProjects(): Promise<Project[]> {
    const apiKey = await AuthManager.getApiKey();

    if (!apiKey) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${RAGBOX_CONFIG.apiUrl}/projects`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        await AuthManager.clearAuthState();
        throw new Error('Invalid API key');
      }
      throw new Error(`Failed to fetch projects: ${response.statusText}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  static async downloadDocument(documentId: string): Promise<Blob> {
    const apiKey = await AuthManager.getApiKey();
    if (!apiKey) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${RAGBOX_CONFIG.apiUrl}/documents/${documentId}/download`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        await AuthManager.clearAuthState();
        throw new Error('Invalid API key');
      }
      throw new Error(`Download failed: ${response.statusText}`);
    }

    return response.blob();
  }

  static async getDocumentMarkdown(documentId: string): Promise<{ markdown: string; filename: string }> {
    const apiKey = await AuthManager.getApiKey();
    if (!apiKey) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${RAGBOX_CONFIG.apiUrl}/documents/${documentId}/markdown`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      }
    });

    if (!response.ok) {
      if (response.status === 401) {
        await AuthManager.clearAuthState();
        throw new Error('Invalid API key');
      }
      if (response.status === 404) {
        throw new Error('Markdown not available for this document');
      }
      throw new Error(`Failed to fetch markdown: ${response.statusText}`);
    }

    const data = await response.json();
    return data.data;
  }
}
