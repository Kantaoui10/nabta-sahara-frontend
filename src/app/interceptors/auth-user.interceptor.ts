import { HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { AuthService } from "../services/auth";

export const authUserInterceptor: HttpInterceptorFn = (req, next) => {
  const user = inject(AuthService).currentUser();
  if (user?.id && req.url.startsWith("/api/")) {
    req = req.clone({
      setHeaders: { "X-User-Id": String(user.id) },
    });
  }
  return next(req);
};
