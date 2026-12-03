import { Component, OnInit, OnDestroy, HostListener, inject, ChangeDetectorRef } from "@angular/core";
import { Router, NavigationEnd, RouterOutlet, RouterLink, RouterLinkActive } from "@angular/router";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { Subscription, filter } from "rxjs";
import { AuthService } from "./services/auth";
import { Chatbot } from "./components/chatbot/chatbot";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, Chatbot],
  templateUrl: "./app.html",
  styleUrl: "./app.css",
})
export class App implements OnInit, OnDestroy {
  private translate = inject(TranslateService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private langSub?: Subscription;
  private navSub?: Subscription;
  private tipTimer?: ReturnType<typeof setTimeout>;

  private readonly themeStorageKey = "nabta_sahara_theme";
  private readonly langStorageKey = "nabta_sahara_lang";

  currentLang = "ar";
  isSidebarCollapsed = false;
  isDarkMode = false;
  showWaterTipPopup = false;
  waterTipIndex = 0;

  private readonly waterTips = [
    {
      ar: "الري في الصباح الباكر أو بعد الغروب يقلل التبخر في المناخ الصحراوي بنسبة تصل إلى 35%.",
      fr: "Irriguer tôt le matin ou après le coucher du soleil réduit l'évaporation jusqu'à 35 %.",
      en: "Irrigating early morning or after sunset cuts evaporation losses by up to 35%.",
    },
    {
      ar: "افحص رطوبة التربة على عمق 15 سم قبل تشغيل الري لتفادي الهدر وحماية الجذور.",
      fr: "Vérifiez l'humidité du sol à 15 cm de profondeur avant d'arroser pour éviter le gaspillage.",
      en: "Check soil moisture at 15 cm depth before watering to prevent waste and protect roots.",
    },
    {
      ar: "الري بالتنقيط المنتظم يرفع كفاءة استهلاك المياه ويحافظ على استقرار نمو المحاصيل.",
      fr: "Le goutte-à-goutte régulier améliore l'efficacité hydrique et stabilise la croissance des cultures.",
      en: "Scheduled drip irrigation boosts water efficiency and keeps crop growth steady.",
    },
  ];

  ngOnInit(): void {
    this.translate.addLangs(["ar", "fr", "en"]);
    this.translate.setFallbackLang("ar");

    let savedLang = "";
    try {
      savedLang = localStorage.getItem(this.langStorageKey) || "";
    } catch {}

    const initialLang = ["ar", "fr", "en"].includes(savedLang)
      ? savedLang
      : (this.translate.currentLang() || document.documentElement.lang || "ar");

    this.applyLanguage(initialLang, true);
    this.initTheme();
    this.checkWelcomeTipTrigger();

    this.langSub = this.translate.onLangChange.subscribe((event) => {
      const next = ["ar", "fr", "en"].includes(event.lang) ? event.lang : "ar";
      if (this.currentLang !== next || document.documentElement.dir !== (next === "ar" ? "rtl" : "ltr")) {
        this.applyLanguage(next, false);
        this.cdr.detectChanges();
      }
    });

    this.navSub = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.checkWelcomeTipTrigger();
      });
  }

  ngOnDestroy(): void {
    this.langSub?.unsubscribe();
    this.navSub?.unsubscribe();
    if (this.tipTimer) clearTimeout(this.tipTimer);
  }

  private checkWelcomeTipTrigger(): void {
    if (this.isAuthPage) {
      this.showWaterTipPopup = false;
      return;
    }
    let shouldShow = false;
    try {
      shouldShow = sessionStorage.getItem("nabta_sahara_show_welcome_tip") === "1";
      if (shouldShow) {
        sessionStorage.removeItem("nabta_sahara_show_welcome_tip");
      }
    } catch {}

    if (shouldShow) {
      this.waterTipIndex = Math.floor(Math.random() * this.waterTips.length);
      this.showWaterTipPopup = true;
      if (this.tipTimer) clearTimeout(this.tipTimer);
      this.tipTimer = setTimeout(() => {
        this.showWaterTipPopup = false;
        this.cdr.detectChanges();
      }, 9000);
      this.cdr.detectChanges();
    }
  }

  dismissWaterTipPopup(): void {
    this.showWaterTipPopup = false;
    if (this.tipTimer) clearTimeout(this.tipTimer);
  }

  get currentWaterTipText(): string {
    const item = this.waterTips[this.waterTipIndex % this.waterTips.length];
    return this.currentLang === "fr" ? item.fr : this.currentLang === "en" ? item.en : item.ar;
  }

  private initTheme(): void {
    let savedTheme: string | null = null;
    try {
      savedTheme = localStorage.getItem(this.themeStorageKey);
    } catch {}

    if (savedTheme === "dark" || savedTheme === "light") {
      this.applyTheme(savedTheme === "dark");
      return;
    }

    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    this.applyTheme(Boolean(prefersDark));
  }

  toggleTheme(): void {
    this.applyTheme(!this.isDarkMode);
  }

  private applyTheme(dark: boolean): void {
    this.isDarkMode = dark;
    const theme = dark ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(this.themeStorageKey, theme);
    } catch {}
  }

  private applyLanguage(lang: string, triggerTranslateUse: boolean): void {
    const normalized = ["ar", "fr", "en"].includes(lang) ? lang : "ar";
    this.currentLang = normalized;
    document.documentElement.lang = normalized;
    document.documentElement.dir = normalized === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(this.langStorageKey, normalized);
    } catch {}
    if (triggerTranslateUse) {
      this.translate.use(normalized).subscribe({ error: () => {} });
    }
  }

  changeLanguage(lang: string): void {
    if (!["ar", "fr", "en"].includes(lang)) return;
    this.applyLanguage(lang, true);
  }


  @HostListener("document:click", ["$event"])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    document.querySelectorAll("details.language-dropdown[open]").forEach((el) => {
      if (!el.contains(target)) {
        el.removeAttribute("open");
      }
    });
  }

  toggleSidebar(): void {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
  }

  get currentUser() {
    return this.authService.currentUser();
  }

    get isAuthPage(): boolean {
    const url = this.router.url || "";
    return url.startsWith("/login") || url.startsWith("/register") || url.startsWith("/reset-password");
  }

  logout(): void {
    this.authService.logout();
    this.router.navigateByUrl("/login");
  }
}
