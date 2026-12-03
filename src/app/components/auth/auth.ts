import { Component, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import { AuthService } from "../../services/auth";

@Component({
  selector: "app-auth",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./auth.html",
  styleUrl: "./auth.css",
})
export class Auth {
  private authService = inject(AuthService);
  private translate = inject(TranslateService);
  private router = inject(Router);

  mode: "login" | "register" = "login";
  showPassword = false;
  isSubmitting = false;
  errorMessage = "";

  fullName = "";
  farmName = "";
  email = "";
  password = "";
  confirmPassword = "";

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get currentUser() {
    return this.authService.currentUser();
  }

  switchMode(nextMode: "login" | "register"): void {
    this.mode = nextMode;
    this.errorMessage = "";
  }

  onSubmit(): void {
    this.errorMessage = "";
    const trimmedEmail = this.email.trim();

    if (!trimmedEmail || !this.password) {
      this.errorMessage =
        this.currentLang === "fr"
          ? "Veuillez renseigner l'e-mail et le mot de passe."
          : this.currentLang === "en"
            ? "Please enter your email and password."
            : "يرجى إدخال البريد الإلكتروني وكلمة المرور.";
      return;
    }

    if (this.mode === "register") {
      if (!this.fullName.trim()) {
        this.errorMessage =
          this.currentLang === "fr"
            ? "Veuillez saisir votre nom complet."
            : this.currentLang === "en"
              ? "Please enter your full name."
              : "يرجى إدخال الاسم الكامل.";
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
    }

    this.isSubmitting = true;
    const action$ =
      this.mode === "login"
        ? this.authService.login({ email: trimmedEmail, password: this.password })
        : this.authService.register({
            fullName: this.fullName,
            email: trimmedEmail,
            password: this.password,
            farmName: this.farmName,
          });

    action$.subscribe((res) => {
      this.isSubmitting = false;
      if (res.ok) {
        this.router.navigateByUrl("/");
      } else {
        this.errorMessage =
          this.currentLang === "fr"
            ? "Échec de l'authentification."
            : this.currentLang === "en"
              ? "Authentication failed."
              : "تعذر إتمام العملية، يرجى التحقق من البيانات.";
      }
    });
  }

  signOut(): void {
    this.authService.logout();
  }
}
