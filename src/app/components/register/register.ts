import { Component, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import { AuthService } from "../../services/auth";

@Component({
  selector: "app-register",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./register.html",
  styleUrl: "./register.css",
})
export class Register {
  private authService = inject(AuthService);
  private translate = inject(TranslateService);
  private router = inject(Router);

  fullName = "";
  farmName = "";
  email = "";
  password = "";
  confirmPassword = "";
  showPassword = false;
  isSubmitting = false;
  errorMessage = "";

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
    const trimmedEmail = this.email.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!this.fullName.trim() || !trimmedEmail || !this.password) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Veuillez remplir tous les champs obligatoires."
          : this.currentLang === "en"
            ? "Please fill in all required fields."
            : "يرجى تعبئة جميع الحقول المطلوبة.";
      return;
    }
    if (!emailPattern.test(trimmedEmail)) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Veuillez saisir une adresse e-mail valide (ex: ahmad@example.com)."
          : this.currentLang === "en"
            ? "Please enter a valid email address (e.g. ahmad@example.com)."
            : "يرجى إدخال بريد إلكتروني صحيح (مثال: ahmad@example.com).";
      return;
    }
    if (this.password.length < 6) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Le mot de passe doit contenir au moins 6 caractères."
          : this.currentLang === "en"
            ? "Password must be at least 6 characters."
            : "يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.";
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Les mots de passe ne correspondent pas."
          : this.currentLang === "en"
            ? "Passwords do not match."
            : "كلمتا المرور غير متطابقتين.";
      return;
    }

    this.isSubmitting = true;
    this.authService
      .register({
        fullName: this.fullName,
        email: trimmedEmail,
        password: this.password,
        farmName: this.farmName,
      })
      .subscribe((res) => {
        this.isSubmitting = false;
        if (res.ok) {
          this.router.navigate(["/login"], { queryParams: { registered: "1", email: trimmedEmail } });
        } else {
          this.errorMessage =
            res.status === 409
              ? (this.currentLang === "fr"
                  ? "Cette adresse e-mail est déjà utilisée."
                  : this.currentLang === "en"
                    ? "This email is already registered."
                    : "هذا البريد الإلكتروني مسجل مسبقاً.")
              : res.status === 400
                ? (this.currentLang === "fr"
                    ? "Données invalides (vérifiez l'e-mail et le mot de passe)."
                    : this.currentLang === "en"
                      ? "Invalid input (check email and password)."
                      : "بيانات غير صالحة، تأكد من صيغة البريد الإلكتروني وطول كلمة المرور.")
                : (this.currentLang === "fr"
                    ? "Impossible de créer le compte."
                    : this.currentLang === "en"
                      ? "Could not create account."
                      : "تعذر إنشاء الحساب، تأكد من تشغيل السيرفر.");
        }
      });
  }
}
