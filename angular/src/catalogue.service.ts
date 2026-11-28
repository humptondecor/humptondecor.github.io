import { Injectable, computed, signal } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import imageMap from '../asset-map.json';
import { materialCategories, placeholderImage } from './material-categories';

export interface Product {
  id: string;
  title: string;
  category: string;
  image: string;
  price: number | null;
  unit: string;
  material?: string;
  code?: string;
  imageId?: string;
  dimensions?: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogueService {
  readonly products = signal<Product[]>([]);
  readonly overviewProducts = computed(() => this.products().filter(product => !product.material));
  readonly admin = signal(false);
  readonly configured = signal(false);
  readonly ready = signal(false);
  readonly notice = signal('');
  private client?: SupabaseClient;

  async init() {
    try {
      const response = await fetch('site-config.json');
      if (!response.ok) throw new Error('Site configuration is unavailable.');
      const config = await response.json();
      if (typeof config.supabaseUrl !== 'string' || !config.supabaseUrl.trim() ||
          typeof config.supabasePublishableKey !== 'string' || !config.supabasePublishableKey.trim() ||
          config.supabasePublishableKey.startsWith('sb_secret_')) {
        throw new Error('Shared catalogue configuration is required.');
      }
      this.client = createClient(config.supabaseUrl, config.supabasePublishableKey);
      this.configured.set(true);
      this.client.auth.onAuthStateChange(() => {
        this.admin.set(false);
        setTimeout(() => void this.refreshRole().catch(() => this.admin.set(false)), 0);
      });
      await this.refreshRole();
      await this.loadShared();
    } catch {
      this.admin.set(false);
      this.notice.set('The shared catalogue is unavailable. Please refresh to try again or contact us.');
    } finally { this.ready.set(true); }
  }

  private async refreshRole() {
    if (!this.client) return;
    const { data: { user } } = await this.client.auth.getUser();
    if (!user) { this.admin.set(false); return; }
    const { data, error } = await this.client.from('site_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    this.admin.set(!error && !!data);
  }

  private async loadShared() {
    const { data, error } = await this.client!.from('products').select('*').order('created_at');
    if (error) throw error;
    this.products.set(this.validateProducts(data));
    this.notice.set('');
  }

  async login(email: string, password: string) {
    if (!this.client) throw new Error('Shared admin sign-in is unavailable. Check the Supabase configuration.');
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Sign-in failed. Check your email and password.');
    await this.refreshRole();
    if (!this.admin()) {
      await this.client.auth.signOut();
      throw new Error('This account is not an approved administrator.');
    }
    try { await this.loadShared(); }
    catch { this.admin.set(false); throw new Error('The shared catalogue could not be loaded. Check the database setup.'); }
  }

  async logout() {
    if (this.client) {
      const { error } = await this.client.auth.signOut();
      if (error) throw new Error('Could not sign out. Please try again.');
    }
    this.admin.set(false);
  }

  private requireAdmin(): SupabaseClient {
    if (!this.admin() || !this.client) throw new Error('Shared administrator access is required.');
    return this.client;
  }

  validateProducts(value: unknown): Product[] {
    if (!Array.isArray(value) || value.length > 5000) throw new Error('Invalid catalogue.');
    const seen = new Set<string>();
    const codes = new Set<string>();
    return value.map(product => {
      if (!product || typeof product.id !== 'string' || seen.has(product.id) ||
          typeof product.title !== 'string' || !product.title.trim() || product.title.length > 100 ||
          typeof product.category !== 'string' || !product.category.trim() || product.category.length > 60 ||
          typeof product.unit !== 'string' || !product.unit.trim() || product.unit.length > 30 ||
          typeof product.image !== 'string' || !this.safeImage(product.image) ||
          (product.price !== null && (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price < 0 || product.price > 10000000))) {
        throw new Error('Each product needs a valid title, image, category, unit and non-negative price.');
      }
      const material = product.material == null ? undefined : product.material;
      const code = product.code == null ? undefined : typeof product.code === 'string' ? product.code.trim().toUpperCase() : '';
      const imageId = product.imageId == null ? undefined : typeof product.imageId === 'string' ? product.imageId.trim() : '';
      const dimensions = product.dimensions == null ? undefined : typeof product.dimensions === 'string' ? product.dimensions.trim() : '';
      if ((product.dimensions != null && typeof product.dimensions !== 'string') || (dimensions && dimensions.length > 100)) {
        throw new Error('Dimensions must be text of at most 100 characters, such as 1220 x 2400 x 5 mm or 8 x 4 ft.');
      }
      if ((material !== undefined && !materialCategories.some(category => category.slug === material)) ||
          (code !== undefined && !/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(code)) ||
          (imageId !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/.test(imageId)) ||
          (material !== undefined && (!code || !imageId))) {
        throw new Error('Choose a material category and valid product/image IDs using letters, numbers, dots, dashes or underscores.');
      }
      if (code && codes.has(code)) throw new Error('Product IDs must be unique.');
      if (code) codes.add(code);
      seen.add(product.id);
      const oldName = product.image.startsWith('assets/images/') ? product.image.slice('assets/images/'.length) : '';
      const renamed = (imageMap as Record<string, string>)[oldName];
      const image = renamed ? `assets/images/${renamed}` : product.image;
      return { id: product.id, title: product.title.trim(), category: product.category.trim(), image, price: product.price, unit: product.unit.trim(),
        ...(material ? { material } : {}), ...(code ? { code } : {}), ...(imageId ? { imageId } : {}), ...(dimensions ? { dimensions } : {}) };
    });
  }

  private safeImage(image: string) {
    return image === placeholderImage || /^assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(image) ||
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) ||
      (() => { try { return new URL(image).protocol === 'https:'; } catch { return false; } })();
  }

  async save(product: Product, file?: File) {
    const client = this.requireAdmin();
    let next = this.validateProducts([product])[0];
    if (next.code && this.products().some(item => item.id !== next.id && item.code?.toUpperCase() === next.code)) {
      throw new Error('This product ID already exists. Choose a unique product ID.');
    }
    if (file) {
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `${crypto.randomUUID()}.${extension}`;
      const { error } = await client.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error('Image upload failed. Check storage permissions.');
      next = { ...next, image: client.storage.from('product-images').getPublicUrl(path).data.publicUrl };
      const { error: saveError } = await client.from('products').upsert({ ...next, material: next.material ?? null, code: next.code ?? null, imageId: next.imageId ?? null, dimensions: next.dimensions ?? null });
      if (saveError) {
        await client.storage.from('product-images').remove([path]);
        throw new Error('Product could not be saved. Please try again.');
      }
    } else {
      const { error } = await client.from('products').upsert({ ...next, material: next.material ?? null, code: next.code ?? null, imageId: next.imageId ?? null, dimensions: next.dimensions ?? null });
      if (error) throw new Error('Product could not be saved. Please try again.');
    }
    const list = this.products().some(item => item.id === next.id)
      ? this.products().map(item => item.id === next.id ? next : item)
      : [...this.products(), next];
    this.products.set(list);
  }

  async remove(id: string) {
    const client = this.requireAdmin();
    const { error } = await client.from('products').delete().eq('id', id);
    if (error) throw new Error('Product could not be removed. Please try again.');
    const list = this.products().filter(item => item.id !== id);
    this.products.set(list);
  }
}