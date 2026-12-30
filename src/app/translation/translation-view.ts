import { DOCUMENT } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, DestroyRef, inject, signal,
} from '@angular/core';

const assets = ['reader-data.js', 'reader-core.js', 'reader.js'];
let loading: Promise<void> | undefined;

function loadReader(doc: Document): Promise<void> {
  if (doc.defaultView?.customElements.get('bzf-reader')) return Promise.resolve();
  const base = new URL('uebersetzen/', doc.baseURI);
  loading ??= (async () => {
    for (const asset of assets) {
      const src = new URL(asset, base).href;
      if (Array.from(doc.scripts).some((s) => s.src === src && s.dataset['bzfReaderReady'] === 'true')) continue;
      await new Promise<void>((resolve, reject) => {
        const script = doc.createElement('script');
        script.src = src;
        script.onload = () => { script.dataset['bzfReaderReady'] = 'true'; resolve(); };
        script.onerror = () => { script.remove(); reject(new Error(`Übersetzungstrainer: ${asset} fehlt.`)); };
        doc.head.append(script);
      });
    }
    if (!doc.defaultView?.customElements.get('bzf-reader')) {
      for (const script of Array.from(doc.scripts)) {
        if (script.dataset['bzfReaderReady'] && script.src.startsWith(base.href)) script.remove();
      }
      throw new Error('Übersetzungstrainer nicht initialisiert.');
    }
  })().catch((error: unknown) => { loading = undefined; throw error; });
  return loading;
}

@Component({
  selector: 'app-translation-view',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status() === 'ready') {
      <bzf-reader autofocus-on-mount></bzf-reader>
    } @else if (status() === 'failed') {
      <p role="alert">Der Übersetzungstrainer konnte nicht geladen werden.</p>
      <button type="button" (click)="open()">Erneut laden</button>
    } @else {
      <p role="status">Übersetzungstrainer wird geladen …</p>
    }
  `,
  styles: `:host{display:block}button{font:inherit;color:inherit;background:#223853;border:1px solid #597596;border-radius:.55rem;padding:.48rem .75rem}button:focus-visible{outline:2px solid #9edaff}`,
})
export class TranslationView {
  readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  private readonly doc = inject(DOCUMENT);
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.destroyed = true; });
    afterNextRender(() => { void this.open(); });
  }

  async open(): Promise<void> {
    this.status.set('loading');
    try {
      await loadReader(this.doc);
      if (!this.destroyed) this.status.set('ready');
    } catch {
      if (!this.destroyed) this.status.set('failed');
    }
  }
}
