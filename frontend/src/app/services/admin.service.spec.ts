import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ADMIN_URL, AdminService } from './admin.service';

describe('AdminService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return { service: TestBed.inject(AdminService), http: TestBed.inject(HttpTestingController) };
  }

  it('asks whether this session confirmed the password, and confirms it', async () => {
    const { service, http } = setup();

    const status = firstValueFrom(service.confirmation());
    const statusRequest = http.expectOne(`${ADMIN_URL}/confirm`);
    expect(statusRequest.request.method).toBe('GET');
    statusRequest.flush({ expiresAt: null });
    expect(await status).toEqual({ expiresAt: null });

    const confirm = firstValueFrom(service.confirm('Pikachu-1234'));
    const confirmRequest = http.expectOne(`${ADMIN_URL}/confirm`);
    expect(confirmRequest.request.method).toBe('POST');
    expect(confirmRequest.request.body).toEqual({ password: 'Pikachu-1234' });
    confirmRequest.flush({ expiresAt: '2026-12-07T10:15:00Z' });
    expect(await confirm).toEqual({ expiresAt: '2026-12-07T10:15:00Z' });
    http.verify();
  });

  it('lists the users a page at a time and changes their role', async () => {
    const { service, http } = setup();

    const page = firstValueFrom(service.users('ash', 20));
    const list = http.expectOne((request) => request.url === `${ADMIN_URL}/users`);
    expect(list.request.params.toString()).toBe('query=ash&offset=20&limit=20');
    list.flush({ users: [], total: 0 });
    expect(await page).toEqual({ users: [], total: 0 });

    const change = firstValueFrom(service.changeRole(3, 'TESTER'));
    const put = http.expectOne(`${ADMIN_URL}/users/3/role`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ role: 'TESTER' });
    put.flush(null, { status: 204, statusText: 'No Content' });
    await change;
    http.verify();
  });
});
