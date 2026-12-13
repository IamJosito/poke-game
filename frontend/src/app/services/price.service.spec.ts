import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ADMIN_PRICES_URL, PRICES_URL, PriceService } from './price.service';

describe('PriceService', () => {
  it('reads the changed prices, and lets an admin see and change every one', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(PriceService);
    const http = TestBed.inject(HttpTestingController);

    service.changed().subscribe();
    service.all().subscribe();
    service.change('ball', 'net-ball', 'sell', 0).subscribe();

    http.expectOne(PRICES_URL);
    http.expectOne(ADMIN_PRICES_URL);
    const change = http.expectOne(`${ADMIN_PRICES_URL}/ball/net-ball`);
    expect(change.request.method).toBe('PUT');
    expect(change.request.body).toMatchSnapshot();
    http.verify();
  });
});
