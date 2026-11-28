import { expect, test, Page, BrowserContext } from '@playwright/test';
import path from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createCategoryProducts, materialCategories, placeholderImage } from '../src/material-categories';
import type { Product } from '../src/catalogue.service';

interface SharedCatalogue { products: Product[]; }

async function mockSupabase(context: BrowserContext, shared: SharedCatalogue = { products: [
  ...materialCategories.map(category => ({ id: category.coverId, title: category.title, category: category.group, image: category.image, price: null, unit: 'piece' })),
  ...createCategoryProducts().map(product => ({ ...product, dimensions: product.code?.endsWith('001') ? '1220 x 2400 x 5 mm' : product.code?.endsWith('002') ? '8 x 4 ft' : undefined }))
] }) {
  const user = { id: '20000000-0000-4000-8000-000000000001', email: 'admin@example.test', aud: 'authenticated', role: 'authenticated' };
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: user.id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  await context.route('**/site-config.json', route => route.fulfill({ json: { supabaseUrl: 'https://catalogue-test.supabase.co', supabasePublishableKey: 'sb_publishable_test' } }));
  await context.route('https://*.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/auth/v1/token') {
      const credentials = request.postDataJSON();
      if (credentials.email !== user.email || credentials.password !== 'test-admin-password') {
        await route.fulfill({ status: 400, json: { message: 'Invalid login credentials' } });
      } else {
        await route.fulfill({ json: { access_token: `${header}.${payload}.test-signature`, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, user } });
      }
    } else if (url.pathname === '/auth/v1/user') {
      await route.fulfill({ json: user });
    } else if (url.pathname === '/auth/v1/logout') {
      await route.fulfill({ status: 204 });
    } else if (url.pathname === '/rest/v1/site_admins') {
      await route.fulfill({ json: [{ user_id: user.id }] });
    } else if (url.pathname === '/rest/v1/products') {
      if (request.method() === 'POST') {
        const product = request.postDataJSON() as Product;
        shared.products = [...shared.products.filter(item => item.id !== product.id), product];
        await route.fulfill({ status: 201, json: product });
      } else if (request.method() === 'DELETE') {
        const id = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        shared.products = shared.products.filter(product => product.id !== id);
        await route.fulfill({ status: 204 });
      } else {
        await route.fulfill({ json: shared.products });
      }
    } else if (url.pathname.startsWith('/storage/v1/object/public/')) {
      await route.fulfill({ contentType: 'image/jpeg', body: readFileSync('assets/images/bamboo-charcoal-panels.jpg') });
    } else if (url.pathname.startsWith('/storage/v1/object/')) {
      await route.fulfill({ json: { Key: url.pathname.slice('/storage/v1/object/'.length) } });
    } else {
      await route.fulfill({ status: 404, json: { message: 'Unexpected mock Supabase request' } });
    }
  });
  return shared;
}

test.beforeEach(async ({ context }) => { await mockSupabase(context); });

test('category seeds provide twenty placeholder products with unique identifiers per material', () => {
  const products = createCategoryProducts();
  expect(materialCategories).toHaveLength(15);
  expect(products).toHaveLength(300);
  expect(new Set(products.map(product => product.id)).size).toBe(300);
  expect(new Set(products.map(product => product.code)).size).toBe(300);
  expect(new Set(products.map(product => product.imageId)).size).toBe(300);
  expect(materialCategories.filter(category => category.group === 'Wall Panels').map(category => category.title)).toEqual([
    'Bamboo Charcoal Panels', 'WPC Fluted Panels', 'PVC Fluted Panels', 'Flexible Soft Stone Panels', 'PU Stone Panels', 'UV Marble Sheets', 'Acrylic Sheets'
  ]);
  expect(materialCategories.filter(category => category.group === 'Ceiling Panels').map(category => category.title)).toEqual([
    'Aluminium Honey Comb Panels', 'PVC Ceiling Panels', 'Sofit Panels'
  ]);
  expect(materialCategories.filter(category => category.group === 'Flooring').map(category => category.title)).toEqual(['SPC Flooring', 'Aluminium Skirting']);
  expect(materialCategories.filter(category => category.group === 'Accessories').map(category => category.title)).toEqual([
    'Aluminium Alloy Decorative Strings', 'Honey Comb Aluminium Channels', 'Fasteners'
  ]);
  expect(products.find(product => product.code === 'LV-001')?.id).toBe('10000000-0000-4000-8000-000000000021');
  const migration = readFileSync('supabase/final-catalogue.sql', 'utf8');
  for (const category of materialCategories) {
    expect(migration).toContain(`(${category.seedIndex}, '${category.title}', '${category.group}', '${category.slug}', '${category.image.split('/').pop()}', '${category.prefix}',`);
    expect(readFileSync(path.resolve(category.image)).length).toBeGreaterThan(0);
    const items = products.filter(product => product.material === category.slug);
    expect(items).toHaveLength(20);
    expect(items.every(product => product.image === placeholderImage && product.price === null)).toBe(true);
  }
});

