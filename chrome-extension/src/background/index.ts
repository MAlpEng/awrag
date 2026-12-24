import browser from 'webextension-polyfill';
import { RAGBoxAPI } from '../utils/ragbox-api';
import { AuthManager } from '../utils/auth';
import type { MessageRequest, MessageResponse } from '../types';

if (browser.commands && browser.commands.onCommand) {
  browser.commands.onCommand.addListener(async (command) => {
    console.log('[awRAG.io] 🎹 Keyboard command received:', command);
    if (command === 'trigger-awrag-search') {
      console.log('[awRAG.io] ✅ Command matches trigger-awrag-search');
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

        if (!tab || !tab.id) {
          console.error('[awRAG.io] No active tab found');
          return;
        }

        try {
          await browser.tabs.sendMessage(tab.id, { type: 'TRIGGER_SEARCH' });
        } catch (messageError) {
          console.log('[awRAG.io] Content script not ready yet. Please try again.');
        }
      } catch (error) {
        console.error('[awRAG.io] Error triggering search:', error);
      }
    }
  });
}

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const msg = message as MessageRequest;

  switch (msg.type) {
    case 'SEARCH_RAGBOX':
      handleSearch(msg.query || '')
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'GET_AUTH_STATUS':
      handleAuthStatus()
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'SAVE_API_KEY':
      handleSaveApiKey(msg.apiKey || '')
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'LOGOUT':
      handleLogout()
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'FETCH_PROJECTS':
      handleFetchProjects()
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'DOWNLOAD_DOCUMENT':
      handleDownloadDocument(msg.documentId || '')
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    case 'GET_DOCUMENT_MARKDOWN':
      handleGetDocumentMarkdown(msg.documentId || '')
        .then((response) => sendResponse(response))
        .catch((error) => sendResponse({ success: false, error: (error as Error).message }));
      return true;

    default:
      return true;
  }
});

async function handleSearch(query: string) {
  try {
    console.log('[awRAG Extension] 🚀 Starting search for query:', query);

    const isAuth = await AuthManager.isAuthenticated();

    if (!isAuth) {
      console.log('[awRAG Extension] ❌ Not authenticated');
      return {
        success: false,
        error: 'Not authenticated. Please add your awRAG.io API key.'
      };
    }

    console.log('[awRAG Extension] ✅ Authenticated, calling API with enable_multi_concept: false');

    const response = await RAGBoxAPI.search(query, 8);

    console.log('[awRAG Extension] 📦 Full API response:', JSON.stringify(response, null, 2));

    const context = RAGBoxAPI.formatContext(response);

    console.log('[awRAG Extension] 📄 Formatted context length:', context.length);
    console.log('[awRAG Extension] 📄 Context preview (first 500 chars):', context.substring(0, 500));

    return {
      success: true,
      context,
      resultCount: response.data?.results?.length || 0,
      data: response.data  // Include raw data for side panel
    };
  } catch (error) {
    console.error('[awRAG Extension] ❌ Search error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Search failed'
    };
  }
}

async function handleAuthStatus() {
  try {
    const isAuth = await AuthManager.isAuthenticated();
    return {
      success: true,
      isAuthenticated: isAuth
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to check auth status'
    };
  }
}

async function handleSaveApiKey(apiKey: string) {
  try {
    if (!apiKey || apiKey.trim().length === 0) {
      return {
        success: false,
        error: 'API key cannot be empty'
      };
    }

    await AuthManager.setApiKey(apiKey.trim());
    return {
      success: true
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save API key'
    };
  }
}

async function handleLogout() {
  try {
    await AuthManager.clearAuthState();
    return {
      success: true
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Logout failed'
    };
  }
}

async function handleFetchProjects() {
  try {
    const projects = await RAGBoxAPI.fetchProjects();
    return {
      success: true,
      projects
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch projects'
    };
  }
}

async function handleDownloadDocument(documentId: string) {
  try {
    if (!documentId) {
      return { success: false, error: 'Document ID is required' };
    }

    const blob = await RAGBoxAPI.downloadDocument(documentId);
    const arrayBuffer = await blob.arrayBuffer();
    const base64 = btoa(
      new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );

    return {
      success: true,
      downloadData: base64,
      filename: blob.type || 'document'
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Download failed'
    };
  }
}

async function handleGetDocumentMarkdown(documentId: string) {
  try {
    if (!documentId) {
      return { success: false, error: 'Document ID is required' };
    }

    const result = await RAGBoxAPI.getDocumentMarkdown(documentId);
    return {
      success: true,
      markdown: result.markdown,
      filename: result.filename
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch markdown'
    };
  }
}
