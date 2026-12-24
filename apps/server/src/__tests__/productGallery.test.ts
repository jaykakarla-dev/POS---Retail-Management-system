import { describe, it, expect } from 'vitest';
import { mapProductRow } from '../db/mappers.js';

describe('product cover photos', () => {
  const gallery = [1, 2, 3, 4].map(i => '/products/fm-1002-' + i + '.jpg');
  const row = { sku: 'FM-1002', name: 'Milk', image_url: gallery[0] };

  it.each([JSON.stringify(gallery), null])('uses a consistent cover for seeded and legacy products (%s)', gallery_json => {
    const product = mapProductRow({ ...row, gallery_json });
    expect(product.imageUrl).toBe(gallery[2]);
    expect(product.sideImages?.front).toBe(product.imageUrl);
    expect(product.galleryImages).toEqual([gallery[2], gallery[0], gallery[1], gallery[3]]);
  });

  it('respects custom ordering and all uploaded photographs', () => {
    for (const photos of [[...gallery].reverse(), [...gallery.slice(0, 3), '/uploads/custom.png']]) {
      const product = mapProductRow({ ...row, image_url: photos[0], gallery_json: JSON.stringify(photos) });
      expect(product.imageUrl).toBe(photos[0]);
      expect(product.galleryImages).toEqual(photos);
    }
  });
});