async function loginSupabase(page: Page) {
  if (await page.locator('.admin-bar').count()) return;
  await page.getByRole('button', { name: 'Admin login' }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('test-admin-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('enquiry cart combines products across categories with quantities and keeps individual enquiry', async ({ page }) => {
  await page.goto('/#/catalogue/bamboo-charcoal');
  await page.getByRole('button', { name: 'Add BC-001 for enquiry', exact: true }).click();
  await page.getByRole('button', { name: 'Add BC-001 for enquiry', exact: true }).click();
  await page.getByLabel('Choose material category').selectOption('louvers');
  await page.getByRole('button', { name: 'Add LV-002 for enquiry', exact: true }).click();
  const individual = new URL((await page.getByRole('link', { name: 'Enquire about LV-002', exact: true }).getAttribute('href'))!);
  expect(individual.searchParams.get('text')).toContain('Dimensions: 8 x 4 ft');
  expect(individual.searchParams.get('text')).not.toContain('BC-001');
  await page.getByRole('button', { name: /Open enquiry cart/ }).click();
  await expect(page.locator('.cart-item')).toHaveCount(2);
  await expect(page.getByLabel('Quantity BC-001', { exact: true })).toHaveValue('2');
  await page.getByLabel('Quantity BC-001', { exact: true }).fill('3');
  await page.getByLabel('Quantity BC-001', { exact: true }).press('Tab');
  await expect(page.getByRole('link', { name: 'Send enquiry list', exact: true })).toHaveAttribute('href', /Quantity%3A%203%20piece/);
  const link = new URL((await page.getByRole('link', { name: 'Send enquiry list', exact: true }).getAttribute('href'))!);
  expect(link.origin + link.pathname).toBe('https://wa.me/919496990900');
  const text = link.searchParams.get('text')!;
  expect(text).toContain('Bamboo Charcoal Panels 001');
  expect(text).toContain('Quantity: 3 piece');
  expect(text).toContain('Dimensions: 1220 x 2400 x 5 mm');
  expect(text).toContain('PVC Fluted Panels 002');
  expect(text).not.toContain('Product ID');
  expect(text).not.toContain('Image ID');
  expect(text).toContain('Rate: Price on request');
  expect(text).not.toContain('Product ID: BC-002');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: /Open enquiry cart/ }).click();
  await expect(page.locator('.cart-item')).toHaveCount(2);
  await expect(page.getByLabel('Quantity BC-001', { exact: true })).toHaveValue('3');
  await page.getByRole('button', { name: 'Remove BC-001 from cart', exact: true }).click();
  await expect(page.locator('.cart-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear cart', exact: true }).click();
  await expect(page.locator('.empty-cart')).toContainText('Your enquiry cart is empty.');
  await expect(page.getByRole('link', { name: 'Send enquiry list', exact: true })).toHaveCount(0);
});

