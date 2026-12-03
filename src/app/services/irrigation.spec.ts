
import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { IrrigationService } from "./irrigation";

describe("IrrigationService", () => {
  let service: IrrigationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient()],
    });

    service = TestBed.inject(IrrigationService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });
});
