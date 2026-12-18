import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { copyOf } from '../testing/captures';
import { COPIES_URL } from './capture.service';
import { TrainingService } from './training.service';

describe('TrainingService', () => {
  it('posts the training of a copy and returns the copy and the balance', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const body = {
      points: [1, 0, 0, 0, 0, 0],
      moves: ['tackle', null, null, null],
      nature: 'bold',
      ability: 'static',
    };
    const answer = vi.fn();

    TestBed.inject(TrainingService).train(7, body).subscribe(answer);
    const request = TestBed.inject(HttpTestingController).expectOne(`${COPIES_URL}/7/training`);
    request.flush({ copy: copyOf({ id: 7 }), balance: { pokedollars: 10, shinyTokens: 0 } });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    expect(answer).toHaveBeenCalledWith({
      copy: expect.objectContaining({ id: 7 }),
      balance: { pokedollars: 10, shinyTokens: 0 },
    });
  });
});
