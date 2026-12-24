import browser from 'webextension-polyfill';

export type QuerySourceMode = 'ai_assistant' | 'manual_input';

export interface QuerySourceState {
  mode: QuerySourceMode;
}

export class QuerySourceManager {
  private static readonly STORAGE_KEY = 'awrag_query_source_mode';
  private static readonly DEFAULT_MODE: QuerySourceMode = 'ai_assistant';

  static async getMode(): Promise<QuerySourceMode> {
    const result = await browser.storage.local.get(this.STORAGE_KEY);
    const state = result[this.STORAGE_KEY] as QuerySourceState | undefined;
    return state?.mode || this.DEFAULT_MODE;
  }

  static async setMode(mode: QuerySourceMode): Promise<void> {
    await browser.storage.local.set({
      [this.STORAGE_KEY]: { mode }
    });
  }

  static async getState(): Promise<QuerySourceState> {
    const mode = await this.getMode();
    return { mode };
  }
}
