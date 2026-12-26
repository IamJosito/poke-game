import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { DesignSwatchComponent } from './design-swatch';

describe('DesignSwatchComponent', () => {
  it('draws the colours of the design with the character and the name', () => {
    const fixture = TestBed.createComponent(DesignSwatchComponent);
    fixture.componentRef.setInput('layout', 'pixel');
    fixture.componentRef.setInput('sprite', '/assets/trainers/red.png');
    fixture.componentRef.setInput('name', 'Ash');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector<HTMLElement>('.pg-swatch')!.getAttribute('style')).toContain(
      'linear-gradient',
    );
    expect(element.textContent!.trim()).toBe('Ash');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
