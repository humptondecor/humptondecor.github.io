import { Directive, ElementRef, Input, OnChanges, inject } from '@angular/core';
import { createElement, ArrowUpRight, ArrowRight, ArrowLeft, Plus, Pencil, Trash2, X, Menu, Search, Download, Phone, ShieldCheck, LogOut, Upload, Check, Leaf, Layers, Instagram, ChevronDown, Sun, Moon, BookOpen, ZoomIn, ZoomOut, Play, Pause, ShoppingCart, Minus, MessageCircle } from 'lucide';
import { Wallet, Wrench, BugOff, Droplets, Flame } from 'lucide';

const icons = { ArrowUpRight, ArrowRight, ArrowLeft, Plus, Pencil, Trash2, X, Menu, Search, Download, Phone, ShieldCheck, LogOut, Upload, Check, Leaf, Layers, Instagram, ChevronDown, Sun, Moon, BookOpen, ZoomIn, ZoomOut, Play, Pause, ShoppingCart, Minus, MessageCircle, Wallet, Wrench, BugOff, Droplets, Flame };
export type IconName = keyof typeof icons;

@Directive({ selector: '[appIcon]' })
export class IconDirective implements OnChanges {
  @Input({ required: true }) appIcon!: IconName;
  private host = inject(ElementRef<HTMLElement>);
  ngOnChanges() {
    this.host.nativeElement.replaceChildren(createElement(icons[this.appIcon], { width: 20, height: 20, 'stroke-width': 1.6, 'aria-hidden': 'true' }));
  }
}