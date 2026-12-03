import { Component, inject, OnInit, NgZone, ChangeDetectorRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import { AuthService } from "../../services/auth";

@Component({
  selector: "app-login",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./login.html",
  styleUrl: "./login.css",
})
export class Login implements OnInit {
  private authService = inject(AuthService);
  private translate = inject(TranslateService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private ngZone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);

  email = "";
  password = "";
  showPassword = false;
  isSubmitting = false;
  errorMessage = "";
  registeredSuccess = false;
  passwordResetSuccess = false;

  forgotOpen = false;
  resetEmail = "";
  resetLoading = false;
  resetFeedback = "";

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get("registered") === "1") {
      this.registeredSuccess = true;
      this.email = qp.get("email") || "";
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {},
        replaceUrl: true,
      });
    }
    if (qp.get("reset") === "1") {
      this.passwordResetSuccess = true;
      if (qp.get("email")) {
        this.email = qp.get("email") || "";
      }
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {},
        replaceUrl: true,
      });
    }
  }

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get isDark(): boolean {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  toggleTheme(): void {
    const next = this.isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("nabta_sahara_theme", next); } catch {}
  }

  setLang(lang: "ar" | "fr" | "en"): void {
    this.translate.use(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("nabta_sahara_lang", lang); } catch {}
  }

  onSubmit(): void {
    this.errorMessage = "";
    this.registeredSuccess = false;
    this.passwordResetSuccess = false;
    const trimmedEmail = this.email.trim();
    if (!trimmedEmail || !this.password) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Veuillez saisir votre adresse e-mail et votre mot de passe."
          : this.currentLang === "en"
            ? "Please enter your email and password."
            : "يرجى إدخال البريد الإلكتروني وكلمة المرور.";
      this.cdr.detectChanges();
      return;
    }

    this.isSubmitting = true;
    this.cdr.detectChanges();

    this.authService.login({ email: trimmedEmail, password: this.password }).subscribe((res) => {
      this.ngZone.run(() => {
        this.isSubmitting = false;
        if (res.ok) {
          try {
            sessionStorage.setItem("nabta_sahara_show_welcome_tip", "1");
          } catch {}
          this.router.navigateByUrl("/");
        } else {
          const isServerDown = !res.status || res.status === 0 || res.status === 502 || res.status === 503 || res.status === 504;
          if (isServerDown) {
            this.errorMessage =
              this.currentLang === "fr"
                ? "Le serveur est temporairement indisponible (502/connexion). Veuillez réessayer dans un instant."
                : this.currentLang === "en"
                  ? "Server is temporarily unavailable (502/connection). Please try again shortly."
                  : "الخادم غير متاح حالياً أو قيد إعادة التشغيل (502). يرجى المحاولة بعد قليل.";
          } else {
            this.errorMessage =
              this.currentLang === "fr"
                ? "E-mail ou mot de passe incorrect."
                : this.currentLang === "en"
                  ? "Invalid email or password."
                  : "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
          }
        }
        this.cdr.markForCheck();
        this.cdr.detectChanges();
      });
    });
  }

  openForgotModal(): void {
    this.forgotOpen = true;
    this.resetEmail = this.email.trim();
    this.resetFeedback = "";
  }

  closeForgotModal(): void {
    this.forgotOpen = false;
    this.resetFeedback = "";
  }

  submitForgotPassword(): void {
    const targetEmail = this.resetEmail.trim();
    if (!targetEmail || this.resetLoading) return;

    this.resetLoading = true;
    this.resetFeedback = "";
    this.cdr.detectChanges();

    this.authService.requestPasswordReset(targetEmail).subscribe({
      next: () => {
        this.ngZone.run(() => {
          this.resetLoading = false;
          this.resetFeedback =
            this.currentLang === "fr"
              ? "Le lien de modification a été envoyé."
              : this.currentLang === "en"
                ? "The reset link has been sent."
                : "تم إرسال رابط التعديل.";
          this.cdr.detectChanges();
        });
      },
      error: () => {
        this.ngZone.run(() => {
          this.resetLoading = false;
          this.resetFeedback =
            this.currentLang === "fr"
              ? "Le lien de modification a été envoyé."
              : this.currentLang === "en"
                ? "The reset link has been sent."
                : "تم إرسال رابط التعديل.";
          this.cdr.detectChanges();
        });
      },
    });
  }

  goToResetPage(event?: Event): void {
    if (event) event.preventDefault();
    const target = (this.resetEmail || this.email || "").trim();
    this.router.navigate(["/reset-password"], {
      queryParams: target ? { email: target } : {},
    });
  }
}
