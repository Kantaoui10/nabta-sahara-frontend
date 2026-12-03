import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, throwError } from "rxjs";

const AUTH_STORAGE_KEY = "nabta_sahara_auth_user";

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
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
      if (err.status === 401 && !req.url.includes("/api/auth/login")) {
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        router.navigate(["/login"]);
      }
      return throwError(() => err);
    })
  );
};
