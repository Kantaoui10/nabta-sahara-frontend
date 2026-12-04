
import { TestBed } from "@angular/core/testing";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { Observable, Subject, of } from "rxjs";

import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";

import { RecommendationsService } from "./recommendations";
import { PlotStore } from "./plot-store";
import { WeatherService } from "./weather";

import { Plot } from "../models/plot.model";
import { WeatherData } from "../models/weather.model";
import { Recommendation } from "../models/recommendation.model";

interface MockCity {
  id: string;
  nameKey: string;
  regionNames: string[];
}

describe("RecommendationsService", () => {
  let service: RecommendationsService;
  let weather: WeatherData;
  let httpTestingController: HttpTestingController;

  const apiUrl = "/api/recommendations";

  const plot: Plot = {
    id: 1,
    name: "أرض تجريبية",
    region: "السمارة",
    crop: "قمح",
    areaM2: 1000,
    temperatureC: 20,
    soil: "Sandy",
    irrigation: "Drip",
    growthStage: "WHEAT_GERMINATION",
  };

  let mockCities: MockCity[];

  let weatherServiceMock: {
    getWeather: ReturnType<typeof vi.fn>;
    getCities: ReturnType<typeof vi.fn>;
    findCityByRegion: ReturnType<typeof vi.fn>;
  };

  const createWeather = (): WeatherData => ({
    cityId: "smara",
    temperatureC: 20,
    humidityPercent: 50,
    windSpeedKmh: 5,
    rainProbability: 0,
    evaporationMm: 2,
    conditionKey: "WEATHER_PAGE.CONDITIONS.SUNNY",
    alertType: "NORMAL",
    alertMessageKey: "WEATHER_PAGE.ALERTS.NORMAL",
    forecast: [
      {
        dayKey: "WEATHER_PAGE.DAYS.DAY_1",
        conditionKey: "WEATHER_PAGE.CONDITIONS.SUNNY",
        icon: "sun",
        maxTemperatureC: 25,
        minTemperatureC: 15,
        rainProbability: 0,
      },
      {
        dayKey: "WEATHER_PAGE.DAYS.DAY_2",
        conditionKey: "WEATHER_PAGE.CONDITIONS.SUNNY",
        icon: "sun",
        maxTemperatureC: 26,
        minTemperatureC: 16,
        rainProbability: 0,
      },
    ],
  });

  beforeEach(() => {
    weather = createWeather();

    mockCities = [
      {
        id: "smara",
        nameKey: "WEATHER_PAGE.CITIES.SMARA",
        regionNames: ["السمارة"],
      },
    ];

    weatherServiceMock = {
      getWeather: vi.fn(() => of(weather)),

      getCities: vi.fn(() => mockCities),

      findCityByRegion: vi.fn((region: string) => {
        return mockCities.find((city) =>
          city.regionNames.includes(region)
        );
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        RecommendationsService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: PlotStore,
          useValue: {
            getPlots: vi.fn(() => [plot]),
          },
        },
        {
          provide: WeatherService,
          useValue: weatherServiceMock,
        },
      ],
    });

    service = TestBed.inject(RecommendationsService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  /**
   * أول استدعاء يحمّل الطقس.
   * الاستدعاء الثاني يستخدم بيانات الطقس المحفوظة.
   */
  function getRecommendations(
    crop: string = "قمح",
    growthStage: string = "WHEAT_GERMINATION"
  ) {
    const testPlot: Plot = {
      ...plot,
      crop,
      growthStage,
    };

    service.getRecommendations([testPlot]);

    return service.getRecommendations([testPlot]);
  }

  function hasType(
    recommendations: ReturnType<
      RecommendationsService["getRecommendations"]
    >,
    type: string
  ): boolean {
    return recommendations.some(
      (recommendation) => recommendation.type === type
    );
  }

  function getByType(
    recommendations: ReturnType<
      RecommendationsService["getRecommendations"]
    >,
    type: string
  ) {
    return recommendations.find(
      (recommendation) => recommendation.type === type
    );
  }

  describe("HEAT recommendations", () => {
    it("should recommend heat protection for wheat at 33°C", () => {
      weather.forecast[0].maxTemperatureC = 33;

      const recommendations = getRecommendations("قمح");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });

    it("should recommend heat protection for tomato at 33°C", () => {
      weather.forecast[0].maxTemperatureC = 33;

      const recommendations = getRecommendations("طماطم");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });

    it("should not recommend heat protection for date palm at 33°C", () => {
      weather.forecast[0].maxTemperatureC = 33;

      const recommendations = getRecommendations("نخيل التمر");

      expect(hasType(recommendations, "HEAT")).toBe(false);
    });

    it("should recommend heat protection for date palm at 46°C", () => {
      weather.forecast[0].maxTemperatureC = 46;

      const recommendations = getRecommendations("نخيل التمر");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });

    it("should recommend heat protection for wheat at exactly 32°C", () => {
      weather.forecast[0].maxTemperatureC = 32;

      const recommendations = getRecommendations("قمح");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });

    it("should not recommend heat protection for wheat below 32°C", () => {
      weather.forecast[0].maxTemperatureC = 31.9;

      const recommendations = getRecommendations("قمح");

      expect(hasType(recommendations, "HEAT")).toBe(false);
    });

    it("should use the current temperature when it exceeds the forecast", () => {
      weather.temperatureC = 35;
      weather.forecast[0].maxTemperatureC = 25;

      const recommendations = getRecommendations("قمح");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });

    it("should recognize English crop names", () => {
      weather.forecast[0].maxTemperatureC = 33;

      const recommendations = getRecommendations("Wheat");

      expect(hasType(recommendations, "HEAT")).toBe(true);
    });
  });

  describe("RAIN recommendations", () => {
    it("should recommend rain precautions when forecast probability reaches 75%", () => {
      weather.forecast[0].rainProbability = 75;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "RAIN")).toBe(true);
    });

    it("should raise rain priority during wheat flowering", () => {
      weather.forecast[0].rainProbability = 75;

      const recommendations = getRecommendations(
        "قمح",
        "WHEAT_HEADING_FLOWERING"
      );

      const rainRecommendation = getByType(
        recommendations,
        "RAIN"
      );

      expect(rainRecommendation?.priority).toBe("HIGH");
    });

    it("should keep rain priority medium during wheat germination", () => {
      weather.forecast[0].rainProbability = 75;

      const recommendations = getRecommendations(
        "قمح",
        "WHEAT_GERMINATION"
      );

      const rainRecommendation = getByType(
        recommendations,
        "RAIN"
      );

      expect(rainRecommendation?.priority).toBe("MEDIUM");
    });

    it("should raise rain priority during tomato fruit set", () => {
      weather.forecast[0].rainProbability = 75;

      const recommendations = getRecommendations(
        "طماطم",
        "TOMATO_FRUIT_SET"
      );

      const rainRecommendation = getByType(
        recommendations,
        "RAIN"
      );

      expect(rainRecommendation?.priority).toBe("HIGH");
    });

    it("should recommend rain precautions at exactly 60%", () => {
      weather.forecast[0].rainProbability = 60;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "RAIN")).toBe(true);
    });

    it("should not recommend rain precautions below 60%", () => {
      weather.forecast[0].rainProbability = 59.9;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "RAIN")).toBe(false);
    });

    it("should use the maximum forecast rain probability", () => {
      weather.forecast[0].rainProbability = 10;
      weather.forecast[1].rainProbability = 80;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "RAIN")).toBe(true);
    });
  });

  describe("WIND recommendations", () => {
    it("should recommend wind protection at 35 km/h", () => {
      weather.windSpeedKmh = 35;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "WIND")).toBe(true);
    });

    it("should recommend wind protection at exactly 30 km/h", () => {
      weather.windSpeedKmh = 30;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "WIND")).toBe(true);
    });

    it("should not recommend wind protection below 30 km/h", () => {
      weather.windSpeedKmh = 29.9;

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "WIND")).toBe(false);
    });
  });

  describe("Growth-stage-aware crop recommendations", () => {
    it("should use low priority during wheat germination", () => {
      const recommendations = getRecommendations(
        "قمح",
        "WHEAT_GERMINATION"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("LOW");
    });

    it("should use medium priority during wheat grain filling", () => {
      const recommendations = getRecommendations(
        "قمح",
        "WHEAT_GRAIN_FILLING"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("MEDIUM");
    });

    it("should use medium priority during tomato flowering", () => {
      const recommendations = getRecommendations(
        "طماطم",
        "TOMATO_FLOWERING"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("MEDIUM");
    });

    it("should use medium priority during date palm pollination", () => {
      const recommendations = getRecommendations(
        "نخيل التمر",
        "DATE_PALM_FLOWERING_POLLINATION"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("MEDIUM");
    });

    it("should use low priority for unspecified growth stage", () => {
      const recommendations = getRecommendations(
        "قمح",
        "UNSPECIFIED"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("LOW");
    });

    it("should normalize lowercase growth stages", () => {
      const recommendations = getRecommendations(
        "قمح",
        "wheat_grain_filling"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("MEDIUM");
      expect(cropRecommendation?.growthStage).toBe(
        "WHEAT_GRAIN_FILLING"
      );
    });

    it("should use low priority for an unknown growth stage", () => {
      const recommendations = getRecommendations(
        "قمح",
        "UNKNOWN_STAGE"
      );

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.priority).toBe("LOW");
    });
  });

  describe("Crop and region handling", () => {
    it("should generate a crop recommendation for an unknown crop", () => {
      const recommendations = getRecommendations("محصول غير معروف");

      expect(hasType(recommendations, "CROP")).toBe(true);
    });

    it("should use generic translation keys for an unknown crop", () => {
      const recommendations = getRecommendations("محصول غير معروف");

      const cropRecommendation = getByType(
        recommendations,
        "CROP"
      );

      expect(cropRecommendation?.titleKey).toBe(
        "RECOMMENDATIONS_PAGE.CARDS.CROP.TITLE"
      );
    });

    it("should not generate recommendations for a plot without an ID", () => {
      const recommendations = service.getRecommendations([
        {
          ...plot,
          id: undefined,
        },
      ]);

      expect(recommendations).toEqual([]);
    });

    it("should not generate recommendations for an unmapped region", () => {
      const recommendations = service.getRecommendations([
        {
          ...plot,
          region: "منطقة غير معروفة",
        },
      ]);

      expect(recommendations).toEqual([]);
      expect(weatherServiceMock.getWeather).not.toHaveBeenCalled();
    });

    it("should support an English region name through WeatherService", () => {
      const testWeather = createWeather();

      mockCities = [
        {
          id: "smara",
          nameKey: "WEATHER_PAGE.CITIES.SMARA",
          regionNames: ["Smara"],
        },
      ];

      weatherServiceMock.getWeather.mockReturnValue(of(testWeather));

      const recommendations = service.getRecommendations([
        {
          ...plot,
          region: "Smara",
        },
      ]);

      expect(recommendations.length).toBeGreaterThan(0);
      expect(weatherServiceMock.getWeather).toHaveBeenCalledWith("smara");
    });
  });

  describe("Stored crop values", () => {
    it("should classify the stored value 'Dates' as date palm", () => {
      const recommendations = getRecommendations(
        "Dates",
        "DATE_PALM_VEGETATIVE_GROWTH"
      );

      const cropRecommendation = getByType(recommendations, "CROP");

      expect(cropRecommendation?.titleKey).toBe(
        "RECOMMENDATIONS_PAGE.CROP_ADVICE.GROWTH_STAGES.DATE_PALM.DATE_PALM_VEGETATIVE_GROWTH.TITLE"
      );
    });

    it("should apply the date palm heat threshold to 'Dates'", () => {
      weather.forecast[0].maxTemperatureC = 33;

      const recommendations = getRecommendations("Dates");

      expect(hasType(recommendations, "HEAT")).toBe(false);
    });

    it("should classify the stored value 'Tomato' as tomato", () => {
      const recommendations = getRecommendations(
        "Tomato",
        "TOMATO_FLOWERING"
      );

      const cropRecommendation = getByType(recommendations, "CROP");

      expect(cropRecommendation?.titleKey).toBe(
        "RECOMMENDATIONS_PAGE.CROP_ADVICE.GROWTH_STAGES.TOMATO.TOMATO_FLOWERING.TITLE"
      );
    });
  });

  describe("Saved list refresh", () => {
    it("should sync, then replace the saved list with the server list", () => {
      let emitted: Recommendation[] = [];

      const subscription = service.savedRecommendations$.subscribe(
        (list) => (emitted = list)
      );

      const [candidate] = getRecommendations();

      service.syncAndRefresh([plot]).subscribe();

      const syncRequest = httpTestingController.expectOne(`${apiUrl}/sync`);
      expect(syncRequest.request.method).toBe("POST");
      syncRequest.flush([]);

      const listRequest = httpTestingController.expectOne(apiUrl);
      expect(listRequest.request.method).toBe("GET");
      listRequest.flush([
        { ...candidate, id: 7, status: "EXPIRED", createdAt: "2026-12-01T08:00:00Z" },
        { ...candidate, id: 8, status: "PENDING", createdAt: "2026-12-04T08:00:00Z" },
      ]);

      expect(emitted.map((item) => item.id)).toEqual(["8", "7"]);
      expect(emitted[1].status).toBe("EXPIRED");

      subscription.unsubscribe();
    });
  });

  describe("Normal weather", () => {
    it("should not generate climate recommendations under normal conditions", () => {
      weather.temperatureC = 20;
      weather.windSpeedKmh = 5;
      weather.rainProbability = 0;

      weather.forecast.forEach((day) => {
        day.maxTemperatureC = 25;
        day.rainProbability = 0;
      });

      const recommendations = getRecommendations();

      expect(hasType(recommendations, "HEAT")).toBe(false);
      expect(hasType(recommendations, "RAIN")).toBe(false);
      expect(hasType(recommendations, "WIND")).toBe(false);

      expect(hasType(recommendations, "CROP")).toBe(true);
    });
  });

  describe("Weather loading and caching", () => {
    it("should request weather only once while the request is pending", () => {
      const pendingWeather = new Subject<WeatherData>();

      weatherServiceMock.getWeather.mockReturnValue(
        pendingWeather.asObservable()
      );

      service.getRecommendations([plot]);
      service.getRecommendations([plot]);
      service.getRecommendations([plot]);

      expect(weatherServiceMock.getWeather).toHaveBeenCalledTimes(1);

      pendingWeather.next(weather);
      pendingWeather.complete();
    });

    it("should use cached weather without making another request", () => {
      service.getRecommendations([plot]);
      service.getRecommendations([plot]);

      expect(weatherServiceMock.getWeather).toHaveBeenCalledTimes(1);

      service.getRecommendations([plot]);

      expect(weatherServiceMock.getWeather).toHaveBeenCalledTimes(1);
    });

    it("should clear pending weather after a failed request", () => {
      weatherServiceMock.getWeather.mockReturnValue(
        new Observable<WeatherData>((subscriber) => {
          subscriber.error(new Error("Weather API unavailable"));
        })
      );

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      service.getRecommendations([plot]);
      service.getRecommendations([plot]);

      expect(weatherServiceMock.getWeather).toHaveBeenCalledTimes(2);

      consoleSpy.mockRestore();
    });
  });

  describe("Deduplication keys", () => {
    it("should generate the same weather key for the same plot and day", () => {
      const first = getRecommendations("قمح");
      const second = getRecommendations("قمح");

      const firstHeat = getByType(first, "HEAT");
      const secondHeat = getByType(second, "HEAT");

      expect(firstHeat?.deduplicationKey).toBe(
        secondHeat?.deduplicationKey
      );
    });

    it("should generate different crop keys for different growth stages", () => {
      const first = getRecommendations(
        "قمح",
        "WHEAT_GERMINATION"
      );

      const second = getRecommendations(
        "قمح",
        "WHEAT_GRAIN_FILLING"
      );

      const firstCrop = getByType(first, "CROP");
      const secondCrop = getByType(second, "CROP");

      expect(firstCrop?.deduplicationKey).not.toBe(
        secondCrop?.deduplicationKey
      );
    });

    it("should currently generate the same crop key when the crop changes but the stage stays the same", () => {
      const wheat = getRecommendations(
        "قمح",
        "WHEAT_GERMINATION"
      );

      const tomato = getRecommendations(
        "طماطم",
        "WHEAT_GERMINATION"
      );

      const wheatCrop = getByType(wheat, "CROP");
      const tomatoCrop = getByType(tomato, "CROP");

      expect(wheatCrop?.deduplicationKey).toBe(
        tomatoCrop?.deduplicationKey
      );
    });
  });

  describe("Backend synchronization", () => {
    it("should synchronize recommendations and use the database ID and saved status", () => {
      const recommendations = getRecommendations();

      let savedRecommendations: Recommendation[] = [];

      service
        .synchronizeRecommendations(recommendations)
        .subscribe((result) => {
          savedRecommendations = result;
        });

      const request = httpTestingController.expectOne(
        `${apiUrl}/sync`
      );

      expect(request.request.method).toBe("POST");
      expect(request.request.body.length).toBeGreaterThan(0);

      const cropRecommendation = recommendations.find(
        (item) => item.type === "CROP"
      );

      expect(cropRecommendation).toBeDefined();

      const cropRequest = request.request.body.find(
        (item: { type: string }) => item.type === "CROP"
      );

      expect(cropRequest.deduplicationKey).toBe(
        cropRecommendation!.deduplicationKey
      );

      request.flush(
        recommendations.map((item, index) => ({
          ...item,
          id: index + 100,
          status: item.type === "CROP" ? "APPLIED" : "PENDING",
        }))
      );

      const savedCropRecommendation = savedRecommendations.find(
        (item) => item.type === "CROP"
      );

      expect(savedCropRecommendation?.id).toBe("100");
      expect(savedCropRecommendation?.status).toBe("APPLIED");
    });

    it("should send an empty array when there are no recommendations", () => {
      let completed = false;

      service.synchronizeRecommendations([]).subscribe(() => {
        completed = true;
      });

      const request = httpTestingController.expectOne(
        `${apiUrl}/sync`
      );

      expect(request.request.method).toBe("POST");
      expect(request.request.body).toEqual([]);

      request.flush([]);

      expect(completed).toBe(true);
    });

    it("should use the fallback growth stage when it is missing", () => {
      const recommendations = getRecommendations();

      service
        .synchronizeRecommendations(recommendations)
        .subscribe();

      const request = httpTestingController.expectOne(
        `${apiUrl}/sync`
      );

      expect(
        request.request.body.every(
          (item: { growthStage: string }) =>
            item.growthStage === "WHEAT_GERMINATION"
        )
      ).toBe(true);

      request.flush([]);
    });
  });

  describe("Recommendation status", () => {
    it.each(["APPLIED", "DISMISSED"] as const)(
      "should send the %s status to Backend and use its response",
      (status) => {
        const recommendations = getRecommendations();

        const cropRecommendation = recommendations.find(
          (recommendation) => recommendation.type === "CROP"
        );

        expect(cropRecommendation).toBeDefined();

        let updatedRecommendation: Recommendation | undefined;

        service
          .updateStatus(cropRecommendation!.id, status)
          .subscribe((result) => {
            updatedRecommendation = result;
          });

        const request = httpTestingController.expectOne(
          `${apiUrl}/${cropRecommendation!.id}/status`
        );

        expect(request.request.method).toBe("PATCH");
        expect(request.request.body).toEqual({ status });

        request.flush({
          ...cropRecommendation,
          id: 123,
          status,
        });

        expect(updatedRecommendation?.id).toBe("123");
        expect(updatedRecommendation?.status).toBe(status);
      }
    );
  });
});
