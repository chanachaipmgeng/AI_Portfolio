import { Component, input, output, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-admin-media-row',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './admin-media-row.component.html',
  styleUrl: './admin-media-row.component.scss',
})
export class AdminMediaRowComponent {
  readonly locale = inject(LocaleService);

  /** Parent FormGroup for one evidence or gallery item. */
  readonly group = input.required<FormGroup>();
  readonly mode = input<'evidence' | 'gallery'>('gallery');
  readonly index = input.required<number>();
  readonly canMoveUp = input(false);
  readonly canMoveDown = input(false);
  readonly showPreview = input(false);

  readonly moveUp = output<void>();
  readonly moveDown = output<void>();
  readonly remove = output<void>();
  readonly upload = output<Event>();

  onFile(event: Event): void {
    this.upload.emit(event);
  }
}
