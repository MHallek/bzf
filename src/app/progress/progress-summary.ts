import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ProgressMetrics } from './progress-metrics';

@Component({
  selector: 'app-progress-summary',
  standalone: true,
  templateUrl: './progress-summary.html',
  styleUrl: './progress-summary.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressSummary {
  readonly metrics = input.required<ProgressMetrics>();
  readonly personal = input(true);
  readonly formats = [{ id: 'arrival', label: 'Anflug' }, { id: 'departure', label: 'Abflug' }] as const;
  readonly number = new Intl.NumberFormat('de-DE');
}