test('enquiry cart uses updated product details, bounds quantities and excludes deleted products', async ({ page }) => {
  await page.goto('/#/catalogue/bamboo-charcoal');
  await page.getByRole('button', { name: 'View product BC-002', exact: true }).click();
  await page.getByRole('button', { name: 'Add for enquiry', exact: true }).click();
  await page.keyboard.press('Escape');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Edit product BC-002', exact: true }).click();
  await page.getByLabel('Dimensions', { exact: true }).fill('1220 x 2400 x 5 mm');
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('1499.5');
  await page.getByRole('button', { name: 'Save product', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /Open enquiry cart/ }).click();
  const quantity = page.getByLabel('Quantity BC-002', { exact: true });
  await quantity.fill('1000');
  await quantity.press('Tab');
  await expect(quantity).toHaveValue('999');
  await quantity.fill('-5');
  await quantity.press('Tab');
  await expect(quantity).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'Decrease quantity BC-002', exact: true })).toBeDisabled();
  const text = new URL((await page.getByRole('link', { name: 'Send enquiry list' }).getAttribute('href'))!).searchParams.get('text')!;
  expect(text).toContain('Dimensions: 1220 x 2400 x 5 mm');
  expect(text).toContain('Rate: INR 1,499.5 / piece');
  expect(text).not.toContain('Product ID: BC-002');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Delete product BC-002', exact: true }).click();
  await page.getByRole('button', { name: 'Remove product', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /Open enquiry cart/ }).click();
  await expect(page.locator('.empty-cart')).toBeVisible();
});

