import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, firstValueFrom, of, retry, switchMap, throwError, timer } from 'rxjs';
import { SignInRequest, SignUpRequest, ExpiryResponse, SignUpResponse, CurrentUserResponse } from '../models/auth.model';
import { environment } from '../../../environments/environment';

/** Beyond this delay the backend is considered asleep (Render free tier) and the UI says so. */
export const WAKE_NOTICE_DELAY_MS = 2_500;
export const WAKE_RETRY_DELAY_MS = 3_000;
/** A cold start takes about 4 minutes, so keep trying a little longer than that. */
export const WAKE_MAX_WAIT_MS = 6 * 60_000;

export type ServerState = 'ready' | 'waking' | 'unreachable';

/** Network failure or gateway error: the backend itself never answered. */
function isServerUnavailable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status);
}

// Session is an HttpOnly cookie set by the backend (see ADR-002) — the token
// itself is never readable from JS. Auth state is derived by asking the
// backend who's logged in (`/me`), not by decoding a token client-side.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = `${environment.apiUrl}/api/v1/auth`;

  // undefined = not checked yet, null = confirmed anonymous
  private readonly _currentUser = signal<CurrentUserResponse | null | undefined>(undefined);
  private authCheck$: Promise<boolean> | null = null;

  private readonly _serverState = signal<ServerState>('ready');
  readonly serverState = this._serverState.asReadonly();

  readonly isAuthenticated = computed(() => !!this._currentUser());
  /** True once the backend has confirmed that nobody is logged in. */
  readonly isAnonymous = computed(() => this._currentUser() === null);

  readonly currentUserName = computed(() => {
    const email = this._currentUser()?.email ?? '';
    if (!email) return '';
    const namePart = email.split('@')[0].split('.')[0];
    return namePart.charAt(0).toUpperCase() + namePart.slice(1);
  });

  signUp(request: SignUpRequest): Observable<SignUpResponse> {
    return this.http.post<SignUpResponse>(`${this.apiUrl}/sign-up`, request);
  }

  signIn(request: SignInRequest): Observable<ExpiryResponse> {
    this.authCheck$ = null;
    return this.http.post<ExpiryResponse>(`${this.apiUrl}/sign-in`, request);
  }

  /** Restarts the check after the backend was reported unreachable. */
  retryServer(): Promise<boolean> {
    this._serverState.set('waking');
    return this.ensureAuthChecked();
  }

  signOut(): void {
    this.http.post(`${this.apiUrl}/sign-out`, {}).subscribe({
      complete: () => this.finishSignOut(),
      error: () => this.finishSignOut()
    });
  }

  /**
   * Resolves once whether the user is logged in, caching the result so `/me` is called at most once.
   * While the backend is asleep it keeps retrying; if it never answers, the next call starts over.
   */
  ensureAuthChecked(): Promise<boolean> {
    if (!this.authCheck$) {
      this.authCheck$ = this.checkAuth();
    }
    return this.authCheck$;
  }

  private async checkAuth(): Promise<boolean> {
    const notice = setTimeout(() => this._serverState.set('waking'), WAKE_NOTICE_DELAY_MS);
    try {
      const user = await firstValueFrom(
        this.meOnceAwake().pipe(
          catchError(error => isServerUnavailable(error)
            ? throwError(() => error)
            : this.http.post(`${this.apiUrl}/refresh`, {}).pipe(
                switchMap(() => this.me()),
                catchError(() => of(null))
              )
          )
        )
      );
      this._currentUser.set(user);
      this._serverState.set('ready');
      return user !== null;
    } catch {
      this.authCheck$ = null;
      this._serverState.set('unreachable');
      return false;
    } finally {
      clearTimeout(notice);
    }
  }

  private meOnceAwake(): Observable<CurrentUserResponse> {
    const deadline = Date.now() + WAKE_MAX_WAIT_MS;
    return this.me().pipe(
      retry({
        delay: error => isServerUnavailable(error) && Date.now() < deadline
          ? timer(WAKE_RETRY_DELAY_MS)
          : throwError(() => error)
      })
    );
  }

  private me(): Observable<CurrentUserResponse> {
    return this.http.get<CurrentUserResponse>(`${this.apiUrl}/me`);
  }

  private finishSignOut(): void {
    this.authCheck$ = null;
    this._currentUser.set(null);
    this.router.navigate(['/auth/sign-in']);
  }
}
