import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { REPUTATION_URL, ReputationService } from './reputation.service';

describe('ReputationService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(ReputationService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('asks for the reputation of the account', () => {
    const { service, http } = setup();
    const answers: unknown[] = [];
    service.reputation().subscribe((reputation) => answers.push(reputation));

    const request = http.expectOne(REPUTATION_URL);
    expect(request.request.method).toBe('GET');
    const reputation = { level: 2, points: 30, next: 100, locked: false, saved: 10 };
    request.flush(reputation);
    expect(answers).toEqual([reputation]);
  });

  it('tells the server the streak of the story is lost', () => {
    const { service, http } = setup();
    service.resetStreak().subscribe();

    const request = http.expectOne(`${REPUTATION_URL}/streak/reset`);
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
    http.verify();
  });
});
