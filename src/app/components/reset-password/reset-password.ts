import { Component, OnInit, inject, NgZone, ChangeDetectorRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient } from "@angular/common/http";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import { AuthService } from "../../services/auth";

@Component({
  selector: "app-reset-password",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="rp-page" [attr.dir]="isRtl ? 'rtl' : 'ltr'" [class.rp-dark]="isDark">
      <div class="rp-card">
        <div class="rp-top-bar">
          <div class="rp-lang-switch">
            <button type="button" [class.active]="currentLang === 'ar'" (click)="setLang('ar')">العربية</button>
            <button type="button" [class.active]="currentLang === 'fr'" (click)="setLang('fr')">Français</button>
            <button type="button" [class.active]="currentLang === 'en'" (click)="setLang('en')">English</button>
          </div>
          <button type="button" class="rp-theme-btn" (click)="toggleTheme()">
            {{ isDark ? (currentLang === 'fr' ? 'Clair' : currentLang === 'en' ? 'Light' : 'فاتح') : (currentLang === 'fr' ? 'Sombre' : currentLang === 'en' ? 'Dark' : 'داكن') }}
          </button>
        </div>

        @if (!token) {
          <h2 class="rp-title">
            {{
              currentLang === 'fr'
                ? 'Lien invalide'
                : currentLang === 'en'
                  ? 'Invalid link'
                  : 'رابط غير صالح'
            }}
          </h2>

          <p class="rp-note">
            {{
              currentLang === 'fr'
                ? 'Ce lien est incomplet ou expiré. Demandez un nouveau lien depuis la page de connexion via « Mot de passe oublié ? ».'
                : currentLang === 'en'
                  ? 'This link is incomplete or has expired. Request a new one from the login page via "Forgot password?".'
                  : 'هذا الرابط غير مكتمل أو منتهي الصلاحية. اطلب رابطاً جديداً من صفحة تسجيل الدخول عبر «نسيت كلمة السر؟».'
            }}
          </p>
        } @else {
          <h2 class="rp-title">
            {{
              currentLang === 'fr'
                ? 'Nouveau mot de passe'
                : currentLang === 'en'
                  ? 'Set New Password'
                  : 'تعيين كلمة السر الجديدة'
            }}
          </h2>

          <label class="rp-field">
            <span>{{ currentLang === 'fr' ? 'Adresse e-mail' : currentLang === 'en' ? 'Email' : 'البريد الإلكتروني' }}</span>
            <input
              type="email"
              [(ngModel)]="email"
              [readonly]="!!emailFromLink"
              [placeholder]="currentLang === 'fr' ? 'Votre e-mail' : currentLang === 'en' ? 'Your email' : 'بريدك الإلكتروني'"
            />
          </label>

          <label class="rp-field">
            <span>{{ currentLang === 'fr' ? 'Nouveau mot de passe' : currentLang === 'en' ? 'New Password' : 'كلمة السر الجديدة' }}</span>
            <div class="rp-input-wrap">
              <input
                [type]="showNewPassword ? 'text' : 'password'"
                [(ngModel)]="newPassword"
                [placeholder]="currentLang === 'fr' ? 'Minimum 6 caractères' : currentLang === 'en' ? 'At least 6 characters' : '6 أحرف على الأقل'"
              />
              <button type="button" class="rp-eye-btn" (click)="showNewPassword = !showNewPassword">
                {{
                  showNewPassword
                    ? (currentLang === 'fr' ? 'Masquer' : currentLang === 'en' ? 'Hide' : 'إخفاء')
                    : (currentLang === 'fr' ? 'Afficher' : currentLang === 'en' ? 'Show' : 'إظهار')
                }}
              </button>
            </div>
          </label>

          <label class="rp-field">
            <span>{{ currentLang === 'fr' ? 'Confirmer le mot de passe' : currentLang === 'en' ? 'Confirm Password' : 'تأكيد كلمة السر' }}</span>
            <div class="rp-input-wrap">
              <input
                [type]="showConfirmPassword ? 'text' : 'password'"
                [(ngModel)]="confirmPassword"
                [placeholder]="currentLang === 'fr' ? 'Répétez le mot de passe' : currentLang === 'en' ? 'Repeat password' : 'أعد إدخال كلمة السر'"
              />
              <button type="button" class="rp-eye-btn" (click)="showConfirmPassword = !showConfirmPassword">
                {{
                  showConfirmPassword
                    ? (currentLang === 'fr' ? 'Masquer' : currentLang === 'en' ? 'Hide' : 'إخفاء')
                    : (currentLang === 'fr' ? 'Afficher' : currentLang === 'en' ? 'Show' : 'إظهار')
                }}
              </button>
            </div>
          </label>

          <button
            type="button"
            class="rp-submit-btn"
            (click)="saveNewPassword()"
            [disabled]="loading"
          >
            {{
              loading
                ? (currentLang === 'fr' ? 'Enregistrement...' : currentLang === 'en' ? 'Saving...' : 'جاري الحفظ...')
                : (currentLang === 'fr' ? 'Enregistrer le mot de passe' : currentLang === 'en' ? 'Save Password' : 'حفظ كلمة السر')
            }}
          </button>
        }

        @if (message) {
          <p class="rp-msg" [class.rp-err]="isError">{{ message }}</p>
        }

        <a routerLink="/login" class="rp-back-link">
          {{
            currentLang === 'fr'
              ? 'Retour à la page de connexion'
              : currentLang === 'en'
                ? 'Back to login page'
                : 'العودة إلى صفحة تسجيل الدخول'
          }}
        </a>
      </div>
    </div>
  `,
  styles: [`
    .rp-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #f2f7f4;
      color: #142b1e;
    }
    .rp-page.rp-dark {
      background: #0d1912;
      color: #e9f6ee;
    }
    .rp-card {
      width: 100%;
      max-width: 440px;
      background: #ffffff;
      border: 1px solid rgba(36, 107, 67, 0.16);
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 14px 34px rgba(15, 35, 24, 0.08);
      display: grid;
      gap: 14px;
    }
    .rp-dark .rp-card {
      background: #14251b;
      border-color: rgba(126, 224, 163, 0.22);
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
    }
    .rp-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .rp-lang-switch {
      display: inline-flex;
      gap: 6px;
    }
    .rp-lang-switch button,
    .rp-theme-btn {
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid rgba(36, 107, 67, 0.25);
      background: transparent;
      color: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .rp-lang-switch button.active {
      background: #246b43;
      color: #ffffff;
      border-color: #246b43;
    }
    .rp-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
    }
    .rp-note {
      margin: 0;
      font-size: 13.5px;
      line-height: 1.7;
    }
    .rp-field {
      display: grid;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
    }
    .rp-field input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #142b1e;
      font-size: 13.5px;
    }
    .rp-dark .rp-field input {
      background: #0d1912;
      color: #e9f6ee;
      border-color: rgba(126, 224, 163, 0.25);
    }
    .rp-input-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .rp-input-wrap input {
      flex: 1 1 auto;
    }
    .rp-eye-btn {
      flex: 0 0 auto;
      padding: 9px 11px;
      border-radius: 10px;
      border: 1px solid rgba(36, 107, 67, 0.25);
      background: rgba(36, 107, 67, 0.08);
      color: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .rp-submit-btn {
      width: 100%;
      background: #246b43;
      color: #ffffff;
      border: none;
      border-radius: 10px;
      padding: 11px 14px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .rp-submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .rp-msg {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: #1b5e20;
    }
    .rp-dark .rp-msg {
      color: #7ee0a3;
    }
    .rp-msg.rp-err {
      color: #c62828;
    }
    .rp-dark .rp-msg.rp-err {
      color: #ff8a80;
    }
    .rp-back-link {
      text-align: center;
      font-size: 13px;
      font-weight: 700;
      color: #246b43;
      text-decoration: none;
    }
    .rp-dark .rp-back-link {
      color: #7ee0a3;
    }
  `],
})
export class ResetPassword implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private translate = inject(TranslateService);
  private authService = inject(AuthService);
  private ngZone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);

  email = "";
  emailFromLink = false;
  token = "";
  newPassword = "";
  confirmPassword = "";
  showNewPassword = false;
  showConfirmPassword = false;
  loading = false;
  message = "";
  isError = false;

  get currentLang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get isRtl(): boolean {
    return this.currentLang === "ar";
  }

  get isDark(): boolean {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    this.email = (qp.get("email") || "").trim();
    this.emailFromLink = !!this.email;
    this.token = (qp.get("token") || "").trim();

    const savedLang = localStorage.getItem("nabta_sahara_lang");
    if (savedLang && ["ar", "fr", "en"].includes(savedLang)) {
      this.setLang(savedLang as "ar" | "fr" | "en");
    }
  }

  setLang(lang: "ar" | "fr" | "en"): void {
    this.translate.use(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem("nabta_sahara_lang", lang); } catch {}
  }

  toggleTheme(): void {
    const next = this.isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("nabta_sahara_theme", next); } catch {}
  }

  saveNewPassword(): void {
    const cleanEmail = this.email.trim();
    const cleanPass = this.newPassword;
    const cleanConfirm = this.confirmPassword;

    if (!this.token) {
      this.isError = true;
      this.message = this.invalidLinkMessage();
      return;
    }

    if (!cleanEmail || cleanPass.length < 6) {
      this.isError = true;
      this.message =
        this.currentLang === "fr"
          ? "Saisissez un e-mail valide et un mot de passe (6 caractères min.)."
          : this.currentLang === "en"
            ? "Enter a valid email and password (min. 6 characters)."
            : "أدخل بريداً صحيحاً وكلمة سر جديدة (6 أحرف على الأقل).";
      return;
    }

    if (cleanPass !== cleanConfirm) {
      this.isError = true;
      this.message =
        this.currentLang === "fr"
          ? "La confirmation du mot de passe ne correspond pas."
          : this.currentLang === "en"
            ? "Password confirmation does not match."
            : "تأكيد كلمة السر غير متطابق مع كلمة السر الجديدة.";
      return;
    }

    this.loading = true;
    this.message = "";
    this.isError = false;
    this.cdr.detectChanges();

    this.http
      .post("http://localhost:8080/api/auth/reset-password", {
        email: cleanEmail,
        newPassword: cleanPass,
        token: this.token,
      })
      .subscribe({
        next: () => {
          this.ngZone.run(() => {
            // The server revoked every session of this user; drop any local one too.
            this.authService.clearSession();
            this.loading = false;
            this.isError = false;
            this.message =
              this.currentLang === "fr"
                ? "Mot de passe enregistré. Redirection..."
                : this.currentLang === "en"
                  ? "Password saved. Redirecting..."
                  : "تم حفظ كلمة السر الجديدة. جاري التحويل لصفحة الدخول...";
            this.cdr.detectChanges();
            setTimeout(() => {
              this.router.navigate(["/login"], {
                queryParams: { reset: "1", email: cleanEmail },
              });
            }, 900);
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.loading = false;
            this.isError = true;
            this.message =
              err?.status === 400
                ? this.invalidLinkMessage()
                : this.currentLang === "fr"
                  ? "Échec de la mise à jour du mot de passe."
                  : this.currentLang === "en"
                    ? "Failed to update password."
                    : "تعذر حفظ كلمة السر الجديدة.";
            this.cdr.detectChanges();
          });
        },
      });
  }

  private invalidLinkMessage(): string {
    return this.currentLang === "fr"
      ? "Le lien de réinitialisation est invalide ou expiré (30 minutes). Demandez-en un nouveau."
      : this.currentLang === "en"
        ? "The reset link is invalid or has expired (30 minutes). Please request a new one."
        : "رابط إعادة التعيين غير صالح أو انتهت صلاحيته (30 دقيقة). اطلب رابطاً جديداً.";
  }
}