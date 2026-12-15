import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useVisualStore, type ServerInfo } from '../stores/visual';
import { useCurrentProject } from './useCurrentProject';

const getProject = vi.fn();
vi.mock('../plugins/functions', () => ({
  useFunctions: () => ({ getProject: (...args: unknown[]) => getProject(...args) }),
}));

const DEFAULT = '00000000-0000-0000-0000-000000000000';

describe('ensureProjectSelected', () => {
  let visual: ReturnType<typeof useVisualStore>;

  beforeEach(async () => {
    localStorage.clear();
    setActivePinia(createPinia());
    getProject.mockReset();
    visual = useVisualStore();
    visual.setServerInfo({
      ...visual.getServerInfo(),
      'default-project-id': DEFAULT,
      'single-project': true,
    } as ServerInfo);
    await Promise.resolve();
  });

  it('names a pinned project that has an id but no name', async () => {
    expect(visual.projectSelected).toEqual({ 'project-id': DEFAULT, 'project-name': '' });
    getProject.mockResolvedValue({ 'project-id': DEFAULT, 'project-name': 'Default Project' });
    expect(await useCurrentProject().ensureProjectSelected()).toBe(true);
    expect(getProject).toHaveBeenCalledWith(DEFAULT, false);
    expect(visual.projectSelected['project-name']).toBe('Default Project');
  });

  it('does not ask again once the selection has a name', async () => {
    visual.setProjectSelected({ 'project-id': DEFAULT, 'project-name': 'Default Project' });
    expect(await useCurrentProject().ensureProjectSelected()).toBe(true);
    expect(getProject).not.toHaveBeenCalled();
  });

  it('reports a refusal without throwing', async () => {
    getProject.mockRejectedValue({ error: { code: 403 } });
    expect(await useCurrentProject().ensureProjectSelected()).toBe(false);
    expect(visual.projectSelected['project-name']).toBe('');
  });
});