test('enquiry cart renders within desktop and mobile viewports in the restored themes', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await page.goto('/#/catalogue/bamboo-charcoal');
  await page.getByRole('button', { name: 'Add BC-001 for enquiry', exact: true }).click();
  await page.getByRole('button', { name: 'Add BC-020 for enquiry', exact: true }).click();
  await page.getByLabel('Choose material category').selectOption('louvers');
  await page.getByRole('button', { name: 'Add LV-010 for enquiry', exact: true }).click();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    for (const theme of ['light', 'dark']) {
      const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
      if (await toggle.count()) await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('html')).toHaveCSS('--accent', theme === 'light' ? '#77374b' : '#dba8b5');
      await page.getByRole('button', { name: /Open enquiry cart/ }).click();
      await expect(page.getByRole('dialog')).toHaveAccessibleName('Your enquiry cart');
      if (width === 1440) expect((await page.getByRole('dialog').boundingBox())!.width).toBeGreaterThan(700);
      await expect(page.locator('.cart-item')).toHaveCount(3);
      await expect(page.getByRole('link', { name: 'Send enquiry list', exact: true })).toBeInViewport();
      await expect(page.getByRole('button', { name: 'Clear cart', exact: true })).toBeInViewport();
      await expect.poll(() => page.locator('.cart-item img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
      expect(await page.getByRole('dialog').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`cart-${width}-${theme}.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: /Open enquiry cart/ })).toBeFocused();
    }
  }
});

test('category pages scope twenty placeholders and product ID searches to each material', async ({ page }) => {
  await page.goto('/#/catalogue');
  await page.getByRole('link', { name: 'Browse Bamboo Charcoal Panels', exact: true }).click();
  await expect(page).toHaveURL(/#\/catalogue\/bamboo-charcoal$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bamboo Charcoal Panels');
  await expect(page.locator('.category-product')).toHaveCount(20);
  await expect(page.locator('.category-product img[src$="product-placeholder.svg"]')).toHaveCount(20);
  await page.getByRole('searchbox', { name: 'Search products' }).fill('bc-007');
  await expect(page.locator('.category-product')).toHaveCount(1);
  await expect(page.locator('.category-product')).toContainText('Dimensions');
  await expect(page.locator('.category-product')).not.toContainText('BC-IMG-007');
  await page.getByLabel('Choose material category').selectOption('louvers');
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.locator('.category-product')).toHaveCount(20);
  await page.getByRole('searchbox').fill('BC-007');
  await expect(page.locator('.category-product')).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.locator('.category-product')).toHaveCount(20);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PVC Fluted Panels');
});

test('category admin adds, edits, uploads and persists dimensions and rates', async ({ page }) => {
  await page.goto('/#/catalogue/bamboo-charcoal');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await expect(page.getByLabel('Product ID', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Image ID', { exact: true })).toHaveCount(0);
  await page.getByLabel('Product title', { exact: true }).fill('Bamboo pearl panel');
  await page.getByLabel('Dimensions', { exact: true }).fill('1220 x 2400 x 5 mm');
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('850');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Sort products').selectOption('rate');
  await expect(page.locator('.category-product').first()).toContainText('Bamboo pearl panel');
  await page.getByRole('searchbox').fill('Bamboo pearl');
  await expect(page.locator('.category-product')).toHaveCount(1);
  await expect(page.locator('.product-specs')).toContainText('850');
  await page.getByRole('button', { name: 'Edit product BC-021' }).click();
  await expect(page.getByLabel('Dimensions', { exact: true })).toHaveValue('1220 x 2400 x 5 mm');
  await page.getByLabel('Dimensions', { exact: true }).fill('8 x 4 ft');
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('925');
  await page.getByLabel('Product picture', { exact: true }).setInputFiles(path.resolve('assets/images/bamboo-charcoal-panels.jpg'));
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await page.getByRole('searchbox').fill('Bamboo pearl');
  await expect(page.locator('.product-specs')).toContainText('925');
  await expect(page.locator('.product-specs')).toContainText('8 x 4 ft');
  await expect(page.locator('.category-product img')).toHaveAttribute('src', /^https:\/\/catalogue-test\.supabase\.co\/storage\/v1\/object\/public\/product-images\//);
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Delete product BC-021' }).click();
  await page.getByRole('button', { name: 'Remove product' }).click();
  await expect(page.locator('.category-product')).toHaveCount(0);
});

test('all category pages load twenty products and render in both themes without overflow', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const category of materialCategories) {
    await page.goto(`/#/catalogue/${category.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(category.title);
    await expect(page.locator('.category-product')).toHaveCount(20);
    await expect(page.locator('.category-product').first()).toContainText(`${category.title} 001`);
    await expect(page.locator('.category-product').last()).toContainText(`${category.title} 020`);
  }
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    for (const theme of ['light', 'dark']) {
      await page.goto('/#/catalogue/aluminum-decorative-strips');
      const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
      if (await toggle.count()) await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.locator('img').evaluateAll(images => images.forEach(image => image.loading = 'eager'));
      await expect.poll(() => page.locator('img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`category-${width}-${theme}.png`), fullPage: true });
    }
  }
  await page.goto('/#/catalogue/not-a-category');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Category not found.');
  expect(errors).toEqual([]);
});

test('category IDs are assigned internally and deleted placeholders stay deleted after reload', async ({ page }) => {
  const shared = await mockSupabase(page.context());
  await page.goto('/#/catalogue/louvers');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await page.getByLabel('Product title', { exact: true }).fill('Duplicate test');
  await page.getByLabel('Dimensions', { exact: true }).fill('8 x 4 ft');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(shared.products.find(product => product.title === 'Duplicate test')?.code).toBe('LV-021');
  await page.getByRole('button', { name: 'Delete product LV-001', exact: true }).click();
  await page.getByRole('button', { name: 'Remove product', exact: true }).click();
  await expect(page.locator('.category-product')).toHaveCount(20);
  await page.reload();
  await expect(page.locator('.category-products')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.category-product')).toHaveCount(20);
  await page.getByRole('searchbox').fill('LV-001');
  await expect(page.locator('.category-product')).toHaveCount(0);
});

test('shared catalogue ignores browser catalogue data and exports scoped dimensions and rates', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('humpton-catalogue-preview-v1', JSON.stringify([
    { id: '00000000-0000-4000-8000-000000000001', title: 'Saved bamboo collection', category: 'Wall finishes', image: 'assets/images/bamboo-charcoal-panels.jpg', price: 345, unit: 'sheet' }
  ])));
  await page.goto('/#/catalogue');
  await expect(page.locator('.catalogue-grid')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.product')).toHaveCount(15);
  await expect(page.locator('.catalogue-grid')).not.toContainText('Saved bamboo collection');
  await page.getByRole('link', { name: 'Browse Bamboo Charcoal Panels', exact: true }).click();
  await expect(page.locator('.category-product')).toHaveCount(20);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Price list', exact: true }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('humpton-decor-bamboo-charcoal.csv');
  const csv = readFileSync((await download.path())!, 'utf8');
  expect(csv).toContain('Bamboo Charcoal Panels 001');
  expect(csv).toContain('1220 x 2400 x 5 mm');
  expect(csv).toContain('8 x 4 ft');
  expect(csv).not.toContain('Product ID');
  expect(csv).not.toContain('Image ID');
  expect(csv).not.toContain('PVC Fluted Panels 001');
});

test('shared catalogue requires configuration and never falls back to browser editing', async ({ page }) => {
  await page.route('**/site-config.json', route => route.fulfill({ json: {} }));
  await page.goto('/#/catalogue');
  await expect(page.locator('.load-notice')).toContainText('shared catalogue is unavailable');
  await expect(page.locator('.product')).toHaveCount(0);
  await page.getByRole('button', { name: 'Admin login', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Shared admin sign-in is unavailable');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
});

test('shared catalogue rejects users without admin membership', async ({ page }) => {
  await page.route('**/rest/v1/site_admins*', route => route.fulfill({ json: [] }));
  await page.goto('/#/catalogue');
  await page.getByRole('button', { name: 'Admin login', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('test-admin-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('not an approved administrator');
  await expect(page.locator('.admin-bar')).toHaveCount(0);
});

test('failed shared writes do not change the catalogue or claim a local save', async ({ page }) => {
  await page.route('**/rest/v1/products*', async route => {
    if (route.request().method() === 'POST') await route.fulfill({ status: 500, json: { message: 'Database write failed' } });
    else await route.fallback();
  });
  await page.goto('/#/catalogue/bamboo-charcoal');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Edit product BC-001', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('750');
  await page.getByRole('button', { name: 'Save product', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Product could not be saved');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('.category-product').first()).toContainText('To be confirmed');
  await expect(page.getByText('Product published', { exact: false })).toHaveCount(0);
});

test('shared catalogue changes are visible to a separate visitor', async ({ page, browser }) => {
  const shared = await mockSupabase(page.context());
  await page.goto('/#/catalogue/bamboo-charcoal');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Edit product BC-001', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('875');
  await page.getByRole('button', { name: 'Save product', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const visitor = await browser.newContext();
  try {
    await mockSupabase(visitor, shared);
    const otherPage = await visitor.newPage();
    await otherPage.goto('http://127.0.0.1:4200/#/catalogue/bamboo-charcoal');
    await expect(otherPage.locator('.category-product').first()).toContainText('875');
    await expect(otherPage.locator('.admin-bar')).toHaveCount(0);
  } finally { await visitor.close(); }
});

test('hero carousel advances every two seconds and supports pause and manual selection', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('.hero img[alt="Humpton Decor"]')).toHaveCount(0);
  await expect(page.locator('.site-header .brand img')).toBeVisible();
  await expect(page.locator('.hero-slide')).toHaveCount(5);
  await expect(page.locator('.hero-image[src^="assets/images/hero-"][src$="-wide.jpg"]')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Pause carousel' })).toBeVisible();
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-designer-interior-wide/);
  await page.clock.fastForward(2100);
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-contemporary-interior-wide/);
  await page.getByRole('button', { name: 'Pause carousel' }).click();
  await page.clock.fastForward(6000);
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-contemporary-interior-wide/);
  await page.getByRole('button', { name: 'Next interior' }).click();
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-living-room-wide/);
  await page.getByRole('button', { name: 'Show A touch of texture' }).click();
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-modern-interior-wide/);
  await page.getByRole('button', { name: 'Play carousel' }).click();
  await page.clock.fastForward(2100);
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-designer-interior-wide/);
});

test('hero carousel respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play carousel' })).toBeVisible();
  await expect(page.locator('.hero-slide.active img')).toHaveAttribute('src', /hero-designer-interior-wide/);
});

