import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { routes } from '../app.routes';
import { LanguageService } from './language.service';
import { TranslatedTitleStrategy } from './translated-title.strategy';

@Component({ template: '' })
class EmptyComponent {}

describe('TranslatedTitleStrategy', () => {
  afterEach(() => localStorage.clear());

  it('titles every page in the current language', async () => {
    const pages = routes.filter(({ title }) => title);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(pages.map(({ path, title }) => ({ path, title, component: EmptyComponent }))),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      ],
    });
    const router = TestBed.inject(Router);
    const language = TestBed.inject(LanguageService);
    const title = TestBed.inject(Title);
    const titles: string[] = [];

    for (const { path } of pages) {
      language.use('en');
      await router.navigateByUrl(`/${path}`);
      const english = title.getTitle();
      language.use('es');
      await language.ready();
      TestBed.tick();
      titles.push(`${english} / ${title.getTitle()}`);
    }

    expect(titles).toMatchSnapshot();
  });
});
