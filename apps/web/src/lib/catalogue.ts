import type { CategoryItem, Product } from '@aurelia/shared';

// Keep the ERP order, including empty categories. Products imported without a
// category record must remain discoverable on every shopping and billing screen.
export function catalogueFilters(
  categories: readonly Pick<CategoryItem, 'name'>[],
  products: readonly Pick<Product, 'category'>[]
) {
  const filters = new Set(['All']);
  for (const { name } of categories) if (name.trim()) filters.add(name);
  for (const { category } of products) if (category.trim()) filters.add(category);
  return [...filters];
}

export function activeFilter(pathname: string, search: string) {
  return pathname === '/' ? new URLSearchParams(search).get('category') || 'All' : null;
}
