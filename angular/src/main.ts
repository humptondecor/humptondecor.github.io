import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { bootstrapApplication, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet, provideRouter, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { IconDirective } from './icon.directive';
import { SiteState } from './site-state';
import { HeroCarousel } from './hero-carousel';
import { materialCategories, placeholderImage } from './material-categories';

@Component({ selector: 'app-home', imports: [CurrencyPipe, IconDirective, RouterLink, HeroCarousel], templateUrl: './home.html' })
class HomePage {
	readonly site = inject(SiteState);
	readonly logosPaused = signal(false);
	readonly clientLogos = [
		{ name: 'Lulu', file: 'client-lulu.png' },
		{ name: 'Samsonite', file: 'client-samsonite.svg' },
		{ name: 'Baby Memorial Hospital', file: 'client-baby-memorial.svg' },
		{ name: 'Pushpagiri Hospital', file: 'client-pushpagiri.svg' },
		{ name: 'Sunrise Hospital', file: 'client-sunrise.svg' },
		{ name: 'Lourdes Hospital', file: 'client-lourdes.svg' },
		{ name: 'KMRL', file: 'client-kmrl.svg' },
		{ name: 'Siemens', file: 'client-siemens.svg' }
	];
	constructor() { inject(Title).setTitle('Humpton Decor | Spaces With Character'); }
}

@Component({ selector: 'app-catalogue', imports: [CurrencyPipe, FormsModule, IconDirective, RouterLink], templateUrl: './catalogue.html' })
class CataloguePage {
	readonly site = inject(SiteState);
	constructor() { inject(Title).setTitle('Material Catalogue | Humpton Decor'); }
}

@Component({ selector: 'app-category', imports: [CurrencyPipe, FormsModule, IconDirective, RouterLink], templateUrl: './category.html' })
class CategoryPage {
	readonly site = inject(SiteState);
	readonly categories = materialCategories;
	readonly placeholder = placeholderImage;
	readonly search = signal('');
	readonly sort = signal<'id' | 'rate'>('id');
	private readonly router = inject(Router);
	private readonly params = toSignal(inject(ActivatedRoute).paramMap);
	readonly category = computed(() => materialCategories.find(category => category.slug === this.params()?.get('category')));
	readonly items = computed(() => this.category() ? this.site.catalogue.products().filter(product => product.material === this.category()!.slug) : []);
	readonly filtered = computed(() => {
		const query = this.search().trim().toLowerCase();
		return this.items().filter(product => `${product.code} ${product.title}`.toLowerCase().includes(query)).sort((first, second) => {
			if (this.sort() === 'rate' && first.price !== second.price) {
				if (first.price === null) return 1;
				if (second.price === null) return -1;
				return first.price - second.price;
			}
			return (first.code || '').localeCompare(second.code || '', undefined, { numeric: true });
		});
	});
	constructor() {
		const title = inject(Title);
		effect(() => {
			const category = this.category();
			this.site.activeMaterial.set(category?.slug || '');
			this.search.set('');
			title.setTitle(`${category?.title || 'Category not found'} | Humpton Decor`);
		});
		inject(DestroyRef).onDestroy(() => this.site.activeMaterial.set(''));
	}
	changeCategory(slug: string) { void this.router.navigate(['/catalogue', slug]); }
}

@Component({ selector: 'app-root', imports: [FormsModule, CurrencyPipe, IconDirective, RouterLink, RouterLinkActive, RouterOutlet], templateUrl: './app.html' })
class AppComponent {
	readonly site = inject(SiteState);
}

bootstrapApplication(AppComponent, {
	providers: [provideRouter([
		{ path: '', component: HomePage },
		{ path: 'catalogue', component: CataloguePage },
		{ path: 'catalogue/:category', component: CategoryPage },
		{ path: '**', redirectTo: '' }
	], withHashLocation(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }))]
}).catch(console.error);