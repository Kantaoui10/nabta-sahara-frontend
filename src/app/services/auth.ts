import { Injectable, inject, signal, computed } from "@angular/core";
import { HttpClient, HttpErrorResponse, HttpHeaders } from "@angular/common/http";
import { Observable, Subject, of, catchError, map, timeout } from "rxjs";
import { AuthUser, LoginPayload, RegisterPayload } from "../models/auth.model";

const STORAGE_KEY = "nabta_sahara_auth_user";

// Legacy key from when the profile lived only in the browser.
// The server is now the source of truth, so the key is removed on startup.
const LEGACY_PROFILE_OVERRIDES_KEY = "nabta_sahara_profile_overrides";

@Injectable({ providedIn: "root" })
export class AuthService {
  private http = inject(HttpClient);
  private currentUserSignal = signal<AuthUser | null>(this.readStoredUser());
  private readonly sessionChangedSubject = new Subject<void>();

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => !!this.currentUserSignal());

  /**
   * Emits whenever the active user changes: logout, expired session,
   * or login as a different user. Every per-user cache must reset on it.
   */
  readonly sessionChanged$ = this.sessionChangedSubject.asObservable();

  constructor() {
    try { localStorage.removeItem(LEGACY_PROFILE_OVERRIDES_KEY); } catch {}
  }

  login(payload: LoginPayload): Observable<{ ok: boolean; status?: number }> {
    const email = payload.email.trim().toLowerCase();
    const password = payload.password;
    if (!email || !password) return of({ ok: false });

    return this.http.post<AuthUser>("/api/auth/login", { email, password }).pipe(
      timeout(8000),
      map((res) => {
        const user: AuthUser = {
          id: res.id,
          fullName: res.fullName || email.split("@")[0] || "Farmer",
          email: res.email || email,
          farmName: res.farmName || "",
          role: res.role || "FARMER",
          token: res.token,
        };
        this.persistUser(user);
        return { ok: true, status: 200 };
      }),
      catchError((err: HttpErrorResponse) => of({ ok: false, status: err.status ?? 0 })),
    );
  }

  register(payload: RegisterPayload): Observable<{ ok: boolean; status?: number }> {
    const fullName = payload.fullName.trim();
    const email = payload.email.trim().toLowerCase();
    const password = payload.password;
    const farmName = payload.farmName?.trim() || "";
    if (!fullName || !email || !password) return of({ ok: false });

    return this.http.post<AuthUser>("/api/auth/register", { fullName, email, password, farmName }).pipe(
      timeout(8000),
      map(() => ({ ok: true })),
      catchError((err: HttpErrorResponse) => of({ ok: false, status: err.status ?? 0 })),
    );
  }

  /**
   * Updates the locally cached user after the server has confirmed a profile change.
   * Does not call the server itself.
   */
  updateProfile(changes: { fullName: string; farmName?: string }): AuthUser | null {
    const current = this.currentUserSignal();
    if (!current) return null;

    const updatedUser: AuthUser = {
      ...current,
      fullName: changes.fullName.trim() || current.fullName,
      farmName: (changes.farmName ?? current.farmName ?? "").trim(),
    };

    this.persistUser(updatedUser);
    return updatedUser;
  }

  requestPasswordReset(email: string): Observable<{ ok: boolean; mode: "backend" | "local" }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return of({ ok: false, mode: "local" });

    return this.http.post("/api/auth/forgot-password", { email: cleanEmail }).pipe(
      timeout(5000),
      map(() => ({ ok: true, mode: "backend" as const })),
      catchError(() => of({ ok: true, mode: "local" as const })),
    );
  }

  /**
   * Revokes the session on the server (best effort), then clears it locally.
   * The local session is cleared immediately even if the server is unreachable.
   */
  logout(): void {
    const token = this.currentUserSignal()?.token;

    if (token) {
      this.http
        .post("/api/auth/logout", null, {
          headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
        })
        .pipe(
          timeout(5000),
          catchError(() => of(null)),
        )
        .subscribe();
    }

    this.clearSession();
  }

  /**
   * Clears the local session only (no server call).
   * Used by the HTTP interceptor on 401 and after a password reset.
   */
  clearSession(): void {
    const hadUser = this.currentUserSignal() !== null;

    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    this.currentUserSignal.set(null);

    if (hadUser) {
      this.sessionChangedSubject.next();
    }
  }

  private persistUser(user: AuthUser): void {
    const previousUserId = this.currentUserSignal()?.id;

    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(user)); } catch {}
    this.currentUserSignal.set(user);

    // A profile edit keeps the same id and must not wipe the caches.
    if (previousUserId !== user.id) {
      this.sessionChangedSubject.next();
    }
  }

  private readStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      if (!parsed || !parsed.email) return null;
      return parsed;
    } catch {
      return null;
    }
  }
}