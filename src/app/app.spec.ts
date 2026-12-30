import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('BZF-Trainer EDDK');
  });
  it('opens the separate theory view and returns to the start', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const theory = Array.from(host.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Theorie');
    expect(theory).toBeDefined();
    theory?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-theory-view')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.brand-home')?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-theory-view')).toBeNull();
    expect(host.querySelector('#start-title')).not.toBeNull();
  });
});
