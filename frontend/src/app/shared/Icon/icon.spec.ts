import { TestBed } from '@angular/core/testing';
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import { snapshotHtml } from '../../testing/html';
import { IconComponent } from './icon';

describe('IconComponent', () => {
  function render(flush: boolean) {
    const fixture = TestBed.createComponent(IconComponent);
    fixture.componentRef.setInput('icon', faHouse);
    fixture.componentRef.setInput('flush', flush);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('should draw the icon with a margin, hidden from screen readers', () => {
    const element = render(false);

    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('svg')?.getAttribute('viewBox')).toBe('-51 -51 614 614');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('should draw it edge to edge when flush', () => {
    expect(render(true).querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 512 512');
  });
});
