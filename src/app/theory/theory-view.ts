import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';

const assets = ['theory-core.js', 'questions.js', 'theory-trainer.js'];
let loading: Promise<void> | undefined;

function loadTheory(doc: Document): Promise<void> {
  if (doc.defaultView?.customElements.get('bzf-theory-trainer')) return Promise.resolve();
  const base = new URL('theorie/', doc.baseURI);
  loading ??= (async () => {
    for (const asset of assets) {
      const url = new URL(asset, base).href;
      const scripts = Array.from(doc.scripts);
      if (scripts.some((script) => script.src === url && script.dataset['theoryLoaded'] === 'true')) {
        continue;
      }
      await new Promise<void>((resolve, reject) => {
        const script = doc.createElement('script');
        script.src = url;
        script.onload = () => {
          script.dataset['theoryLoaded'] = 'true';
          resolve();
        };
        script.onerror = () => {
          script.remove();
          reject(new Error(`Theorie-Datei fehlt: ${asset}`));
        };
        doc.head.append(script);
      });
    }
    if (!doc.defaultView?.customElements.get('bzf-theory-trainer')) {
      // Remove incomplete loads so that the explicit retry can reload the assets.
      for (const script of Array.from(doc.scripts)) {
        if (script.dataset['theoryLoaded'] && script.src.startsWith(base.href)) script.remove();
      }
      throw new Error('Theorie konnte nicht initialisiert werden.');
    }
  })().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

@Component({
  selector: 'app-theory-view',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status() === 'ready') {
      <bzf-theory-trainer autofocus-on-mount></bzf-theory-trainer>
    } @else if (status() === 'failed') {
      <p role="alert">Der Theorietrainer konnte nicht geladen werden.</p>
      <button type="button" (click)="open()">Erneut laden</button>
    } @else {
      <p role="status">Theorietrainer wird geladen …</p>
    }
  `,
  styles: `:host{display:block} button{font:inherit;color:inherit;background:#223853;border:1px solid #4b6586;border-radius:.5rem;padding:.48rem .75rem} button:focus-visible{outline:2px solid #a5d8ff}`,
})
export class TheoryView {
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
      await loadTheory(this.doc);
      if (!this.destroyed) this.status.set('ready');
    } catch {
      if (!this.destroyed) this.status.set('failed');
    }
  }
}
