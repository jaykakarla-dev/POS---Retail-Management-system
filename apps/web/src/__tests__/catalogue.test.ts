import { describe, expect, it } from 'vitest';
import { activeFilter, catalogueFilters } from '../lib/catalogue';

describe('Storefront and POS category navigation', () => {
  it('retains empty departments, deduplicates filters and includes imported groups', () => {
    const names = catalogueFilters(
      [{ name: 'Tea' }, { name: 'Bread' }, { name: 'Tea' }, { name: 'All' }],
      [{ category: 'Bread' }, { category: 'A & B' }, { category: ' ' }]
    );
    expect(names).toEqual(['All', 'Tea', 'Bread', 'A & B']);
  });

  it('selects only the decoded category on a store route', () => {
    const selected = 'Oil + grains & rice / 5%';
    const query = '?category=' + encodeURIComponent(selected);
    expect(activeFilter('/', query)).toBe(selected);
    expect(activeFilter('/', '')).toBe('All');
    expect(activeFilter('/erp', query)).toBeNull();
  });
});
