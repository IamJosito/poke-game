import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  it('offers a link to the Pokédex', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HomeComponent);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/pokedex');
    expect(fixture.nativeElement.innerHTML).toMatchSnapshot();
  });
});
