import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { snapshotHtml } from '../../testing/html';
import { GameFrameComponent } from './game-frame';

@Component({
  imports: [GameFrameComponent],
  template: `
    <app-game-frame
      heading="Combate"
      subtitle="Contra Joven Ramón · Racha ×2"
      [phone]="phone"
      [noBack]="noBack"
      scene="pg-noc"
      label="La escena"
    >
      <button frameEnd type="button">Abandonar</button>
      <div frameScene class="contents"><i data-testid="in-scene"></i></div>
      <p data-testid="in-block">Mensaje</p>
    </app-game-frame>
  `,
})
class HostComponent {
  phone = false;
  noBack = false;
}

describe('GameFrameComponent', () => {
  function setup(phone: boolean, noBack = false) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.phone = phone;
    fixture.componentInstance.noBack = noBack;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('puts the header, the scene and the block in their places on a wide screen', () => {
    const element = setup(false);

    expect(element.querySelector('[data-testid="game-frame"]')!.className).toBe('pg-gd');
    expect(element.querySelector('.pg-gh .pg-title')!.textContent).toBe('Combate');
    expect(element.querySelector('.pg-gh p')!.textContent).toContain('Racha ×2');
    expect(element.querySelector('.pg-gh button')!.textContent).toBe('Abandonar');
    expect(element.querySelector('[data-bt="scene"]')!.classList).toContain('pg-noc');
    expect(element.querySelector('[data-bt="scene"] [data-testid="in-scene"]')).not.toBeNull();
    expect(element.querySelector('.pg-blk [data-testid="in-block"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="back"]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('has no way back on a phone where there is none', () => {
    const element = setup(true, true);
    expect(element.querySelector('.pg-gm h1')!.textContent).toBe('Combate');
    expect(element.querySelector('[data-testid="back"]')).toBeNull();
  });

  it('takes the whole screen on a phone, with the way back next to the title', () => {
    const element = setup(true);

    expect(element.querySelector('[data-testid="game-frame"]')!.className).toBe('pg-gm');
    expect(element.querySelector('[data-testid="back"]')!.getAttribute('href')).toBe('/');
    expect(element.querySelector('.pg-gh h1')!.textContent).toBe('Combate');
    // The subtitle is for wide screens only
    expect(element.querySelector('.pg-gh p')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});

@Component({
  imports: [GameFrameComponent],
  template: `
    <app-game-frame
      heading="Lanzamiento"
      [phone]="false"
      [backButton]="true"
      [backAction]="true"
      scenePosition="20% 80%"
      (back)="backs = backs + 1"
    >
      <div frameOverlay class="pg-ovl" data-testid="overlay"></div>
      <p data-testid="in-block">Mensaje</p>
    </app-game-frame>
  `,
})
class BackHostComponent {
  backs = 0;
}

describe('GameFrameComponent with its own back button', () => {
  it('asks to go back instead of navigating, and places the scene and an overlay', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BackHostComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const back = element.querySelector<HTMLButtonElement>('button[data-testid="back"]')!;
    back.click();
    expect(fixture.componentInstance.backs).toBe(1);
    expect(element.querySelector('a[data-testid="back"]')).toBeNull();
    expect(element.querySelector<HTMLElement>('[data-bt="scene"]')!.style.backgroundPosition).toBe(
      '20% 80%',
    );
    expect(
      element.querySelector('[data-testid="game-frame"] > [data-testid="overlay"]'),
    ).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
