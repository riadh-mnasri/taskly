import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../../core/auth/auth.service';

const TEXTS = {
  fr: {
    wakingTitle: 'Le serveur se réveille…',
    wakingBody: 'Cela peut prendre jusqu’à 4 minutes. La page se débloquera toute seule.',
    downTitle: 'Le serveur ne répond pas',
    downBody: 'Vérifie ta connexion, puis réessaie.',
    retry: 'Réessayer'
  },
  en: {
    wakingTitle: 'The server is waking up…',
    wakingBody: 'This can take up to 4 minutes. The page will unlock by itself.',
    downTitle: 'The server is not responding',
    downBody: 'Check your connection, then try again.',
    retry: 'Try again'
  }
};

@Component({
  selector: 'app-server-wake-banner',
  standalone: true,
  imports: [MatIconModule, MatProgressSpinnerModule],
  template: `
    <div role="status">
      @if (state() === 'waking') {
        <div class="flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl text-sm mb-4">
          <mat-spinner diameter="24" class="shrink-0" aria-hidden="true"></mat-spinner>
          <div>
            <div class="font-semibold">{{ texts().wakingTitle }}</div>
            <div>{{ texts().wakingBody }}</div>
          </div>
        </div>
      } @else if (state() === 'unreachable') {
        <div class="flex items-center gap-3 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm mb-4">
          <mat-icon class="shrink-0" aria-hidden="true">cloud_off</mat-icon>
          <div>
            <div class="font-semibold">{{ texts().downTitle }}</div>
            <div>{{ texts().downBody }}</div>
            <button type="button" (click)="authService.retryServer()"
                    class="font-semibold underline" style="min-height:44px;">{{ texts().retry }}</button>
          </div>
        </div>
      }
    </div>
  `
})
export class ServerWakeBannerComponent {
  readonly lang = input<'fr' | 'en'>('fr');
  protected readonly authService = inject(AuthService);
  protected readonly state = this.authService.serverState;
  protected readonly texts = computed(() => TEXTS[this.lang()]);
}