test('hero carousel displays every interior without overlap on desktop and mobile', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Play carousel' })).toBeVisible();
    await expect.poll(() => page.locator('.hero-image').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth >= 2560))).toBe(true);
    const selectors = page.locator('.carousel-dot');
    for (let index = 0; index < 5; index++) {
      await selectors.nth(index).click();
      await expect(selectors.nth(index)).toHaveAttribute('aria-pressed', 'true');
      const image = page.locator('.hero-slide.active');
      await expect(image).toHaveCSS('opacity', '1');
      const imageBox = await image.boundingBox();
      expect(imageBox!.width).toBeGreaterThanOrEqual(viewport.width - 1);
      const content = await page.locator('.hero-content').boundingBox();
      const controls = await page.locator('.carousel-controls').boundingBox();
      const scroll = await page.locator('.hero-scroll').boundingBox();
      expect(controls!.y).toBeGreaterThan(content!.y + content!.height);
      expect(scroll!.x + scroll!.width).toBeLessThan(controls!.x);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: testInfo.outputPath(`hero-${viewport.width}-slide-${index + 1}.png`), animations: 'disabled' });
    }
    await selectors.nth(0).click();
    await selectors.nth(0).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(selectors.nth(4)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Discover the catalogue' }).click();
    await expect(page).toHaveURL(/#\/catalogue$/);
    await expect(page.locator('app-hero-carousel')).toHaveCount(0);
    await page.evaluate(() => { window.location.hash = '/'; });
    await expect(selectors.nth(0)).toHaveAttribute('aria-pressed', 'true');
  }
  expect(errors).toEqual([]);
});

