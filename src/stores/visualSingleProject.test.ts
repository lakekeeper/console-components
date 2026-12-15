import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useVisualStore, type ServerInfo } from './visual';

const DEFAULT = '00000000-0000-0000-0000-000000000000';
const OTHER = '11111111-1111-1111-1111-111111111111';

describe('single-project server', () => {
  let visual: ReturnType<typeof useVisualStore>;
  // Awaits a microtask, as every real caller does between `/info` and the
  // next write to the selection.
  const info = async (extra: Partial<ServerInfo>) => {
    visual.setServerInfo({
      ...visual.getServerInfo(),
      'default-project-id': DEFAULT,
      ...extra,
    } as ServerInfo);
    await Promise.resolve();
  };

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    visual = useVisualStore();
  });

  it('leaves the selection alone on a multi-project server', async () => {
    await info({});
    visual.setProjectSelected({ 'project-id': OTHER, 'project-name': 'other' });
    expect(visual.isSingleProject).toBe(false);
    expect(visual.projectSelected['project-id']).toBe(OTHER);
  });

  it('pins a stale selection to the default project when the flag arrives', async () => {
    visual.setProjectSelected({ 'project-id': OTHER, 'project-name': 'other' });
    await info({ 'single-project': true });
    expect(visual.isSingleProject).toBe(true);
    expect(visual.projectSelected).toEqual({ 'project-id': DEFAULT, 'project-name': '' });
  });

  it('refuses any later switch and takes the name from the list', async () => {
    await info({ 'single-project': true });
    visual.setProjectList([
      { 'project-id': OTHER, 'project-name': 'other' },
      { 'project-id': DEFAULT, 'project-name': 'main' },
    ]);
    expect(visual.projectSelected['project-name']).toBe('main');
    visual.setProjectSelected({ 'project-id': OTHER, 'project-name': 'other' });
    expect(visual.projectSelected).toEqual({ 'project-id': DEFAULT, 'project-name': 'main' });
  });

  it('does not keep a foreign name when the list is not loaded yet', async () => {
    await info({ 'single-project': true });
    visual.setProjectSelected({ 'project-id': OTHER, 'project-name': 'other' });
    expect(visual.projectSelected).toEqual({ 'project-id': DEFAULT, 'project-name': '' });
  });

  it('keeps a name written for the default project itself', async () => {
    await info({ 'single-project': true });
    visual.setProjectSelected({ 'project-id': DEFAULT, 'project-name': 'main' });
    expect(visual.projectSelected['project-name']).toBe('main');
  });

  it('clears the flag when a later /info omits it', async () => {
    await info({ 'single-project': true });
    const rest: Partial<ServerInfo> = { ...visual.getServerInfo() };
    delete rest['single-project'];
    visual.setServerInfo(rest as ServerInfo);
    expect(visual.isSingleProject).toBe(false);
  });
});
