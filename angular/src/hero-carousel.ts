import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import EmblaCarousel, { EmblaCarouselType } from 'embla-carousel';
import Autoplay, { AutoplayType } from 'embla-carousel-autoplay';
import Fade from 'embla-carousel-fade';
import { IconDirective } from './icon.directive';

@Component({
	selector: 'app-hero-carousel',
	imports: [IconDirective],
	template: `
		<div class="hero-viewport" #viewport role="region" aria-roledescription="carousel" aria-label="Interior inspiration">
			<div class="hero-track">
				@for (slide of slides; track slide.image; let index = $index) {
					<div class="hero-slide" [class.active]="active() === index" [attr.aria-hidden]="active() !== index" role="group" aria-roledescription="slide" [attr.aria-label]="(index + 1) + ' of ' + slides.length">
						<img class="hero-image" [src]="slide.image" [alt]="slide.alt" [style.object-position]="slide.position" [attr.fetchpriority]="index === 0 ? 'high' : 'low'" loading="eager">
					</div>
				}
			</div>
		</div>
		<div class="carousel-controls" role="group" aria-label="Carousel controls" (keydown)="onKey($event)">
			<div class="carousel-pagination">
				@for (slide of slides; track slide.image; let index = $index) {
					<button class="carousel-dot" [class.active]="active() === index" [attr.aria-pressed]="active() === index" [attr.aria-label]="'Show ' + slide.title" [title]="slide.title" (click)="select(index)"><span></span></button>
				}
			</div>
			<span class="carousel-counter" aria-hidden="true">0{{ active() + 1 }} <span>/ 0{{ slides.length }}</span></span>
			<div class="carousel-arrows">
				<button class="icon-button" (click)="step(-1)" aria-label="Previous interior" title="Previous interior"><span appIcon="ArrowLeft"></span></button>
				<button class="icon-button" (click)="toggle()" [attr.aria-label]="playing() ? 'Pause carousel' : 'Play carousel'" [title]="playing() ? 'Pause carousel' : 'Play carousel'"><span [appIcon]="playing() ? 'Pause' : 'Play'"></span></button>
				<button class="icon-button" (click)="step(1)" aria-label="Next interior" title="Next interior"><span appIcon="ArrowRight"></span></button>
			</div>
		</div>
		<p class="carousel-caption" [attr.aria-live]="playing() ? 'off' : 'polite'">{{ slides[active()].title }}</p>
	`
})
export class HeroCarousel {
	readonly slides = [
		{ image: 'assets/images/hero-designer-interior-wide.jpg', title: 'Architectural living', alt: 'Bright modern lounge with floating timber staircase, pale sofas and blue accent cushions', position: '55% 65%' },
		{ image: 'assets/images/hero-contemporary-interior-wide.jpg', title: 'Considered living', alt: 'Elegant living room with arched windows, exposed timber beams, stone fireplace and soft seating', position: '50% 66%' },
		{ image: 'assets/images/hero-living-room-wide.jpg', title: 'Warmth in the details', alt: 'Sunlit living room with leather sofa, sculptural chairs, gallery wall and indoor greenery', position: '58% 65%' },
		{ image: 'assets/images/hero-open-plan-interior-wide.jpg', title: 'Light, beautifully framed', alt: 'Open-plan dining room with floating staircase, concrete wall panels and timber louvers', position: '60% 60%' },
		{ image: 'assets/images/hero-modern-interior-wide.jpg', title: 'A touch of texture', alt: 'Modern lounge with timber feature wall, stone fireplace, soft seating and an open kitchen', position: '60% 60%' }
	];
	readonly active = signal(0);
	readonly playing = signal(false);
	private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
	private readonly destroyRef = inject(DestroyRef);
	private embla?: EmblaCarouselType;
	private autoplay?: AutoplayType;
	private reducedMotion = false;

	constructor() {
		afterNextRender(() => {
			this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
			this.autoplay = Autoplay({ delay: 2000, playOnInit: !this.reducedMotion, stopOnInteraction: false, stopOnFocusIn: true });
			this.embla = EmblaCarousel(this.viewport().nativeElement, { loop: true, duration: this.reducedMotion ? 0 : 30 }, [Fade(), this.autoplay]);
			this.embla.on('select', () => this.active.set(this.embla!.selectedScrollSnap()));
			this.embla.on('autoplay:play', () => this.playing.set(true));
			this.embla.on('autoplay:stop', () => this.playing.set(false));
			this.playing.set(this.autoplay.isPlaying());
		});
		this.destroyRef.onDestroy(() => this.embla?.destroy());
	}

	select(index: number) {
		this.embla?.scrollTo(index, this.reducedMotion);
		if (this.autoplay?.isPlaying()) this.autoplay.reset();
	}
	step(direction: number) { this.select((this.active() + direction + this.slides.length) % this.slides.length); }
	toggle() { if (this.autoplay?.isPlaying()) this.autoplay.stop(); else this.autoplay?.play(); }
	onKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		this.step(event.key === 'ArrowRight' ? 1 : -1);
	}
}