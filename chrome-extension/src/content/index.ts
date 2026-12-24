import browser from 'webextension-polyfill';
import { PLATFORMS, IS_PRO_VERSION } from '../types';
import type { PlatformConfig, MessageRequest, MessageResponse } from '../types';
import { QuerySourceManager } from '../utils/query-source-manager';
import { SessionStateManager } from '../utils/session-state-manager';
import { getStoredTheme, type ExtensionTheme } from '../utils/theme';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Menu } from 'lucide-react';
import { SidePanel } from '../sidepanel';

class ContentScript {
  private platform: PlatformConfig | null = null;
  private isSupportedPlatform = false;
  private isProcessing = false;
  private floatingButton: HTMLElement | null = null;
  private sidePanel: HTMLElement | null = null;
  private sidePanelRoot: any = null;
  private lastSearchResults: any = null;
  private reopenButton: HTMLElement | null = null;

  /** Das Seiten-Chrome (schwebende Knoepfe, Hinweise) haengt in fremden Seiten.
      Die Extension-Tokens gelten nur fuer .sidepanel/.popup-container, deshalb
      stehen die Farben hier als Wertepaar - dieselben Toene wie die Tokens. */
  private chromeTheme: ExtensionTheme = 'light';

  private chromePalette() {
    return this.chromeTheme === 'dark'
      ? {
          surface: '#1C1E25', text: '#EDEEF3', ink2: '#AEB8C6',
          edge: 'rgba(255,255,255,.24)', hair: 'rgba(255,255,255,.12)',
          signal: '#7EB8E8', signalInk: '#06131F',
          success: '#34D399', danger: '#F87171', warning: '#FBBF24',
          shadow: '0 18px 34px -18px rgba(0, 0, 0, .85)',
        }
      : {
          surface: '#FFFDF9', text: '#171E2E', ink2: '#4A5468',
          edge: 'rgba(23,30,46,.28)', hair: 'rgba(23,30,46,.14)',
          signal: '#0B558E', signalInk: '#FFFFFF',
          success: '#2F8F5B', danger: '#B4543A', warning: '#B7791F',
          shadow: '0 18px 34px -18px rgba(64, 74, 112, .55)',
        };
  }

  private async syncChromeTheme(): Promise<void> {
    try {
      this.chromeTheme = await getStoredTheme();
    } catch {
      this.chromeTheme = 'light';
    }
    this.styleFloatingButton();
    this.styleReopenButton();
  }