test('shared admin rejects the legacy password and accepts approved Supabase credentials', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Admin login' }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('admin123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Sign-in failed');
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toHaveCount(0);
  await page.getByLabel('Password', { exact: true }).fill('test-admin-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toBeVisible();
});

test('separate catalogue page, search, download and mobile navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Interior finishes. Inspired spaces.');
  await expect(page.locator('.product')).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toHaveCount(0);
  await expect(page.locator('.catalogue-heading')).toHaveCount(0);
  await page.getByRole('link', { name: 'All materials', exact: true }).click();
  await expect(page).toHaveURL(/#\/catalogue$/);
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page).toHaveURL(/#\/catalogue$/);
  await expect(page.locator('.product')).toHaveCount(15);
  for (const [group, count] of [['Wall Panels', 7], ['Ceiling Panels', 3], ['Flooring', 2], ['Accessories', 3]] as const) {
    await page.getByRole('button', { name: group, exact: true }).click();
    await expect(page.locator('.product')).toHaveCount(count);
    for (const category of materialCategories.filter(category => category.group === group)) {
      await expect(page.getByRole('heading', { name: category.title, exact: true })).toBeVisible();
    }
  }
  await page.getByRole('button', { name: 'All materials', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find a material' }).fill('Bamboo');
  await expect(page.locator('.product')).toHaveCount(1);
  await expect(page.locator('table')).toHaveCount(0);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download price list' }).click();
  expect((await downloaded).suggestedFilename()).toBe('humpton-decor-catalogue.csv');
  await page.getByRole('searchbox').fill('');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('password-protected admin creates, edits, persists and deletes a product', async ({ page }) => {
  await page.goto('/#/catalogue');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await page.getByRole('textbox', { name: 'Product title' }).fill('Test fluted panel');
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('1250');
  await page.getByLabel('Product picture', { exact: true }).setInputFiles(path.resolve('assets/images/bamboo-charcoal-panels.jpg'));
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('searchbox').fill('Test fluted');
  await expect(page.locator('.product')).toHaveCount(1);
  await expect(page.locator('.product-info')).toContainText('1,250');
  await page.getByRole('button', { name: 'Edit catalogue entry Test fluted panel', exact: true }).click();
  await page.getByRole('textbox', { name: 'Product title' }).fill('Updated fluted panel');
  await page.getByRole('spinbutton', { name: 'Price (INR)' }).fill('1500');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
  await expect(page.locator('.admin-bar')).toHaveCount(0);
  await page.reload();
  await page.getByRole('searchbox').fill('Updated fluted');
  await expect(page.locator('.product-info')).toContainText('1,500');
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toHaveCount(0);
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Delete Updated fluted panel', exact: true }).click();
  await page.getByRole('button', { name: 'Remove product', exact: true }).click();
  await expect(page.locator('.product')).toHaveCount(0);
});

test('invalid upload is rejected and modal supports keyboard dismissal', async ({ page }) => {
  await page.goto('/');
  await loginSupabase(page);
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await page.getByLabel('Product picture', { exact: true }).setInputFiles({ name: 'unsafe.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg></svg>') });
  await expect(page.getByRole('alert')).toContainText('JPG, PNG or WebP');
  await expect(page.getByRole('button', { name: 'Save product' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('configured sign-in rejects invalid Supabase credentials', async ({ page }) => {
  await page.route('**/site-config.json', route => route.fulfill({ json: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'test-public-key' } }));
  await page.route('https://test.supabase.co/**', route => route.fulfill({ status: 400, json: { message: 'Invalid login credentials' } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Admin login' }).click();
  await expect(page.getByRole('button', { name: 'Open local preview' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Email' }).fill('test@example.com');
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Sign-in failed');
  await expect(page.getByRole('button', { name: 'Add product', exact: true })).toHaveCount(0);
});

test('dark mode persists across navigation and reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'All materials', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('back navigation is available on every page and lookbook is removed', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Go back', exact: true })).toBeVisible();
  await expect(page.getByText(/lookbook/i)).toHaveCount(0);
  await page.getByRole('link', { name: 'All materials', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Go back', exact: true })).toBeVisible();
  await expect(page.getByText(/lookbook/i)).toHaveCount(0);
  await page.getByRole('link', { name: 'Browse Bamboo Charcoal Panels', exact: true }).click();
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(page).toHaveURL(/#\/catalogue$/);
  await page.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No more boring walls', exact: true })).toBeVisible();
  const direct = await context.newPage();
  await direct.goto('/#/catalogue/bamboo-charcoal');
  await expect(direct.getByRole('heading', { level: 1 })).toHaveText('Bamboo Charcoal Panels');
  await direct.getByRole('button', { name: 'Go back', exact: true }).click();
  await expect(direct).toHaveURL(/#\/catalogue$/);
  await direct.close();
});

test('home benefits and faded monochrome logo ticker render without pause buttons', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No moreboring walls');
  await expect(page.locator('.material-benefits li')).toHaveText(['Budget friendly', 'Easily installable', 'Termite proof', 'Water proof', 'Fire retardant']);
  const ticker = page.locator('.client-ticker');
  await expect(ticker.locator('button')).toHaveCount(0);
  const logos = ticker.locator('.client-logo-group').first().locator('img');
  expect(await logos.evaluateAll(images => images.map(image => image.getAttribute('alt')))).toEqual(['Lulu', 'Samsonite', 'Baby Memorial Hospital', 'Pushpagiri Hospital', 'Sunrise Hospital', 'Lourdes Hospital', 'KMRL', 'Siemens']);
  await ticker.locator('img').evaluateAll(images => images.forEach(image => (image as HTMLImageElement).loading = 'eager'));
  await expect.poll(() => logos.evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const track = ticker.locator('.client-ticker-track');
  await page.mouse.move(0, 0);
  const initial = await track.evaluate(element => getComputedStyle(element).transform);
  await expect.poll(() => track.evaluate(element => getComputedStyle(element).transform)).not.toBe(initial);
  const viewport = ticker.locator('.client-ticker-viewport');
  await viewport.hover();
  await viewport.focus();
  await expect(track).toHaveCSS('animation-play-state', 'running');
  await viewport.click();
  await expect(track).toHaveCSS('animation-play-state', 'paused');
  await expect(viewport).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(0, 0);
  await expect(track).toHaveCSS('animation-play-state', 'paused');
  await viewport.click();
  await expect(track).toHaveCSS('animation-play-state', 'running');
  await viewport.press('Enter');
  await expect(track).toHaveCSS('animation-play-state', 'paused');
  await viewport.press('Space');
  await expect(track).toHaveCSS('animation-play-state', 'running');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(ticker.locator('.client-ticker-viewport')).toHaveCSS('mask-image', /linear-gradient/);
    const padding = await ticker.evaluate(element => {
      const styles = getComputedStyle(element);
      return { left: parseFloat(styles.paddingLeft), right: parseFloat(styles.paddingRight), top: styles.paddingTop, bottom: styles.paddingBottom };
    });
    expect(Math.abs(padding.left - width * 0.06)).toBeLessThan(1);
    expect(padding.left).toBe(padding.right);
    expect(padding.top).toBe(padding.bottom);
    await expect(viewport).toHaveCSS('mask-image', new RegExp(width > 760 ? '160px' : '64px'));
    for (const theme of ['light', 'dark']) {
      const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
      if (await toggle.count()) await toggle.click();
      await expect(logos.first()).toHaveCSS('filter', theme === 'light' ? 'brightness(0)' : 'brightness(0) invert(1)');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await ticker.screenshot({ path: testInfo.outputPath(`faded-logos-${width}-${theme}.png`) });
      await page.locator('.intro-band').screenshot({ path: testInfo.outputPath(`benefits-${width}-${theme}.png`) });
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(track).toHaveCSS('animation-name', 'none');
  await expect(ticker.locator('.client-ticker-viewport')).toHaveCSS('mask-image', 'none');
  await expect(ticker.locator('.client-logo-group[aria-hidden=true]')).toBeHidden();
});

test('theme accents keep readable text in both themes', async ({ page }) => {
  await page.goto('/');
  for (const theme of ['light', 'dark']) {
    const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
    if (await toggle.count()) await toggle.click();
    const primary = page.locator('.contact .primary');
    await expect(primary).toHaveCSS('background-color', theme === 'light' ? 'rgb(61, 32, 6)' : 'rgb(204, 183, 151)');
    await expect(primary).toHaveCSS('color', theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(36, 42, 39)');
    const contrast = await primary.evaluate(element => {
      const styles = getComputedStyle(element);
      const luminance = (color: string) => {
        const channels = color.match(/\d+/g)!.slice(0, 3).map(value => {
          const channel = Number(value) / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      const background = luminance(styles.backgroundColor);
      const foreground = luminance(styles.color);
      return (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator('.contact h2 em')).toHaveCSS('color', theme === 'light' ? 'rgb(61, 32, 6)' : 'rgb(204, 183, 151)');
  }
});

test('header back and action icons share a centerline in both themes', async ({ page }, testInfo) => {
  await page.goto('/');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ['light', 'dark']) {
      const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
      if (await toggle.count()) await toggle.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const centers = await page.locator('.header-actions svg:visible').evaluateAll(elements => elements.map(element => {
        const box = element.getBoundingClientRect();
        return box.y + box.height / 2;
      }));
      expect(centers.length).toBeGreaterThanOrEqual(3);
      expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.locator('.site-header').screenshot({ path: testInfo.outputPath(`header-${width}-${theme}.png`) });
    }
  }
});

test('product dimensions and enquiry actions align on desktop and mobile', async ({ page }, testInfo) => {
  await page.goto('/#/catalogue/bamboo-charcoal');
  await loginSupabase(page);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.getByRole('button', { name: 'View product BC-001', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.detail-specs')).toHaveText('Dimensions1220 x 2400 x 5 mm');
    await expect(dialog).not.toContainText('Product ID');
    await expect(dialog).not.toContainText('Image ID');
    const add = dialog.getByRole('button', { name: /Add (Another for Enquiry|for enquiry)/ });
    await add.click();
    await expect(add).toHaveText('Add Another for Enquiry');
    const actions = dialog.locator('.detail-actions .button');
    await expect(actions).toHaveCount(3);
    const boxes = await actions.evaluateAll(elements => elements.map(element => {
      const box = element.getBoundingClientRect();
      return { x: box.x, width: box.width, fits: element.scrollWidth <= element.clientWidth };
    }));
    expect(boxes.every(box => box.x === boxes[0].x && box.width === boxes[0].width && box.fits)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await dialog.screenshot({ path: testInfo.outputPath(`product-details-${width}.png`) });
    await page.keyboard.press('Escape');
  }
});

test('all renamed asset copies preserve original bytes', async () => {
  const map = JSON.parse(readFileSync('asset-map.json', 'utf8')) as Record<string, string>;
  expect(Object.keys(map).sort()).toEqual(readdirSync('../assets/images').sort());
  for (const [original, renamed] of Object.entries(map)) {
    const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
    expect(hash(`assets/images/${renamed}`)).toBe(hash(`../assets/images/${original}`));
  }
});

test('home and catalogue render without missing images or overflow in both themes', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const theme of ['light', 'dark']) {
      for (const route of ['/', '/#/catalogue']) {
        await page.goto(route);
        const toggle = page.getByRole('button', { name: theme === 'dark' ? 'Switch to dark mode' : 'Switch to light mode' });
        if (await toggle.count()) await toggle.click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.locator('img').evaluateAll(images => images.forEach(image => image.loading = 'eager'));
        await expect.poll(() => page.locator('img').evaluateAll(images => images.filter(image => !image.complete || image.naturalWidth === 0).map(image => image.src))).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const name = `${route === '/' ? 'home' : 'catalogue'}-${viewport.width}-${theme}.png`;
        await page.screenshot({ path: testInfo.outputPath(name), fullPage: true, animations: 'disabled' });
      }
    }
  }
});