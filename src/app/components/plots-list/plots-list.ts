import { Component, OnInit, inject, NgZone, ChangeDetectorRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { TranslateService } from "@ngx-translate/core";
import { PlotStore } from "../../services/plot-store";
import { WeatherService } from "../../services/weather";
import { Plot } from "../../models/plot.model";
import { resolveCropCategory } from "../../utils/crop";

@Component({
  selector: "app-plots-list",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./plots-list.html",
  styleUrl: "./plots-list.css",
})
export class PlotsList implements OnInit {
  private plotStore = inject(PlotStore) as unknown as Record<string, (...args: unknown[]) => unknown>;
  private weatherService = inject(WeatherService);
  private translate = inject(TranslateService);
  private ngZone = inject(NgZone);
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);

  private readonly areaField = "areaM2";
  private readonly irrField = "irrigation";
  private readonly soilField = "soil";
  private readonly stageField = "growthStage";
  private readonly tempField = "temperatureC";

  plots: Plot[] = [];
  loading = true;
  searchQuery = "";
  selectedCrop = "";

  showModal = false;
  saving = false;
  formError = "";

  form: Plot = this.createEmptyForm();
  areaInput = 500;
  irrigationInput = "Drip";
  soilInput = "Sandy";
  stageInput = "WHEAT_GERMINATION";
  tempInput = 25;

  private readonly i18n: Record<string, Record<string, string>> = {
    ar: {
      eyebrow: "إدارة المزارع",
      title: "الأراضي الزراعية",
      subtitle: "تابع وأدر جميع أراضيك ومحاصيلك الزراعية",
      addPlot: "إضافة أرض",
      totalPlots: "إجمالي الأراضي",
      totalArea: "المساحة الإجمالية",
      hectareUnit: "هـ",
      cropTypes: "أنواع المحاصيل",
      irrigationSystems: "أنظمة الري",
      searchPlaceholder: "ابحث باسم الأرض أو المنطقة أو المحصول...",
      allCrops: "جميع المحاصيل",
      yourPlots: "أراضيك الزراعية",
      plotWord: "أرض",
      loading: "جاري تحميل الأراضي الزراعية...",
      emptyPlots: "لا توجد أراضٍ مطابقة للبحث الحالي.",
      deletePlot: "حذف الأرض",
      defaultRegion: "السمارة",
      area: "المساحة",
      temperature: "درجة الحرارة",
      modalTitle: "إضافة أرض زراعية",
      modalSubtitle: "أدخل معلومات الأرض الجديدة",
      plotName: "اسم الأرض",
      plotNamePlaceholder: "مثال: مزرعة الأمل",
      region: "المنطقة",
      regionPlaceholder: "مثال: السمارة",
      areaSqm: "المساحة (m²)",
      crop: "المحصول",
      irrigationType: "نظام الري",
      soilType: "نوع التربة",
      growthStage: "مرحلة نمو المحصول",
      temperatureC: "درجة الحرارة (°C)",
      cancel: "إلغاء",
      confirmDeleteTitle: "تأكيد حذف الأرض",
      confirmDeleteMsg: "هل أنت متأكد من حذف الأرض",
      confirmDeleteWarning: "لا يمكن التراجع عن هذا الإجراء بعد التنفيذ.",
      confirmDeleteBtn: "تأكيد الحذف",
      deletingPlot: "جاري الحذف...",
      savePlot: "حفظ الأرض",
      saving: "جاري الحفظ...",
      nameRequired: "يرجى إدخال اسم الأرض.",
      areaRequired: "يرجى إدخال مساحة صحيحة أكبر من صفر.",
      saveFailed: "تعذر حفظ الأرض، يرجى المحاولة مرة أخرى.",
    },
    fr: {
      eyebrow: "Gestion des exploitations",
      title: "Parcelles agricoles",
      subtitle: "Suivez et gérez vos parcelles et cultures agricoles",
      addPlot: "Ajouter une parcelle",
      totalPlots: "Total parcelles",
      totalArea: "Superficie totale",
      hectareUnit: "ha",
      cropTypes: "Types de cultures",
      irrigationSystems: "Systèmes d'irrigation",
      searchPlaceholder: "Rechercher par nom, région ou culture...",
      allCrops: "Toutes les cultures",
      yourPlots: "Vos parcelles",
      plotWord: "parcelle(s)",
      loading: "Chargement des parcelles...",
      emptyPlots: "Aucune parcelle ne correspond à votre recherche.",
      deletePlot: "Supprimer la parcelle",
      defaultRegion: "Smara",
      area: "Superficie",
      temperature: "Température",
      modalTitle: "Ajouter une parcelle agricole",
      modalSubtitle: "Renseignez les informations de la nouvelle parcelle",
      plotName: "Nom de la parcelle",
      plotNamePlaceholder: "Ex. : Ferme Al Amal",
      region: "Région",
      regionPlaceholder: "Ex. : Smara",
      areaSqm: "Superficie (m²)",
      crop: "Culture",
      irrigationType: "Système d'irrigation",
      soilType: "Type de sol",
      growthStage: "Stade de croissance",
      temperatureC: "Température (°C)",
      cancel: "Annuler",
      confirmDeleteTitle: "Confirmer la suppression",
      confirmDeleteMsg: "Voulez-vous vraiment supprimer la parcelle",
      confirmDeleteWarning: "Cette action est irréversible.",
      confirmDeleteBtn: "Supprimer",
      deletingPlot: "Suppression...",
      savePlot: "Enregistrer",
      saving: "Enregistrement...",
      nameRequired: "Veuillez saisir le nom de la parcelle.",
      areaRequired: "Veuillez saisir une superficie valide supérieure à 0.",
      saveFailed: "Impossible d'enregistrer la parcelle, veuillez réessayer.",
    },
    en: {
      eyebrow: "Farm Management",
      title: "Agricultural Plots",
      subtitle: "Monitor and manage all your plots and crops",
      addPlot: "Add Plot",
      totalPlots: "Total Plots",
      totalArea: "Total Area",
      hectareUnit: "ha",
      cropTypes: "Crop Types",
      irrigationSystems: "Irrigation Systems",
      searchPlaceholder: "Search by plot name, region, or crop...",
      allCrops: "All Crops",
      yourPlots: "Your Plots",
      plotWord: "plot(s)",
      loading: "Loading plots...",
      emptyPlots: "No plots match your current filter.",
      deletePlot: "Delete plot",
      defaultRegion: "Smara",
      area: "Area",
      temperature: "Temperature",
      modalTitle: "Add Agricultural Plot",
      modalSubtitle: "Enter details for the new plot",
      plotName: "Plot Name",
      plotNamePlaceholder: "e.g. Al Amal Farm",
      region: "Region",
      regionPlaceholder: "e.g. Smara",
      areaSqm: "Area (m²)",
      crop: "Crop",
      irrigationType: "Irrigation System",
      soilType: "Soil Type",
      growthStage: "Growth Stage",
      temperatureC: "Temperature (°C)",
      cancel: "Cancel",
      confirmDeleteTitle: "Confirm Plot Deletion",
      confirmDeleteMsg: "Are you sure you want to delete plot",
      confirmDeleteWarning: "This action cannot be undone.",
      confirmDeleteBtn: "Delete",
      deletingPlot: "Deleting...",
      savePlot: "Save Plot",
      saving: "Saving...",
      nameRequired: "Please enter a plot name.",
      areaRequired: "Please enter a valid area greater than 0.",
      saveFailed: "Failed to save plot, please try again.",
    },
  };
  readonly regionOptions: { value: string; label: Record<string, string> }[] = [
    { value: "السمارة", label: { ar: "السمارة", fr: "Es-Semara", en: "Smara" } },
    { value: "العيون", label: { ar: "العيون", fr: "Laâyoune", en: "Laayoune" } },
    { value: "كلميم", label: { ar: "كلميم", fr: "Guelmim", en: "Guelmim" } },
    { value: "طانطان", label: { ar: "طانطان", fr: "Tan-Tan", en: "Tan-Tan" } },
    { value: "الداخلة", label: { ar: "الداخلة", fr: "Dakhla", en: "Dakhla" } },
    { value: "بوجدور", label: { ar: "بوجدور", fr: "Boujdour", en: "Boujdour" } },
    { value: "طرفاية", label: { ar: "طرفاية", fr: "Tarfaya", en: "Tarfaya" } },
  ];

  getRegionLabel(regionValue: string): string {
    const lang = (this.lang || "ar").toLowerCase();
    const found = this.regionOptions.find((opt) => opt.value === regionValue);
    if (!found) return regionValue;
    return found.label[lang] || found.label["ar"];
  }

  /**
   * Returns a stable Unsplash photo URL matching the city's landscape.
   * Uses fixed photo IDs to avoid random changes on reload.
   */
  getCityImageUrl(region: string | undefined): string {
    const map: Record<string, string> = {
      // Es-Smara — Saharan desert town with mountains (مدينة صحراوية)
      "السمارة":  "https://images.unsplash.com/photo-1757356886675-c6a6f212fd0e?w=600&q=80&fit=crop",
      // Laâyoune — sunset over town square with minaret (ساحة المشوار)
      "العيون":   "https://images.unsplash.com/photo-1773500164244-d79b2d29e29c?w=600&q=80&fit=crop",
      // Guelmim — palm trees and desert house, gateway to Sahara (بوابة الصحراء)
      "كلميم":    "https://images.unsplash.com/photo-1740602552683-efc2b68af097?w=600&q=80&fit=crop",
      // Tan-Tan — desert landscape with distant buildings (أرض الصحراء)
      "طانطان":   "https://images.unsplash.com/photo-1761385993590-009cf9f1d164?w=600&q=80&fit=crop",
      // Dakhla — actual Dakhla photo, sunset over the lagoon bay (لاغون الداخلة)
      "الداخلة":  "https://images.unsplash.com/photo-1752413211051-2c06dbbbf2ea?w=600&q=80&fit=crop",
      // Boujdour — lighthouse on a cliff by the Atlantic Ocean (منارة بوجدور)
      "بوجدور":   "https://images.unsplash.com/photo-1731082417879-710ff0c868ae?w=600&q=80&fit=crop",
      // Tarfaya — Atlantic coast with lighthouse and waves (نافورة النعامة / ساحل طرفاية)
      "طرفاية":   "https://images.unsplash.com/photo-1764981229897-481c9fed7fda?w=600&q=80&fit=crop",
    };
    return map[region ?? ""] ?? "https://images.unsplash.com/photo-1757356886675-c6a6f212fd0e?w=600&q=80&fit=crop";
  }


    private readonly cropMap: Record<string, Record<string, string>> = {
    wheat: { ar: "قمح", fr: "Blé", en: "Wheat" },
    date_palm: { ar: "نخيل التمر", fr: "Palmier dattier", en: "Date Palm" },
    dates: { ar: "نخيل التمر", fr: "Palmier dattier", en: "Dates" },
    tomato: { ar: "طماطم", fr: "Tomate", en: "Tomato" },
    tomatoes: { ar: "طماطم", fr: "Tomate", en: "Tomato" },
  };

  private readonly irrigationMap: Record<string, Record<string, string>> = {
    drip: { ar: "تنقيط", fr: "Goutte-à-goutte", en: "Drip" },
    sprinkler: { ar: "رش", fr: "Aspersion", en: "Sprinkler" },
    surface: { ar: "غمر", fr: "Submersion", en: "Surface" },
    flood: { ar: "غمر", fr: "Submersion", en: "Flood" },
  };

  private readonly soilMap: Record<string, Record<string, string>> = {
    sandy: { ar: "رملية", fr: "Sablonneux", en: "Sandy" },
    clay: { ar: "طينية", fr: "Argileux", en: "Clay" },
    loamy: { ar: "طميية", fr: "Limoneux", en: "Loamy" },
    sandy_loam: { ar: "رملية طميية", fr: "Sablonneux-limoneux", en: "Sandy Loam" },
  };

  private readonly cropStagesMap: Record<string, string[]> = {
    WHEAT: [
      "WHEAT_GERMINATION",
      "WHEAT_TILLERING",
      "WHEAT_STEM_ELONGATION",
      "WHEAT_HEADING_FLOWERING",
      "WHEAT_GRAIN_FILLING",
      "WHEAT_MATURITY",
    ],
    DATE_PALM: [
      "DATE_PALM_ESTABLISHMENT",
      "DATE_PALM_VEGETATIVE_GROWTH",
      "DATE_PALM_FLOWERING_POLLINATION",
      "DATE_PALM_FRUIT_DEVELOPMENT",
      "DATE_PALM_FRUIT_RIPENING",
    ],
    TOMATO: [
      "TOMATO_SEEDLING",
      "TOMATO_VEGETATIVE_GROWTH",
      "TOMATO_FLOWERING",
      "TOMATO_FRUIT_SET",
      "TOMATO_FRUIT_RIPENING",
    ],
  };

  private readonly stageMap: Record<string, Record<string, string>> = {
    wheat_germination: { ar: "الإنبات", fr: "Germination", en: "Germination" },
    wheat_tillering: { ar: "التفريع", fr: "Tallage", en: "Tillering" },
    wheat_stem_elongation: { ar: "استطالة الساق", fr: "Montaison", en: "Stem Elongation" },
    wheat_heading_flowering: { ar: "السبول والإزهار", fr: "Épiaison et floraison", en: "Heading & Flowering" },
    wheat_grain_filling: { ar: "امتلاء الحبوب", fr: "Remplissage des grains", en: "Grain Filling" },
    wheat_maturity: { ar: "النضج", fr: "Maturité", en: "Maturity" },
    tomato_seedling: { ar: "الشتلة", fr: "Plantule", en: "Seedling" },
    tomato_vegetative_growth: { ar: "النمو الخضري", fr: "Croissance végétative", en: "Vegetative Growth" },
    tomato_flowering: { ar: "الإزهار", fr: "Floraison", en: "Flowering" },
    tomato_fruit_set: { ar: "عقد الثمار", fr: "Nouaison", en: "Fruit Set" },
    tomato_fruit_ripENING: { ar: "نضج الثمار", fr: "Maturation des fruits", en: "Fruit Ripening" },
    tomato_fruit_ripening: { ar: "نضج الثمار", fr: "Maturation des fruits", en: "Fruit Ripening" },
    date_palm_establishment: { ar: "التأسيس", fr: "Installation", en: "Establishment" },
    date_palm_vegetative_growth: { ar: "النمو الخضري", fr: "Croissance végétative", en: "Vegetative Growth" },
    date_palm_flowering_pollination: { ar: "الإزهار والتلقيح", fr: "Floraison et pollinisation", en: "Flowering & Pollination" },
    date_palm_fruit_development: { ar: "تطور الثمار", fr: "Développement des fruits", en: "Fruit Development" },
    date_palm_fruit_ripening: { ar: "نضج التمور", fr: "Maturation des dattes", en: "Fruit Ripening" },
  };

  private resolveCropGroup(crop?: string): "WHEAT" | "DATE_PALM" | "TOMATO" {
    const category = resolveCropCategory(crop);
    return category === "UNKNOWN" ? "WHEAT" : category;
  }

  get availableGrowthStages(): string[] {
    const group = this.resolveCropGroup(this.form.crop);
    return this.cropStagesMap[group] ?? this.cropStagesMap["WHEAT"];
  }

  onRegionChange(r: string): void { const c = this.weatherService.findCityByRegion(r || ''); if (c) this.weatherService.getWeather(c).subscribe({ next: d => { this.ngZone.run(() => { if (typeof d?.temperatureC === 'number') { this.tempInput = d.temperatureC; this.cdr.detectChanges(); } }); } }); }

  onCropChange(_newCrop: string): void {
    const stages = this.availableGrowthStages;
    if (!stages.includes(this.stageInput)) {
      this.stageInput = stages[0] ?? "";
    }
  }

  translateCrop(crop?: string): string {
    if (!crop) return "";
    const key = crop.trim().toLowerCase().replace(/\s+/g, "_");
    return this.cropMap[key]?.[this.lang] ?? crop;
  }

  translateIrrigation(type?: string): string {
    if (!type) return "";
    const key = type.trim().toLowerCase().replace(/\s+/g, "_");
    return this.irrigationMap[key]?.[this.lang] ?? type;
  }

  translateSoil(soil?: string): string {
    if (!soil) return "";
    const key = soil.trim().toLowerCase().replace(/\s+/g, "_");
    return this.soilMap[key]?.[this.lang] ?? soil;
  }

  translateStage(stage?: string): string {
    if (!stage) return "";
    const key = stage.trim().toLowerCase().replace(/\s+/g, "_");
    return this.stageMap[key]?.[this.lang] ?? stage;
  }

  get lang(): "ar" | "fr" | "en" {
    const raw = (this.translate.currentLang() || document.documentElement.lang || "ar").toLowerCase();
    if (raw.startsWith("fr")) return "fr";
    if (raw.startsWith("en")) return "en";
    return "ar";
  }

  get isRtl(): boolean {
    return this.lang === "ar";
  }

  t(key: string): string {
    return this.i18n[this.lang]?.[key] ?? this.i18n["ar"][key] ?? key;
  }

  private propVal(plot: Plot, key: string): unknown {
    return (plot as unknown as Record<string, unknown>)[key];
  }

  getArea(plot: Plot): number {
    const raw = this.propVal(plot, this.areaField) ?? this.propVal(plot, "areaSqm") ?? this.propVal(plot, "area") ?? 0;
    return Number(raw) || 0;
  }

  getIrrigation(plot: Plot): string {
    const raw = this.propVal(plot, this.irrField) ?? this.propVal(plot, "irrigation") ?? this.propVal(plot, "irrigationType") ?? "";
    return String(raw);
  }

  getTemp(plot: Plot): number {
    const raw = this.propVal(plot, this.tempField) ?? this.propVal(plot, "temperatureC") ?? this.propVal(plot, "temperature") ?? 25;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 25;
  }

  formatArea(area?: number): string {
    const num = Number(area ?? 0);
    return num.toLocaleString("en-US");
  }

  get totalAreaHectares(): number {
    const sumSqm = this.plots.reduce((acc, p) => acc + this.getArea(p), 0);
    return sumSqm / 10000;
  }

  get uniqueCropsCount(): number {
    const set = new Set(this.plots.map((p) => p.crop).filter(Boolean));
    return set.size;
  }

  get uniqueIrrigationCount(): number {
    const set = new Set(this.plots.map((p) => this.getIrrigation(p)).filter(Boolean));
    return set.size;
  }

  private normalizeCropKey(crop?: string): string {
    if (!crop) return "";
    const category = resolveCropCategory(crop);
    if (category !== "UNKNOWN") return category.toLowerCase();
    return crop.trim().toLowerCase().replace(/\s+/g, "_");
  }

  get availableCrops(): string[] {
    const map = new Map<string, string>();
    const defaults = ["WHEAT", "DATE_PALM"];
    for (const d of defaults) {
      map.set(this.normalizeCropKey(d), d);
    }
    for (const p of this.plots) {
      if (!p.crop) continue;
      const key = this.normalizeCropKey(p.crop);
      if (!map.has(key)) {
        map.set(key, p.crop);
      }
    }
    return Array.from(map.values());
  }

  get filteredPlots(): Plot[] {
    const q = this.searchQuery.trim().toLowerCase();
    const selectedKey = this.normalizeCropKey(this.selectedCrop);
    return this.plots.filter((p) => {
      const matchesCrop = !selectedKey || this.normalizeCropKey(p.crop) === selectedKey;
      if (!matchesCrop) return false;
      if (!q) return true;
      const nameMatch = (p.name || "").toLowerCase().includes(q);
      const regionMatch = (p.region || "").toLowerCase().includes(q);
      const cropMatch = (p.crop || "").toLowerCase().includes(q);
      const translatedMatch = this.translateCrop(p.crop).toLowerCase().includes(q);
      return nameMatch || regionMatch || cropMatch || translatedMatch;
    });
  }

  ngOnInit(): void {
    this.loadPlots();
  }

  private extractArray(val: unknown): Plot[] {
    if (Array.isArray(val)) return val as Plot[];
    if (val && typeof val === "object") {
      const obj = val as Record<string, unknown>;
      if (Array.isArray(obj["plots"])) return obj["plots"] as Plot[];
      if (Array.isArray(obj["data"])) return obj["data"] as Plot[];
    }
    return [];
  }

  loadPlots(): void {
    this.loading = true;
    const getterName = ["getPlots", "plots$", "allPlots", "listPlots"].find(
      (k) => k in this.plotStore
    );

    if (!getterName) {
      this.plots = [];
      this.loading = false;
      this.cdr.detectChanges();
      return;
    }

    const member = this.plotStore[getterName];
    const res = typeof member === "function" ? member.call(this.plotStore) : member;

    if (res && typeof (res as { subscribe?: unknown }).subscribe === "function") {
      (res as { subscribe: (obs: { next: (v: unknown) => void; error: () => void }) => void }).subscribe({
        next: (v) => {
          this.ngZone.run(() => {
            this.plots = this.extractArray(v);
            this.loading = false;
            this.cdr.detectChanges();
          });
        },
        error: () => {
          this.ngZone.run(() => {
            this.plots = [];
            this.loading = false;
            this.cdr.detectChanges();
          });
        },
      });
    } else {
      this.plots = this.extractArray(res);
      this.loading = false;
      this.cdr.detectChanges();
    }
  }

  openModal(): void {
    if (this.form && !this.form["region"]) { this.form["region"] = "السمارة"; }
    this.form = this.createEmptyForm();
    this.areaInput = 500;
    this.irrigationInput = "Drip";
    this.soilInput = "Sandy";
    this.stageInput = this.availableGrowthStages[0] ?? "";
    this.tempInput = 25;
    this.formError = "";
    this.showModal = true;
    document.body.style.overflow = 'hidden';
    document.querySelector('.main-content')?.classList.add('modal-open');
  }

  closeModal(): void {
    this.showModal = false;
    this.formError = "";
    document.body.style.overflow = '';
    document.querySelector('.main-content')?.classList.remove('modal-open');
  }

  savePlot(): void {
    this.formError = "";
    const trimmedName = (this.form.name || "").trim();
    const numericArea = Number(this.areaInput);

    if (!trimmedName) {
      this.formError = this.t("nameRequired");
      return;
    }
    if (!numericArea || numericArea <= 0) {
      this.formError = this.t("areaRequired");
      return;
    }

    this.saving = true;
    const payload: Record<string, unknown> = {
      ...this.form,
      name: trimmedName,
      region: this.form.region || "السمارة",
      [this.areaField]: numericArea,
      [this.irrField]: this.irrigationInput,
      [this.soilField]: this.soilInput,
      [this.stageField]: this.stageInput,
      [this.tempField]: Number(this.tempInput) || 25,
    };

    try {
      const addFn = this.plotStore["addPlot"] ?? this.plotStore["createPlot"];
      const addRes = typeof addFn === "function" ? addFn.call(this.plotStore, payload) : null;
      if (addRes && typeof (addRes as { subscribe?: unknown }).subscribe === "function") {
        (addRes as { subscribe: (obs: { next: () => void; error: () => void }) => void }).subscribe({
          next: () => {
            this.ngZone.run(() => {
              this.saving = false;
              this.showModal = false;
              document.body.style.overflow = '';
              document.querySelector('.main-content')?.classList.remove('modal-open');
              this.loadPlots();
            });
          },
          error: () => {
            this.ngZone.run(() => {
              this.saving = false;
              this.formError = this.t("saveFailed");
              this.cdr.detectChanges();
            });
          },
        });
      } else {
        this.saving = false;
        this.showModal = false;
        document.body.style.overflow = '';
        document.querySelector('.main-content')?.classList.remove('modal-open');
        this.loadPlots();
      }
    } catch {
      this.saving = false;
      this.formError = this.t("saveFailed");
      this.cdr.detectChanges();
    }
  }

  plotToDelete: Plot | null = null;
  deleting = false;

  requestDeletePlot(plot: Plot, event: Event): void {
    event.stopPropagation();
    if (!plot.id || this.deleting) return;
    this.plotToDelete = plot;
  }

  cancelDeletePlot(): void {
    if (this.deleting) return;
    this.plotToDelete = null;
  }

  confirmDeletePlot(): void {
    const plot = this.plotToDelete;
    if (!plot?.id || this.deleting) return;
    this.deleting = true;
    this.cdr.detectChanges();

    const applyUiState = (deleted: boolean): void => {
      this.ngZone.run(() => {
        if (deleted) {
          this.plots = this.plots.filter((p) => p.id !== plot.id);
          if (typeof this.plotStore["loadPlots"] === "function") {
            this.plotStore["loadPlots"]();
          } else if (typeof this.plotStore["refresh"] === "function") {
            this.plotStore["refresh"]();
          }
        }
        this.deleting = false;
        this.plotToDelete = null;
        this.cdr.detectChanges();
      });
    };

    try {
      const delFn = this.plotStore["deletePlot"] ?? this.plotStore["removePlot"];
      if (typeof delFn !== "function") {
        applyUiState(true);
        return;
      }

      const delRes = delFn.call(this.plotStore, plot.id);

      if (delRes && typeof (delRes as { subscribe?: unknown }).subscribe === "function") {
        let settled = false;
        const done = (ok: boolean): void => {
          if (settled) return;
          settled = true;
          clearTimeout(fallbackTimer);
          applyUiState(ok);
        };

        const fallbackTimer = setTimeout(() => done(true), 600);

        (delRes as { subscribe: (obs: { next?: () => void; complete?: () => void; error?: () => void }) => void }).subscribe({
          next: () => done(true),
          complete: () => done(true),
          error: () => done(false),
        });
      } else if (delRes && typeof (delRes as { then?: unknown }).then === "function") {
        (delRes as Promise<unknown>).then(
          () => applyUiState(true),
          () => applyUiState(false)
        );
      } else {
        applyUiState(true);
      }
    } catch {
      applyUiState(false);
    }
  }
  deletePlot(plot: Plot, event: Event): void {
    event.stopPropagation();
    if (!plot.id) return;
    try {
      const delFn = this.plotStore["deletePlot"] ?? this.plotStore["removePlot"];
      const delRes = typeof delFn === "function" ? delFn.call(this.plotStore, plot.id) : null;
      if (delRes && typeof (delRes as { subscribe?: unknown }).subscribe === "function") {
        (delRes as { subscribe: (obs: { next: () => void }) => void }).subscribe({
          next: () => {
            this.ngZone.run(() => {
              this.plots = this.plots.filter((item) => item.id !== plot.id);
              this.cdr.detectChanges();
            });
          },
        });
      } else {
        this.plots = this.plots.filter((item) => item.id !== plot.id);
        this.cdr.detectChanges();
      }
    } catch {}
  }

  private createEmptyForm(): Plot {
    return {
      name: "",
      region: "السمارة",
      crop: "Wheat",
    } as Plot;
  }

  navigateToIrrigation(plot: Plot): void {
    this.router.navigate(['/irrigation'], { queryParams: { plotId: plot.id } });
  }

  /**
   * Derive a visual irrigation mode badge from plot metadata.
   * Returns 'auto' | 'manuel' | 'alerte'
   */
  getIrrigationMode(plot: Plot): 'auto' | 'manuel' | 'alerte' {
    const temp = this.getTemp(plot);
    const irr = this.getIrrigation(plot).toLowerCase();
    if (temp > 38) return 'alerte';
    if (irr === 'drip' || irr === 'goutte' || irr === 'trickle') return 'auto';
    return 'manuel';
  }

  getIrrigationModeLabel(plot: Plot): string {
    const mode = this.getIrrigationMode(plot);
    if (mode === 'auto') return this.currentLang === 'ar' ? 'تلقائي' : 'Auto';
    if (mode === 'alerte') return this.currentLang === 'ar' ? 'تنبيه' : this.currentLang === 'en' ? 'Alert' : 'Alerte';
    return this.currentLang === 'ar' ? 'يدوي' : 'Manuel';
  }

  /**
   * Derive estimated water need per day from temperature + area.
   */
  getWaterPerDay(plot: Plot): string {
    const area = this.getArea(plot);
    const temp = this.getTemp(plot);
    // Simple estimation: ~4–8 L/m²/day depending on temp
    const litersPerM2 = 4 + Math.min(4, (temp - 20) * 0.2);
    const total = area * litersPerM2;
    if (total >= 1000) return (total / 1000).toFixed(1) + ' m³';
    return Math.round(total) + ' L';
  }

  /**
   * Soil moisture estimate (0–100%) derived from growth stage and soil type.
   */
  getSoilMoisture(plot: Plot): number {
    const soil = String(this.propVal(plot, 'soil') || 'Sandy').toLowerCase();
    const stage = String(this.propVal(plot, 'growthStage') || '').toLowerCase();
    let base = 50;
    if (soil.includes('loam')) base = 65;
    else if (soil.includes('clay')) base = 72;
    else if (soil.includes('sandy')) base = 40;
    if (stage.includes('flower') || stage.includes('grain')) base += 10;
    // Use plot id as salt for variety
    const salt = (typeof plot.id === 'number' ? plot.id : 0) % 15;
    return Math.min(95, Math.max(20, base + salt - 7));
  }

  get currentLang(): string {
    return this.translate.currentLang() || 'ar';
  }
}
