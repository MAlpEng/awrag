import browser from 'webextension-polyfill';
import type { ProjectState } from '../types';

export class ProjectManager {
  private static readonly STORAGE_KEY = 'awrag_selected_projects';

  static async getState(): Promise<ProjectState> {
    const result = await browser.storage.local.get(this.STORAGE_KEY);
    return (result[this.STORAGE_KEY] as ProjectState) || { selectedProjectIds: [], selectAll: true };
  }

  static async setState(state: ProjectState): Promise<void> {
    await browser.storage.local.set({
      [this.STORAGE_KEY]: state
    });
  }

  static async getSelectedProjectIds(): Promise<string[] | null> {
    const state = await this.getState();
    // If selectAll is true, return null (search all projects)
    if (state.selectAll) {
      return null;
    }
    // Return selected project IDs (empty array = no projects)
    return state.selectedProjectIds;
  }
}
