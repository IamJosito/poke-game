import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { storeSession } from '../testing/session';
import { TrainerCardPageComponent } from './trainer-card-page.component';

describe('TrainerCardPageComponent', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(TrainerCardPageComponent);
    TestBed.tick();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('is a page of its own with the way back next to its title', () => {
    const { element } = setup();

    expect(element.querySelector('.pg-ph h1')?.textContent).toBe('Trainer card');
    expect(element.querySelector('.pg-ph a')?.getAttribute('href')).toBe('/');
    expect(element.querySelector('app-trainer-card')).not.toBeNull();
  });

  it('goes back to the main menu when what it holds closes', async () => {
    const { fixture } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    fixture.componentInstance['leave']();

    expect(navigate).toHaveBeenCalledWith('/');
  });
});
