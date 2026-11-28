import { Injectable, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { CatalogueService, Product } from './catalogue.service';
import { materialCategories, materialGroups, placeholderImage } from './material-categories';

interface CartEntry { id: string; quantity: number; }

@Injectable({ providedIn: 'root' })
export class SiteState {
	readonly catalogue = inject(CatalogueService);
	private readonly router = inject(Router);
	private readonly location = inject(Location);
	readonly category = signal('All materials');
	readonly activeMaterial = signal('');
	readonly materialCategories = materialCategories;
	readonly materialGroups = materialGroups;
	readonly search = signal('');
	readonly menuOpen = signal(false);
	readonly dark = signal(false);
	readonly modal = signal<'login' | 'editor' | 'delete' | 'product' | 'cart' | null>(null);
	readonly cart = signal<CartEntry[]>([]);
	readonly cartItems = computed(() => {
		const products = new Map(this.catalogue.products().map(product => [product.id, product]));
		return this.cart().flatMap(entry => {
			const product = products.get(entry.id);
			return product ? [{ product, quantity: entry.quantity }] : [];
		});
	});
	readonly cartCount = computed(() => this.cartItems().reduce((count, item) => count + item.quantity, 0));
	readonly busy = signal(false);
	readonly error = signal('');
	readonly message = signal('');
	readonly categories = computed(() => ['All materials', ...materialGroups]);
	readonly filtered = computed(() => this.catalogue.overviewProducts().filter(product =>
		(this.category() === 'All materials' || product.category === this.category()) &&
		product.title.toLowerCase().includes(this.search().toLowerCase().trim())));
	email = '';
	password = '';
	draft: Product = this.emptyProduct();
	selectedFile?: File;
	deleting?: Product;
	activeProduct?: Product;
	private returnFocus?: HTMLElement;
	private readonly cartStorageKey = 'humpton-enquiry-cart-v1';

	constructor() {
		let saved: string | null = null;
		try { saved = localStorage.getItem('humpton-theme'); } catch {}
		this.dark.set(saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
		this.applyTheme();
		try {
			const value: unknown = JSON.parse(localStorage.getItem(this.cartStorageKey) || '[]');
			if (Array.isArray(value) && value.length <= 5000) {
				const entries = new Map<string, CartEntry>();
				for (const entry of value) {
					if (entry && typeof entry.id === 'string' && /^[0-9a-f-]{36}$/i.test(entry.id) && Number.isInteger(entry.quantity) && entry.quantity >= 1 && entry.quantity <= 999) {
						entries.set(entry.id, { id: entry.id, quantity: entry.quantity });
					}
				}
				this.cart.set([...entries.values()]);
			}
		} catch {}
		void this.catalogue.init();
	}

	toggleTheme() {
		this.dark.update(value => !value);
		this.applyTheme();
		try { localStorage.setItem('humpton-theme', this.dark() ? 'dark' : 'light'); } catch {}
	}

	private applyTheme() { document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light'; }
	focusContent() { document.getElementById('main')?.focus(); }
	goBack() {
		this.menuOpen.set(false);
		if (this.modal()) { this.closeModal(); return; }
		if (history.state?.navigationId > 1) this.location.back();
		else void this.router.navigateByUrl(this.router.url.startsWith('/catalogue/') ? '/catalogue' : '/');
	}
	private emptyProduct(material?: string): Product {
		const category = materialCategories.find(item => item.slug === material);
		if (!category) return { id: crypto.randomUUID(), title: '', category: materialGroups[0], image: '', price: null, unit: 'piece' };
		const used = new Set(this.catalogue.products().map(product => product.code?.toUpperCase()));
		let number = 1;
		while (used.has(`${category.prefix}-${String(number).padStart(3, '0')}`)) number++;
		const suffix = String(number).padStart(3, '0');
		return { id: crypto.randomUUID(), title: '', category: category.group, material: category.slug,
			code: `${category.prefix}-${suffix}`, imageId: `${category.prefix}-IMG-${suffix}`, image: placeholderImage, price: null, unit: 'piece' };
	}
	materialFor(product: Product) { return materialCategories.find(category => category.coverId === product.id); }
	materialCount(slug: string) { return this.catalogue.products().filter(product => product.material === slug).length; }

	openModal(kind: 'login' | 'editor' | 'delete' | 'product' | 'cart') {
		if (!this.modal()) this.returnFocus = document.activeElement as HTMLElement;
		this.error.set('');
		this.menuOpen.set(false);
		this.modal.set(kind);
		document.body.style.overflow = 'hidden';
		setTimeout(() => document.querySelector<HTMLElement>('.dialog input, .dialog .cancel, .dialog .dialog-close')?.focus(), 0);
	}

	closeModal() {
		if (this.busy()) return;
		this.modal.set(null);
		this.password = '';
		this.selectedFile = undefined;
		document.body.style.overflow = '';
		this.returnFocus?.focus();
	}

	dialogKey(event: KeyboardEvent) {
		if (event.key === 'Escape') this.closeModal();
		if (event.key !== 'Tab') return;
		const controls = Array.from(document.querySelectorAll<HTMLElement>('.dialog button:not(:disabled), .dialog input:not(:disabled), .dialog select:not(:disabled), .dialog a[href]'));
		const first = controls[0], last = controls[controls.length - 1];
		if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
		else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
	}

	async login() {
		await this.perform(async () => {
			await this.catalogue.login(this.email, this.password);
			this.message.set('Signed in as administrator.');
		});
	}

	async logout() {
		try { await this.catalogue.logout(); this.message.set('Signed out.'); }
		catch (error) { this.message.set(this.errorText(error)); }
	}

	viewProduct(product: Product) { this.activeProduct = product; this.openModal('product'); }
	edit(product?: Product, material = this.activeMaterial()) {
		if (!this.catalogue.admin()) return;
		this.draft = product ? { ...product } : this.emptyProduct(material);
		this.selectedFile = undefined;
		this.openModal('editor');
	}
	selectMaterial(slug: string) {
		const defaults = this.emptyProduct(slug);
		this.draft = { ...this.draft, material: defaults.material, category: defaults.category,
			code: defaults.code, imageId: defaults.imageId, image: this.draft.image || defaults.image };
	}

	async pickImage(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
			this.error.set('Choose a JPG, PNG or WebP image under 3 MB.'); input.value = ''; return;
		}
		this.busy.set(true);
		this.error.set('');
		try {
			const image = await createImageBitmap(file);
			image.close();
			const dataUrl = await new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(reader.result as string);
				reader.onerror = () => reject(new Error('Image could not be read.'));
				reader.readAsDataURL(file);
			});
			this.selectedFile = file;
			this.draft.image = dataUrl;
		} catch { this.error.set('This image could not be opened. Choose another file.'); }
		finally { this.busy.set(false); }
	}

	async save() {
		await this.perform(async () => {
			await this.catalogue.save(this.draft, this.selectedFile);
			this.message.set('Product published to the shared catalogue.');
		});
	}
	confirmDelete(product: Product) { this.deleting = product; this.openModal('delete'); }
	async remove() {
		await this.perform(async () => {
			if (this.deleting) await this.catalogue.remove(this.deleting.id);
			this.message.set('Product removed.');
		});
	}

	private async perform(action: () => Promise<void>) {
		this.busy.set(true);
		this.error.set('');
		try { await action(); this.busy.set(false); this.closeModal(); }
		catch (error) { this.error.set(this.errorText(error)); }
		finally { this.busy.set(false); }
	}
	private errorText(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }
	cartQuantity(id: string) { return this.cart().find(item => item.id === id)?.quantity || 0; }
	addToCart(product: Product) {
		if (!this.catalogue.ready() || !this.catalogue.products().some(item => item.id === product.id)) return;
		const quantity = this.cartQuantity(product.id);
		if (quantity >= 999) { this.message.set('The maximum quantity is 999 per product.'); return; }
		this.message.set(`${product.code || product.title} added to your enquiry cart.`);
		this.updateCart(quantity ? this.cart().map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...this.cart(), { id: product.id, quantity: 1 }]);
	}
	setCartQuantity(id: string, quantity: number) {
		if (!Number.isFinite(quantity)) return;
		const next = Math.max(1, Math.min(999, Math.round(quantity)));
		this.updateCart(this.cart().map(item => item.id === id ? { ...item, quantity: next } : item));
	}
	changeCartQuantity(id: string, event: Event) {
		const input = event.target as HTMLInputElement;
		this.setCartQuantity(id, Number(input.value));
		input.value = String(this.cartQuantity(id));
	}
	removeFromCart(id: string) { this.updateCart(this.cart().filter(item => item.id !== id)); }
	clearCart() { this.updateCart([]); }
	private updateCart(entries: CartEntry[]) {
		this.cart.set(entries);
		try { localStorage.setItem(this.cartStorageKey, JSON.stringify(entries)); }
		catch { this.message.set('Your cart is available for this session, but browser storage could not save it.'); }
	}
	cartEnquiry() {
		const lines = this.cartItems().map(({ product, quantity }, index) => {
			const category = materialCategories.find(item => item.slug === product.material)?.title || product.category;
			const rate = product.price === null ? 'Price on request' : `INR ${product.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })} / ${product.unit}`;
			return `${index + 1}. ${product.title.replace(/\s+/g, ' ')}\nCategory: ${category}\nDimensions: ${product.dimensions || 'To be confirmed'}\nQuantity: ${quantity} ${product.unit}\nRate: ${rate}`;
		});
		const text = `Hello Humpton Decor, I would like to enquire about the following products:\n\n${lines.join('\n\n')}\n\nPlease confirm availability and share a quotation.`;
		return `https://wa.me/919496990900?text=${encodeURIComponent(text)}`;
	}
	enquiry(product?: Product) {
		return `https://wa.me/919496990900?text=${encodeURIComponent(product ? `Hello Humpton Decor, I would like to enquire about ${product.title}${product.dimensions ? ` (Dimensions: ${product.dimensions})` : ''}.` : 'Hello Humpton Decor, I would like to discuss my space.')}`;
	}
	downloadCatalogue(material?: string) {
		const products = material ? this.catalogue.products().filter(product => product.material === material) : this.catalogue.products();
		const rows = [['Product', 'Category', 'Dimensions', 'Price (INR)', 'Unit'], ...products.map(product => [product.title, materialCategories.find(category => category.slug === product.material)?.title || product.category, product.dimensions || '', product.price === null ? 'Price on request' : String(product.price), product.unit])];
		const csv = rows.map(row => row.map(value => `"${(/^[=+\-@\t\r]/.test(value) ? "'" : '') + value.replace(/"/g, '""')}"`).join(',')).join('\r\n');
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
		const link = document.createElement('a'); link.href = url; link.download = material ? `humpton-decor-${material}.csv` : 'humpton-decor-catalogue.csv'; link.click();
		setTimeout(() => URL.revokeObjectURL(url), 0);
	}
}