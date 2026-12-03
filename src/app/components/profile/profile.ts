import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { TranslateService } from "@ngx-translate/core";
import { Subscription } from "rxjs";
import { AuthService } from "../../services/auth";
import { PlotStore } from "../../services/plot-store";

@Component({
  selector: "app-profile",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./profile.html",
  styleUrl: "./profile.css",
})
export class Profile implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private translate = inject(TranslateService);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private plotStore = inject(PlotStore);
  private readonly subs = new Subscription();

  private readonly apiUrl = "http://localhost:8080/api/auth/profile";

  fullName = "";
  farmName = "";
  private initialFullName = "";
  private initialFarmName = "";
  email = "";
  role = "";
  isSaving = false;
  statusMessage = "";
  statusType: "success" | "info" | "error" | "" = "";

  get lang(): string {
    return this.translate.currentLang() || document.documentElement.lang || "ar";
  }

  get userInitials(): string {
    const src = (this.fullName || this.email || "NS").trim();
    const parts = src.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  }

  get plotsCount(): number {
    return this.plotStore.getPlots().length;
  }

  get totalAreaHectares(): string {
    const list = this.plotStore.getPlots();
    if (!list.length) return "0.00";
    const totalM2 = list.reduce((sum, p) => sum + (Number(p?.areaM2) || 0), 0);
    return (totalM2 / 10000).toFixed(2);
  }

  get roleLabel(): string {
    const normalized = (this.role || "FARMER").trim().toUpperCase();
    if (normalized === "FARMER") {
      if (this.lang.startsWith("fr")) return "Agriculteur";
      if (this.lang.startsWith("en")) return "Farmer";
      return "مزارع";
    }
    return this.role || "FARMER";
  }

  get hasChanges(): boolean {
    return (
      this.fullName.trim() !== this.initialFullName.trim() ||
      this.farmName.trim() !== this.initialFarmName.trim()
    );
  }

  ngOnInit(): void {
    this.loadUserFields();
    this.subs.add(
      this.plotStore.plots$.subscribe(() => {
        this.cdr.detectChanges();
      })
    );
    if (this.plotStore.getPlots().length === 0) {
      this.subs.add(
        this.plotStore.loadPlots().subscribe({
          next: () => this.cdr.detectChanges(),
          error: () => {},
        })
      );
    }
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  private getStoredUser(): any {
    let user: any = this.authService.currentUser();
    if (!user) {
      try {
        const raw = localStorage.getItem("nabta_sahara_auth_user");
        if (raw) user = JSON.parse(raw);
      } catch {}
    }
    return user;
  }

  private loadUserFields(): void {
    const user = this.getStoredUser();
    this.fullName = user?.fullName || (user?.email ? user.email.split("@")[0] : "") || "";
    this.farmName = user?.farmName || "";
    this.email = user?.email || "";
    this.role = user?.role || "FARMER";
    this.initialFullName = this.fullName;
    this.initialFarmName = this.farmName;
    this.cdr.detectChanges();
  }

  saveProfile(): void {
    const cleanName = this.fullName.trim();
    const cleanFarm = this.farmName.trim();

    if (!cleanName) {
      this.statusType = "error";
      this.statusMessage =
        this.lang === "fr"
          ? "Veuillez saisir un nom valide."
          : this.lang === "en"
            ? "Please enter a valid full name."
            : "يرجى إدخال اسم صحيح.";
      this.cdr.detectChanges();
      return;
    }

    const current = this.getStoredUser() || {};
    const token =
      current?.token ||
      current?.accessToken ||
      localStorage.getItem("nabta_sahara_token") ||
      "";

    let headers = new HttpHeaders({ "Content-Type": "application/json" });
    if (token) {
      headers = headers.set("Authorization", `Bearer ${token}`);
    }
    if (current?.id) {
      headers = headers.set("X-User-Id", String(current.id));
    }

    this.isSaving = true;
    this.statusMessage = "";
    this.statusType = "";
    this.cdr.detectChanges();

    this.http
      .put<any>(this.apiUrl, { fullName: cleanName, farmName: cleanFarm }, { headers })
      .subscribe({
        next: (res) => {
          const merged = {
            ...current,
            ...res,
            fullName: res?.fullName ?? cleanName,
            farmName: res?.farmName ?? cleanFarm,
            token: res?.token || token || current?.token,
          };
          try {
            localStorage.setItem("nabta_sahara_auth_user", JSON.stringify(merged));
          } catch {}
          if (typeof (this.authService as any).setCurrentUser === "function") {
            (this.authService as any).setCurrentUser(merged);
          } else if (typeof (this.authService as any).updateProfile === "function") {
            (this.authService as any).updateProfile({
              fullName: merged.fullName,
              farmName: merged.farmName,
            });
          }
          this.fullName = merged.fullName;
          this.farmName = merged.farmName;
          this.initialFullName = this.fullName;
          this.initialFarmName = this.farmName;
          this.isSaving = false;
          this.statusType = "success";
          this.statusMessage =
            this.lang === "fr"
              ? "Profil mis à jour dans la base de données."
              : this.lang === "en"
                ? "Profile updated in the database."
                : "تم حفظ التعديلات في قاعدة البيانات بنجاح.";
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.isSaving = false;
          this.statusType = "error";
          this.statusMessage =
            err?.status === 401
              ? this.lang === "fr"
                ? "Session expirée, veuillez vous reconnecter."
                : this.lang === "en"
                  ? "Session expired, please log in again."
                  : "انتهت الجلسة، يرجى إعادة تسجيل الدخول."
              : this.lang === "fr"
                ? "Échec de l'enregistrement sur le serveur."
                : this.lang === "en"
                  ? "Failed to save changes on the server."
                  : "تعذر حفظ التعديلات على السيرفر.";
          this.cdr.detectChanges();
        },
      });
  }
}
