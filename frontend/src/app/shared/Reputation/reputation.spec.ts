import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { REPUTATION_URL, REWARDS_URL } from '../../services/reputation.service';
import { CaptureStore } from '../../store/capture.store';
import { snapshotHtml } from '../../testing/html';
import { rewardList } from '../../testing/reputation';
import { storeSession } from '../../testing/session';
import { ReputationComponent } from './reputation';

describe('ReputationComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(session = true) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      imports: [ReputationComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureStore, useValue: { reload: vi.fn() } },
      ],
    });
    // The dialog is loaded when first opened
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(ReputationComponent);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    return { fixture, http, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the level of the account and opens the rewards when pressed', async () => {
    const { fixture, http, element } = await setup();
    http.expectOne(REPUTATION_URL).flush({ level: 3, points: 40, next: 120 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('[data-level]')!.textContent).toBe('Lv. 3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('[data-testid="reputation"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('[data-reputation]')).not.toBeNull();
    http.expectOne(REWARDS_URL).flush(rewardList());

    element.querySelector<HTMLElement>('[data-close-x]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-reputation]')).toBeNull();
  });

  it('shows nothing and asks for nothing without an account', async () => {
    const { fixture, http, element } = await setup(false);
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="reputation"]')).toBeNull();
    http.expectNone(REPUTATION_URL);
  });
});
