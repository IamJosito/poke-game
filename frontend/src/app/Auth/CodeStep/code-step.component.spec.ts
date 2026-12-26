import { TestBed } from '@angular/core/testing';
import { CodeStepComponent } from './code-step.component';

describe('CodeStepComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(CodeStepComponent);
    fixture.componentRef.setInput('email', 'ash@example.com');
    fixture.componentRef.setInput('resendAt', Date.now() + 60_000);
    fixture.componentRef.setInput('backLabel', 'auth.editDetails');
    const verified = vi.fn();
    fixture.componentInstance.verify.subscribe(verified);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const boxes = () => [...element.querySelectorAll<HTMLInputElement>('input')];
    /** Types in a box and lets the page follow, as every key does */
    const type = async (index: number, value: string) => {
      boxes()[index].value = value;
      boxes()[index].dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const values = () =>
      boxes()
        .map((box) => box.value)
        .join('');
    return { fixture, element, boxes, type, values, verified };
  }

  it('moves to the next box with every digit and ignores what is not a digit', async () => {
    const { boxes, type, values } = await setup();

    await type(0, '4');
    expect(document.activeElement).toBe(boxes()[1]);
    await type(1, 'x');
    expect(values()).toBe('4');
    await type(1, '8');
    expect(values()).toBe('48');
  });

  it('spreads a pasted code over the boxes and sends it', async () => {
    const { fixture, element, boxes, verified } = await setup();
    const paste = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => '12 34-56' } });

    boxes()[0].dispatchEvent(paste);
    await fixture.whenStable();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(paste.defaultPrevented).toBe(true);
    expect(boxes().map((box) => box.value)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(verified).toHaveBeenCalledWith('123456');
  });

  it('goes back a box with Backspace and moves with the arrows', async () => {
    const { fixture, boxes, type, values } = await setup();
    await type(0, '1');
    await type(1, '2');

    boxes()[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(values()).toBe('1');
    expect(document.activeElement).toBe(boxes()[1]);

    boxes()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(document.activeElement).toBe(boxes()[0]);
    boxes()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(document.activeElement).toBe(boxes()[1]);
  });

  it('does not send an incomplete code', async () => {
    const { fixture, element, type, verified } = await setup();
    await type(0, '12');

    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(verified).not.toHaveBeenCalled();
    expect(element.querySelector('[data-testid="code-feedback"]')!.textContent).toContain('6');
  });
});
