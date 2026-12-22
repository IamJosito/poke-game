import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { AmountPipe } from './amount.pipe';

describe('AmountPipe', () => {
  afterEach(() => localStorage.clear());

  it('writes a quantity as the language of the app does, also after changing it', () => {
    const language = TestBed.inject(LanguageService);
    const pipe = TestBed.runInInjectionContext(() => new AmountPipe());

    language.use('es');
    expect(pipe.transform(1000)).toBe('1.000');
    expect(pipe.transform(982754)).toBe('982.754');
    language.use('en');
    expect(pipe.transform(1000)).toBe('1,000');
  });

  it('writes nothing while there is no quantity, and the zero', () => {
    const pipe = TestBed.runInInjectionContext(() => new AmountPipe());

    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform(0)).toBe('0');
  });
});
