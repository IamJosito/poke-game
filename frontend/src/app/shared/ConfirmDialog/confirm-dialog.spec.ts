import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { ConfirmDialogComponent } from './confirm-dialog';

describe('ConfirmDialogComponent', () => {
  function setup() {
    const fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.componentRef.setInput('heading', 'Sort everything?');
    fixture.componentRef.setInput('message', 'Every box will be rearranged.');
    fixture.componentRef.setInput('confirmLabel', 'Sort all');
    const confirmed = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
    return { fixture, element, confirmed, cancelled, button };
  }

  it('warns with the text it is given', () => {
    const { element } = setup();

    expect(element.querySelector('h2')?.textContent).toContain('Sort everything?');
    expect(element.querySelector('p')?.textContent).toBe('Every box will be rearranged.');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('goes on or cancels', () => {
    const { button, confirmed, cancelled } = setup();

    button('Sort all').click();
    expect(confirmed).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();

    button('Cancel').click();
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it('puts the buttons in the middle when asked to', () => {
    const { fixture, element, button } = setup();
    const row = () => button('Sort all').parentElement!;
    expect(row().classList.contains('justify-end')).toBe(true);

    fixture.componentRef.setInput('centered', true);
    TestBed.tick();

    expect(row().classList.contains('justify-center')).toBe(true);
    expect(row().classList.contains('justify-end')).toBe(false);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows what else is put inside it, before the buttons', () => {
    @Component({
      template: `<app-confirm-dialog heading="Throw away?" message="Choose." confirmLabel="Yes">
        <p data-extra>How many</p>
      </app-confirm-dialog>`,
      imports: [ConfirmDialogComponent],
    })
    class HostComponent {}
    const fixture = TestBed.createComponent(HostComponent);
    TestBed.tick();

    const extra = (fixture.nativeElement as HTMLElement).querySelector('[data-extra]')!;

    expect(extra.nextElementSibling?.querySelectorAll('button')).toHaveLength(2);
  });

  it('cancels with Escape', () => {
    const { element, cancelled } = setup();
    const escape = new Event('cancel', { cancelable: true });

    element.querySelector('dialog')!.dispatchEvent(escape);

    expect(escape.defaultPrevented).toBe(true);
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});