  private watchThemeChanges(): void {
    try {
      browser.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes['awrag-theme']) return;
        const next = changes['awrag-theme'].newValue;
        if (next === 'light' || next === 'dark') {
          this.chromeTheme = next;
          this.styleFloatingButton();
          this.styleReopenButton();
        }
      });
    } catch {
      // ohne storage-Listener bleibt das Chrome in der Startfarbe
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async checkAuthenticated(): Promise<boolean> {
    const response = await browser.runtime.sendMessage({ type: 'GET_AUTH_STATUS' }) as MessageResponse;
    return response.success && !!response.isAuthenticated;
  }

  /**
   * Ein Hinweis-Stil fuer alle Rueckmeldungen: Karte in der Panel-Optik,
   * Ton ueber die Kante links, kein Vollton-Block und kein Emoji.
   */
  private buildNotice(message: string, tone: 'info' | 'success' | 'warning' | 'error', withSpinner = false): HTMLElement {
    const palette = this.chromePalette();
    const accent = {
      info: palette.signal,
      success: palette.success,
      warning: palette.warning,
      error: palette.danger,
    }[tone];

    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');

    notice.style.cssText = [
      'position: fixed',
      'bottom: 20px',
      'right: 20px',
      'max-width: 340px',
      'padding: 10px 14px',
      'background: ' + palette.surface,
      'color: ' + palette.text,
      'border: 1px solid ' + palette.hair,
      'border-left: 3px solid ' + accent,
      'border-radius: 12px',
      'box-shadow: ' + palette.shadow,
      'font-family: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
      'font-size: 13px',
      'line-height: 1.45',
      'z-index: 10000',
      'display: flex',
      'align-items: center',
      'gap: 10px',
      'animation: awrag-toast-in 240ms cubic-bezier(.4,0,.2,1)',
    ].join(';');

    if (withSpinner) {
      const spinner = document.createElement('span');
      spinner.style.cssText = [
        'flex: none',
        'width: 14px',
        'height: 14px',
        'border: 2px solid ' + palette.hair,
        'border-top-color: ' + accent,
        'border-radius: 50%',
        'animation: awrag-spin 800ms linear infinite',
      ].join(';');
      notice.appendChild(spinner);
    }

    const text = document.createElement('span');
    text.textContent = message;
    notice.appendChild(text);

    document.getElementById('awrag-toast')?.remove();
    notice.id = 'awrag-toast';
    document.body.appendChild(notice);
    return notice;
  }

  private showToast(
    message: string,
    tone: 'info' | 'success' | 'warning' | 'error' = 'info',
    duration = 3000,
  ): void {
    const notice = this.buildNotice(message, tone);
    const remove = () => {
      notice.style.animation = 'awrag-toast-out 160ms ease-in forwards';
      setTimeout(() => notice.remove(), 180);
    };
    const timer = setTimeout(remove, duration);
    notice.addEventListener('click', () => {
      clearTimeout(timer);
      remove();
    });
  }

  private showAuthRequiredNotification(): void {
    this.showToast(
      'Connect your awRAG.io account first - click the extension icon in the toolbar',
      'warning',
      4000,
    );
  }

  constructor() {
    this.detectPlatform();
    this.initialize();
    void this.syncChromeTheme();
    this.watchThemeChanges();
  }

  private detectPlatform(): void {
    const hostname = window.location.hostname;

    for (const [key, config] of Object.entries(PLATFORMS)) {
      if (hostname.includes(config.domain)) {
        this.platform = config;
        this.isSupportedPlatform = true;
        console.log(`[awRAG.io] Detected platform: ${config.name}`);
        return;
      }
    }

    this.isSupportedPlatform = false;
    console.log(`[awRAG.io] Non-AI platform detected — manual query mode only`);
  }

  private initialize(): void {
    this.setupMessageListener();
    this.createFloatingButton();
    this.createReopenButton(); // Create reopen button (initially hidden)
    this.injectPresenceMarker();
  }

  private injectPresenceMarker(): void {
    if (document.getElementById('awrag-extension-active')) return;
    const marker = document.createElement('meta');
    marker.id = 'awrag-extension-active';
    marker.name = 'awrag-extension';
    marker.content = 'active';
    document.head.appendChild(marker);
  }

  private setupMessageListener(): void {
    browser.runtime.onMessage.addListener((message: unknown) => {
      const msg = message as MessageRequest;
      if (msg.type === 'TRIGGER_SEARCH') {
        this.handleCommandTrigger();
      }
    });
  }

  private async handleCommandTrigger(): Promise<void> {
    if (!(await this.checkAuthenticated())) {
      this.showAuthRequiredNotification();
      return;
    }

    if (IS_PRO_VERSION) {
      const queryMode = await QuerySourceManager.getMode();

      if (queryMode === 'ai_assistant' && this.isSupportedPlatform) {
        const input = this.getCurrentInput();
        if (!input) {
          this.showErrorNotification('No input field found. Please click on the AI chat input first.');
          return;
        }

        await this.handleQuerySubmit(input);
      } else {
        await this.showSidePanel();
      }
    } else {
      if (this.isSupportedPlatform) {
        const input = this.getCurrentInput();
        if (!input) {
          this.showErrorNotification('No input field found. Please click on the AI chat input first.');
          return;
        }

        await this.handleQuerySubmit(input);
      } else {
        await this.showSidePanel();
      }
    }
  }

  private async handleSearchFromPanel(): Promise<void> {
    if (!this.isSupportedPlatform) return;

    const input = this.getCurrentInput();
    if (!input) {
      this.showErrorNotification('No input field found. Please click on the AI chat input first.');
      return;
    }

    await this.handleQuerySubmit(input);
  }

  private handleClearResults(): void {
    // Clear cached results
    this.lastSearchResults = null;
    this.updateReopenButtonVisibility();
  }

  private getCurrentInput(): HTMLElement | null {
    if (!this.platform) return null;

    const inputs = document.querySelectorAll(this.platform.inputSelector);

    for (const input of Array.from(inputs)) {
      if (input === document.activeElement) {
        return input as HTMLElement;
      }
    }

    const firstInput = inputs[0] as HTMLElement;
    return firstInput || null;
  }

  private async handleQuerySubmit(input: HTMLElement): Promise<void> {
    if (this.isProcessing) return;

    // Clear previous results when triggering new search
    this.lastSearchResults = null;
    this.updateReopenButtonVisibility();

    const query = this.getInputText(input);
    if (!query || query.trim().length < 3) return;

    this.isProcessing = true;
    const loadingNotification = this.showLoadingNotification();

    try {
      const response = await browser.runtime.sendMessage({
        type: 'SEARCH_RAGBOX',
        query: query.trim()
      }) as MessageResponse;

      this.hideLoadingNotification(loadingNotification);

      if (response.success && response.data) {
        // Cache results for reopen functionality
        this.lastSearchResults = response.data;

        // Show side panel with results
        await this.showSidePanel(response.data);

        // Update reopen button visibility
        this.updateReopenButtonVisibility();
      } else {
        this.showErrorNotification(response.error || 'Search failed');
      }
    } catch (error) {
      console.error('[awRAG.io] Search failed:', error);
      this.hideLoadingNotification(loadingNotification);
      this.showErrorNotification('Connection failed');
    } finally {
      this.isProcessing = false;
    }
  }

  private getInputText(input: HTMLElement): string {
    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      return input.value;
    }

    if (input.hasAttribute('contenteditable')) {
      return input.innerText || input.textContent || '';
    }

    return '';
  }

  private injectContext(input: HTMLElement, context: string): boolean {
    const currentText = this.getInputText(input);
    const newText = currentText + context;

    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      const nativeInputSetter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )?.set || Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;

      nativeInputSetter?.call(input, newText);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return false;
    } else if (input.hasAttribute('contenteditable')) {
      if (input.hasAttribute('data-lexical-editor')) {
        try {
          navigator.clipboard.writeText(context);
          input.focus();
          return true;
        } catch (error) {
          console.error('[awRAG.io] Failed to write to clipboard:', error);
          this.showErrorNotification('Failed to copy to clipboard. Please try again.');
          return false;
        }
      } else {
        input.focus();

        const selection = window.getSelection();
        if (!selection) return false;

        const range = document.createRange();
        range.selectNodeContents(input);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);

        document.execCommand('insertText', false, context);

        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return false;
      }
    }
    return false;
  }

  private showLoadingNotification(): HTMLElement {
    const notice = this.buildNotice('Searching your awRAG.io library...', 'info', true);
    notice.id = 'awrag-loading-notification';
    return notice;
  }

  private hideLoadingNotification(notification: HTMLElement): void {
    notification.style.animation = 'awrag-toast-out 160ms ease-in forwards';
    setTimeout(() => notification.remove(), 180);
  }

  private showSuccessNotification(): void {
    this.showToast('awRAG.io context added', 'success', 2000);
  }

  private showClipboardNotification(): void {
    this.showToast('Context copied - press Cmd+V (or Ctrl+V) to paste', 'info', 5000);
  }

  private showErrorNotification(message: string): void {
    this.showToast(message, 'error', 3000);
  }

  private async showSidePanel(resultsData: any = null): Promise<void> {
    // Close existing panel if any
    if (this.sidePanel) {
      await this.closeSidePanel();  // Wait for old panel to fully clean up
    }

    // Create container
    const container = document.createElement('div');
    container.id = 'awrag-sidepanel-root';
    container.dataset.theme = this.chromeTheme;
    container.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      width: 500px;
      height: 100vh;
      z-index: 2147483647;
      animation: awrag-slideInRight 0.3s ease-out;
      font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
    `;

    // Create animation styles
    if (!document.getElementById('awrag-sidepanel-styles')) {
      const animationStyle = document.createElement('style');
      animationStyle.id = 'awrag-sidepanel-styles';
      animationStyle.textContent = `
        @keyframes awrag-slideInRight {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        @keyframes awrag-slideOutRight {
          from {
            transform: translateX(0);
            opacity: 1;
          }
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(animationStyle);
    }

    // Store reference and append to body
    this.sidePanel = container;
    document.body.appendChild(container);

    try {
      // Create response object with proper structure
      const mockResponse = {
        success: true,
        data: resultsData
      };

      // Mount React component
      const root = createRoot(container);
      root.render(
        React.createElement(SidePanel, {
          results: mockResponse,
          isSupportedPlatform: this.isSupportedPlatform,
          onInsert: this.handleInsertContext.bind(this),
          onClose: this.closeSidePanel.bind(this),
          onStartSearch: this.handleSearchFromPanel.bind(this),
          onClear: this.handleClearResults.bind(this)
        })
      );
      this.sidePanelRoot = root;
    } catch (error) {
      console.error('[awRAG.io] Failed to load side panel:', error);
      this.showErrorNotification('Failed to load side panel');
      this.closeSidePanel();
    }

    // Update reopen button visibility
    this.updateReopenButtonVisibility();
  }

  private async closeSidePanel(): Promise<void> {
    if (this.sidePanel) {
      this.sidePanel.style.animation = 'awrag-slideOutRight 0.3s ease-in';

      await this.delay(300);  // Wait for animation to complete

      // Authoritative unmount flush: explicitly trigger the panel's
      // save-before-teardown handler and AWAIT it before calling
      // root.unmount(). The hook's own React cleanup is fire-and-forget
      // (React cleanups can't be async), so without this awaited call the
      // final `chrome.storage.local.set` for the latest state (including
      // results, manualQuery, etc.) could be cancelled when the React tree
      // tears down — causing intermittent state loss on close/reopen.
      // Safe no-op when no panel is mounted or no handler registered.
      await SessionStateManager.flushPendingSaves();

      if (this.sidePanelRoot) {
        this.sidePanelRoot.unmount();
        this.sidePanelRoot = null;
      }
      if (this.sidePanel) {
        this.sidePanel.remove();
        this.sidePanel = null;
      }

      // Update reopen button visibility after panel closes
      this.updateReopenButtonVisibility();
    }
  }

  private handleInsertContext(context: string): void {
    if (!this.isSupportedPlatform) {
      navigator.clipboard.writeText(context).then(() => {
        this.closeSidePanel();
        this.showClipboardNotification();
      }).catch(() => {
        this.showErrorNotification('Failed to copy to clipboard');
      });
      return;
    }

    const input = this.getCurrentInput();
    if (!input) {
      this.showErrorNotification('No input field found');
      return;
    }

    const usedClipboard = this.injectContext(input, context);
    this.closeSidePanel();

    if (usedClipboard) {
      this.showClipboardNotification();
    } else {
      this.showSuccessNotification();
    }
  }

  /** Einmal injizierte Styles fuer das Seiten-Chrome (Knoepfe, Hinweis). */
  private ensurePageStyles(): void {
    if (document.getElementById('awrag-chrome-styles')) return;
    const style = document.createElement('style');
    style.id = 'awrag-chrome-styles';
    style.textContent = `
      @keyframes awrag-toast-in { from { transform: translateY(8px); opacity: 0 } to { transform: none; opacity: 1 } }
      @keyframes awrag-toast-out { to { transform: translateY(4px); opacity: 0 } }
      @keyframes awrag-spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
      @keyframes awrag-slideInRight { from { transform: translateX(100%); opacity: 0 } to { transform: translateX(0); opacity: 1 } }
      @keyframes awrag-slideOutRight { from { transform: translateX(0); opacity: 1 } to { transform: translateX(100%); opacity: 0 } }

      #awrag-floating-button,
      #awrag-reopen-button {
        transition: box-shadow 240ms cubic-bezier(.4,0,.2,1), transform 160ms cubic-bezier(.4,0,.2,1);
      }
      #awrag-floating-button:hover,
      #awrag-reopen-button:hover {
        box-shadow: 0 22px 42px -20px rgba(0, 0, 0, .42);
      }
      #awrag-floating-button:active:not([aria-disabled="true"]),
      #awrag-reopen-button:active {
        transform: translateY(1px);
      }
      #awrag-floating-button:focus-visible,
      #awrag-reopen-button:focus-visible,
      #awrag-toast:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 3px;
      }
      #awrag-floating-button[aria-disabled="true"] { cursor: not-allowed; }
      #awrag-floating-button img { pointer-events: none; max-width: 26px; max-height: 21px; object-fit: contain; }

      @media (prefers-reduced-motion: reduce) {
        #awrag-floating-button,
        #awrag-reopen-button { transition: none; }
        #awrag-floating-button:active:not([aria-disabled="true"]),
        #awrag-reopen-button:active { transform: none; }
      }

      @media (max-width: 768px) {
        #awrag-floating-button { bottom: 16px; right: 16px; width: 44px; height: 44px; }
        #awrag-reopen-button { bottom: 70px; right: 16px; width: 44px; height: 44px; }
      }

      @media (max-width: 480px) {
        #awrag-floating-button { bottom: 12px; right: 12px; width: 40px; height: 40px; }
        #awrag-reopen-button { bottom: 62px; right: 12px; width: 40px; height: 40px; }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Schwebender Suchknopf: Marke auf Kartenflaeche, Haarlinie, Projektschatten.
   * Kein Verlauf, kein Glow, kein Hover-Scale - die Regeln des Designvertrags
   * gelten auch fuer das Chrome, das in fremden Seiten sitzt.
   */
  private createFloatingButton(): void {
    if (this.floatingButton) return;
    this.ensurePageStyles();

    const button = document.createElement('div');
    button.id = 'awrag-floating-button';
    button.setAttribute('role', 'button');
    button.tabIndex = 0;
    button.innerHTML = `<img src="${browser.runtime.getURL('icons/awrag-logo.svg')}" alt="awRAG.io" width="26" height="21" />`;
    button.title = this.isSupportedPlatform
      ? 'Search awRAG.io (Cmd+Shift+L)'
      : 'Not available on this site - open the panel for a manual query';

    button.addEventListener('click', async () => {
      if (!(await this.checkAuthenticated())) {
        this.showAuthRequiredNotification();
        return;
      }
      this.handleCommandTrigger();
    });

    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        button.click();
      }
    });

    document.body.appendChild(button);
    this.floatingButton = button;
    this.styleFloatingButton();
  }

  private styleFloatingButton(): void {
    const el = this.floatingButton;
    if (!el) return;

    const palette = this.chromePalette();
    const enabled = this.isSupportedPlatform;

    Object.assign(el.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      width: '48px',
      height: '48px',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '999999',
      cursor: enabled ? 'pointer' : 'not-allowed',
      background: palette.surface,
      border: `1px solid ${palette.edge}`,
      boxShadow: palette.shadow,
    });

    el.setAttribute('aria-disabled', enabled ? 'false' : 'true');

    const img = el.querySelector('img') as HTMLImageElement | null;
    if (img) img.style.filter = enabled ? 'none' : 'grayscale(1) opacity(.5)';
  }

  private createReopenButton(): void {
    if (this.reopenButton) return;
    this.ensurePageStyles();

    const button = document.createElement('div');
    button.id = 'awrag-reopen-button';
    button.setAttribute('role', 'button');
    button.tabIndex = 0;
    button.title = 'Open the awRAG.io panel';

    const iconRoot = createRoot(button);
    iconRoot.render(React.createElement(Menu, { size: 20, strokeWidth: 2 }));

    button.addEventListener('click', async () => {
      if (!(await this.checkAuthenticated())) {
        this.showAuthRequiredNotification();
        return;
      }
      await this.showSidePanel(this.lastSearchResults);
    });

    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        button.click();
      }
    });

    document.body.appendChild(button);
    this.reopenButton = button;
    this.styleReopenButton();
  }

  private styleReopenButton(): void {
    const el = this.reopenButton;
    if (!el) return;

    const palette = this.chromePalette();

    Object.assign(el.style, {
      position: 'fixed',
      bottom: '80px',
      right: '20px',
      width: '48px',
      height: '48px',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '999998',
      cursor: 'pointer',
      background: palette.signal,
      color: palette.signalInk,
      border: '1px solid transparent',
      boxShadow: palette.shadow,
    });
  }

  private updateReopenButtonVisibility(): void {
    // Ensure button exists (it's always visible now)
    if (!this.reopenButton) {
      this.createReopenButton();
    }
    // No visibility toggling needed - button is always visible as central UI control
  }

  private removeFloatingButton(): void {
    if (this.floatingButton) {
      this.floatingButton.remove();
      this.floatingButton = null;
    }
  }
}

new ContentScript();
