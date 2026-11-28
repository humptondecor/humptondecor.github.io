import type { Product } from './catalogue.service';

export const placeholderImage = 'assets/images/product-placeholder.svg';

export const materialGroups = ['Wall Panels', 'Ceiling Panels', 'Flooring', 'Accessories'];

export const materialCategories = ([
  ['Bamboo Charcoal Panels', 'Wall Panels', 'bamboo-charcoal', 'bamboo-charcoal-panels.jpg', 'BC', 0],
  ['WPC Fluted Panels', 'Wall Panels', 'wpc-louvers', 'wpc-louvers.jpg', 'WL', 3],
  ['PVC Fluted Panels', 'Wall Panels', 'louvers', 'interior-louvers.jpg', 'LV', 1],
  ['Flexible Soft Stone Panels', 'Wall Panels', 'flexible-soft-stone', 'product-placeholder.svg', 'FSS', 14],
  ['PU Stone Panels', 'Wall Panels', 'pu-stone-boards', 'pu-stone-boards.jpg', 'PS', 6],
  ['UV Marble Sheets', 'Wall Panels', 'uv-marble-sheets', 'uv-marble-sheets.jpg', 'UV', 11],
  ['Acrylic Sheets', 'Wall Panels', 'acrylic-sheets', 'product-placeholder.svg', 'AC', 15],
  ['Aluminium Honey Comb Panels', 'Ceiling Panels', 'aluminium-honey-comb', 'product-placeholder.svg', 'AHC', 16],
  ['PVC Ceiling Panels', 'Ceiling Panels', 'pvc-ceiling-panels', 'product-placeholder.svg', 'PC', 17],
  ['Sofit Panels', 'Ceiling Panels', 'sofit-panels', 'product-placeholder.svg', 'SO', 18],
  ['SPC Flooring', 'Flooring', 'flooring', 'flooring-material.jpg', 'FL', 12],
  ['Aluminium Skirting', 'Flooring', 'aluminum-skirting', 'aluminum-skirting-board.jpg', 'AS', 4],
  ['Aluminium Alloy Decorative Strings', 'Accessories', 'aluminum-decorative-strips', 'aluminum-decorative-strips.jpg', 'ADS', 8],
  ['Honey Comb Aluminium Channels', 'Accessories', 'honey-comb-aluminium-channels', 'product-placeholder.svg', 'HC', 19],
  ['Fasteners', 'Accessories', 'fasteners', 'product-placeholder.svg', 'FA', 20]
] as const).map(([title, group, slug, image, prefix, seedIndex]) => ({
  title, group, slug, image: `assets/images/${image}`, prefix, seedIndex,
  coverId: `00000000-0000-4000-8000-${String(seedIndex + 1).padStart(12, '0')}`
}));

export function createCategoryProducts(): Product[] {
  return materialCategories.flatMap(category => Array.from({ length: 20 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0');
    return {
      id: `10000000-0000-4000-8000-${String(category.seedIndex * 20 + index + 1).padStart(12, '0')}`,
      title: `${category.title} ${number}`, category: category.group, material: category.slug,
      code: `${category.prefix}-${number}`, imageId: `${category.prefix}-IMG-${number}`,
      image: placeholderImage, price: null, unit: 'piece'
    };
  }));
}