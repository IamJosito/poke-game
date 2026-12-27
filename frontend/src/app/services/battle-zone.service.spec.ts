import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { battleZones } from '../testing/battle-zones';
import { BattleZoneService, ZONES_URL } from './battle-zone.service';

describe('BattleZoneService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(BattleZoneService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('asks for the zones', () => {
    const { service, http } = setup();
    const next = vi.fn();
    service.zones().subscribe(next);
    const zones = battleZones(22);
    http.expectOne({ url: ZONES_URL, method: 'GET' }).flush(zones);
    expect(next).toHaveBeenCalledWith(zones);
  });

  it('says that the open zones have been seen', () => {
    const { service, http } = setup();
    const next = vi.fn();
    service.see().subscribe(next);
    http.expectOne({ url: `${ZONES_URL}/seen`, method: 'POST' }).flush(null);
    expect(next).toHaveBeenCalledOnce();
  });
});
