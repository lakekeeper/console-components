import { beforeEach, describe, expect, it } from 'vitest';
import { migrateLegacyLocalStorage, migrateLegacySqlTabs } from './legacyStorage';

describe('moving LoQE storage to SQL', () => {
  beforeEach(() => localStorage.clear());

  it('moves each old key to its new name', () => {
    localStorage.setItem('loqe', '{"view":"history"}');
    localStorage.setItem('loqe-history-migration', '[1]');
    localStorage.setItem('lakekeeper.loqe.historyDetailsWidth', '420');
    migrateLegacyLocalStorage();
    expect(localStorage.getItem('sql')).toBe('{"view":"history"}');
    expect(localStorage.getItem('sql-history-migration')).toBe('[1]');
    expect(localStorage.getItem('lakekeeper.sql.historyDetailsWidth')).toBe('420');
    expect(localStorage.getItem('loqe')).toBeNull();
    expect(localStorage.getItem('loqe-history-migration')).toBeNull();
  });

  it('keeps a new key already there and drops the old one', () => {
    localStorage.setItem('loqe', 'old');
    localStorage.setItem('sql', 'new');
    migrateLegacyLocalStorage();
    expect(localStorage.getItem('sql')).toBe('new');
    expect(localStorage.getItem('loqe')).toBeNull();
  });

  it('moves the query tabs to the new key, once', () => {
    const tabs = {
      activeTabId: 'a',
      tabs: [{ id: 'a', name: 'Q', content: 'SELECT 1', createdAt: 0 }],
    };
    const state = { warehouseSqlData: { __loqe__: tabs, wh1: { activeTabId: '', tabs: [] } } };
    migrateLegacySqlTabs(state, '__sql__');
    expect(state.warehouseSqlData).toEqual({ __sql__: tabs, wh1: { activeTabId: '', tabs: [] } });
    migrateLegacySqlTabs(state, '__sql__');
    expect((state.warehouseSqlData as any).__sql__).toBe(tabs);
  });

  it('leaves a state without old tabs alone', () => {
    const state = { warehouseSqlData: { __sql__: { activeTabId: '', tabs: [] } } };
    migrateLegacySqlTabs(state, '__sql__');
    migrateLegacySqlTabs(undefined, '__sql__');
    expect(state.warehouseSqlData).toEqual({ __sql__: { activeTabId: '', tabs: [] } });
  });
});
