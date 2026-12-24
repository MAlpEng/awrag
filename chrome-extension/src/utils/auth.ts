import browser from 'webextension-polyfill';
import type { AuthState } from '../types';

export class AuthManager {
  private static readonly STORAGE_KEY = 'awrag_auth';

  static async getAuthState(): Promise<AuthState> {
    const result = await browser.storage.local.get(this.STORAGE_KEY);
    return (result[this.STORAGE_KEY] as AuthState) || { apiKey: null };
  }

  static async setApiKey(apiKey: string): Promise<void> {
    await browser.storage.local.set({
      [this.STORAGE_KEY]: { apiKey }
    });
  }

  static async clearAuthState(): Promise<void> {
    await browser.storage.local.remove(this.STORAGE_KEY);
  }

  static async isAuthenticated(): Promise<boolean> {
    const state = await this.getAuthState();
    return !!state.apiKey && state.apiKey.trim().length > 0;
  }

  static async getApiKey(): Promise<string | null> {
    const state = await this.getAuthState();
    return state.apiKey;
  }
}
