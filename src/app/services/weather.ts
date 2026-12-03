
import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";

import {
  WeatherCity,
  WeatherData,
} from "../models/weather.model";

@Injectable({
  providedIn: "root",
})
export class WeatherService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = "/api/weather";

  readonly cities: WeatherCity[] = [
    {
      id: "smara",
      nameKey: "WEATHER_PAGE.CITIES.SMARA",
      regionNames: [
        "Smara",
        "Es-Semara",
        "السمارة",
        "سمارة",
        "إقليم السمارة",
        "اقليم السمارة",
      ],
    },
    {
      id: "laayoune",
      nameKey: "WEATHER_PAGE.CITIES.LAAYOUNE",
      regionNames: [
        "Laayoune",
        "Laâyoune",
        "العيون",
      ],
    },
    {
      id: "guelmim",
      nameKey: "WEATHER_PAGE.CITIES.GUELMIM",
      regionNames: [
        "Guelmim",
        "Guelmime",
        "كلميم",
        "إقليم كلميم",
        "اقليم كلميم",
        "جهة كلميم",
        "كلميم واد نون",
        "كلميم-واد نون",
      ],
    },
    {
      id: "tantan",
      nameKey: "WEATHER_PAGE.CITIES.TANTAN",
      regionNames: [
        "Tan-Tan",
        "Tan Tan",
        "طانطان",
        "طان طان",
      ],
    },
    {
      id: "dakhla",
      nameKey: "WEATHER_PAGE.CITIES.DAKHLA",
      regionNames: [
        "Dakhla",
        "الداخلة",
      ],
    },
    {
      id: "boujdour",
      nameKey: "WEATHER_PAGE.CITIES.BOUJDOUR",
      regionNames: ["Boujdour", "بوجدور", "إقليم بوجدور", "اقليم بوجدور"],
    },
    {
      id: "tarfaya",
      nameKey: "WEATHER_PAGE.CITIES.TARFAYA",
      regionNames: ["Tarfaya", "طرفاية", "إقليم طرفاية", "اقليم طرفاية"],
    },
  ];

  getCities(): WeatherCity[] {
    return this.cities;
  }

  getWeather(cityId: string): Observable<WeatherData> {
    return this.http.get<WeatherData>(this.apiUrl, {
      params: { city: cityId },
    });
  }

  findCityByRegion(region: string): string | undefined {
    const normalizedRegion = this.normalizeRegion(region);

    if (!normalizedRegion) {
      return undefined;
    }

    // مطابقة صريحة لكلميم وصيغها
    if (
      normalizedRegion.includes("كلميم") ||
      normalizedRegion.includes("guelmim")
    ) {
      return "guelmim";
    }

    // مطابقة باقي المدن
    const city = this.cities.find((item) =>
      item.regionNames.some((name) => {
        const normalizedName = this.normalizeRegion(name);

        return (
          normalizedRegion === normalizedName ||
          normalizedRegion.includes(normalizedName)
        );
      })
    );

    return city?.id;
  }

  private normalizeRegion(value: string): string {
    return (value ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/\u0640/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/[ى]/g, "ي")
      .replace(/[\s\-_.،,]+/g, "");
  }
}
