import { Injectable, inject, signal, computed } from "@angular/core";
import { HttpClient, HttpErrorResponse, HttpHeaders } from "@angular/common/http";
import { Observable, of, catchError, map, timeout } from "rxjs";
import { AuthUser, LoginPayload, RegisterPayload } from "../models/auth.model";

const STORAGE_KEY = "nabta_sahara_auth_user";
const PROFILE_OVERRIDES_KEY = "nabta_sahara_profile_overrides";

interface ProfileOverride {
  fullName?: string;
  farmName?: string;
}

@Injectable({ providedIn: "root" })
export class AuthService {
  private http = inject(HttpClient);
  private currentUserSignal = signal<AuthUser | null>(this.readStoredUser());

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => !!this.currentUserSignal());

  login(payload: LoginPayload): Observable<{ ok: boolean; status?: number }> {
    const email = payload.email.trim().toLowerCase();
    const password = payload.password;
    if (!email || !password) return of({ ok: false });

    return this.http.post<AuthUser>("/api/auth/login", { email, password }).pipe(
      timeout(8000),
      map((res) => {
        const baseUser: AuthUser = {
          id: res.id,
          fullName: res.fullName || email.split("@")[0] || "Farmer",
          email: res.email || email,
          farmName: res.farmName || "",
          role: res.role || "FARMER",
          token: res.token,
        };
        this.persistUser(this.applyOverride(baseUser));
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

  updateProfile(changes: { fullName: string; farmName?: string }): AuthUser | null {
    const current = this.currentUserSignal();
    if (!current) return null;

    const nextFullName = changes.fullName.trim() || current.fullName;
    const nextFarmName = (changes.farmName ?? current.farmName ?? "").trim();

    this.saveOverride(current.email, { fullName: nextFullName, farmName: nextFarmName });

    const updatedUser: AuthUser = {
      ...current,
      fullName: nextFullName,
      farmName: nextFarmName,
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
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    this.currentUserSignal.set(null);
  }

  private persistUser(user: AuthUser): void {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(user)); } catch {}
    this.currentUserSignal.set(user);
  }

  private readStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      if (!parsed || !parsed.email) return null;
      return this.applyOverride(parsed);
    } catch {
      return null;
    }
  }

  private readOverrides(): Record<string, ProfileOverride> {
    try {
      const raw = localStorage.getItem(PROFILE_OVERRIDES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  private saveOverride(email: string, data: ProfileOverride): void {
    if (!email) return;
    try {
      const all = this.readOverrides();
      const key = email.trim().toLowerCase();
      all[key] = { ...(all[key] || {}), ...data };
      localStorage.setItem(PROFILE_OVERRIDES_KEY, JSON.stringify(all));
    } catch {}
  }

  private applyOverride(user: AuthUser): AuthUser {
    const all = this.readOverrides();
    const key = (user.email || "").trim().toLowerCase();
    const ov = all[key];
    if (!ov) return user;
    return {
      ...user,
      fullName: ov.fullName?.trim() || user.fullName,
      farmName: ov.farmName !== undefined ? ov.farmName.trim() : user.farmName,
    };
  }
}