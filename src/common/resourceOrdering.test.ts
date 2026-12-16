import { describe, expect, it } from 'vitest';
import { compareTreeItems } from './resourceOrdering';

describe('compareTreeItems', () => {
  it('orders loaded siblings alphabetically within each resource type', () => {
    const firstPage = [
      { type: 'namespace', name: 'Zulu' },
      { type: 'table', name: 'Delta' },
      { type: 'view', name: 'Alpha' },
      { type: 'generic-table', name: 'Foxtrot' },
      { type: 'dataset', name: 'Beta' },
    ] as const;
    const nextPage = [
      { type: 'namespace', name: 'Bravo' },
      { type: 'table', name: 'Charlie' },
      { type: 'generic-table', name: 'Echo' },
      { type: 'dataset', name: 'Alpha' },
    ] as const;
    const loadMore = { type: 'load-more', name: 'Load more…' } as const;

    expect([...firstPage, ...nextPage, loadMore].sort(compareTreeItems)).toEqual([
      nextPage[0],
      firstPage[0],
      nextPage[1],
      firstPage[1],
      firstPage[2],
      nextPage[2],
      firstPage[3],
      nextPage[3],
      firstPage[4],
      loadMore,
    ]);
  });
});
