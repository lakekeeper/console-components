interface NamedResource {
  name: string;
}

export function compareByName(a: NamedResource, b: NamedResource): number {
  return a.name.localeCompare(b.name);
}

const treeTypes = [
  'warehouse',
  'namespace',
  'table',
  'view',
  'generic-table',
  'dataset',
  'field',
  'status',
  'load-more',
] as const;

interface ResourceTreeItem extends NamedResource {
  type: (typeof treeTypes)[number];
}

export function compareTreeItems(a: ResourceTreeItem, b: ResourceTreeItem): number {
  return treeTypes.indexOf(a.type) - treeTypes.indexOf(b.type) || compareByName(a, b);
}
