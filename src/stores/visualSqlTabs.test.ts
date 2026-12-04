import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useVisualStore } from './visual';

const KEY = '__sql__';

describe('SQL tabs: pin and move', () => {
  let visual: ReturnType<typeof useVisualStore>;
  const names = () => visual.getSqlTabs(KEY).map((t) => t.name);
  const id = (name: string) => visual.getSqlTabs(KEY).find((t) => t.name === name)!.id;

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    visual = useVisualStore();
    for (const n of ['a', 'b', 'c', 'd']) {
      const t = visual.addSqlTab(KEY);
      visual.renameSqlTab(KEY, t.id, n);
    }
  });

  it('pins to the end of the pinned group and unpins to the start of the rest', () => {
    visual.setSqlTabPinned(KEY, id('c'), true);
    expect(names()).toEqual(['c', 'a', 'b', 'd']);
    visual.setSqlTabPinned(KEY, id('d'), true);
    expect(names()).toEqual(['c', 'd', 'a', 'b']);
    visual.setSqlTabPinned(KEY, id('c'), false);
    expect(names()).toEqual(['d', 'c', 'a', 'b']);
  });

  it('moves a tab only within its group', () => {
    visual.setSqlTabPinned(KEY, id('c'), true); // c | a b d
    visual.moveSqlTab(KEY, id('d'), 0);
    expect(names()).toEqual(['c', 'd', 'a', 'b']);
    visual.moveSqlTab(KEY, id('c'), 3);
    expect(names()).toEqual(['c', 'd', 'a', 'b']);
    visual.moveSqlTab(KEY, id('a'), 3);
    expect(names()).toEqual(['c', 'd', 'b', 'a']);
  });
});
