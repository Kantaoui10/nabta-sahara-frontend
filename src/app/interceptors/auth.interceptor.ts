import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, throwError } from "rxjs";
import { AuthService } from "../services/auth";

const AUTH_STORAGE_KEY = "nabta_sahara_auth_user";

// 401 from these endpoints is an expected business response, not an expired session.
const AUTH_ENDPOINTS_WITHOUT_REDIRECT = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  let headers = req.headers;

  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const user = JSON.parse(raw);
      if (user?.id != null && !headers.has("X-User-Id")) {
        headers = headers.set("X-User-Id", String(user.id));
      }
      if (user?.token && !headers.has("Authorization")) {
        headers = headers.set("Authorization", `Bearer ${user.token}`);
      }
    }
  } catch {
    // ignore malformed storage
  }

  return next(req.clone({ headers })).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthEndpoint = AUTH_ENDPOINTS_WITHOUT_REDIRECT.some((path) =>
        req.url.includes(path),
      );

      if (err.status === 401 && !isAuthEndpoint) {
        // Clear both localStorage AND the in-memory signal; otherwise guestGuard
        // sends the user back to "/" and the app loops between "/" and "/login".
        authService.clearSession();

        if (!router.url.startsWith("/login")) {
          router.navigate(["/login"]);
        }
      }

      return throwError(() => err);
    }),
  );
};