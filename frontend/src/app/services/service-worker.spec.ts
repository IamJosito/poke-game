/// <reference types="node" />
import { readFileSync } from 'node:fs';

const SPRITE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png';

type Listener = (event: object) => void;

/** Runs `public/sw.js` against a fake worker scope */
function startWorker(fetch: () => Promise<Response>) {
  const listeners: Record<string, Listener> = {};
  const stored = new Map<string, Response>();
  const cache = {
    match: async (url: string) => stored.get(url)?.clone(),
    put: vi.fn(async (url: string, response: Response) => void stored.set(url, response)),
  };
  const scope = {
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn().mockResolvedValue(undefined) },
  };
  const network = vi.fn(fetch);
  new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(
    scope,
    { open: async () => cache },
    network,
  );

  /** What the worker answers to a request, or `undefined` when it leaves it alone */
  const request = (url: string, method = 'GET') => {
    let answer: Promise<Response> | undefined;
    listeners['fetch']({
      request: { url, method },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer;
  };

  return { listeners, scope, cache, network, request };
}

describe('service worker', () => {
  it('takes over the page as soon as it is installed', () => {
    const { listeners, scope } = startWorker(async () => new Response());

    listeners['install']({});
    listeners['activate']({ waitUntil: vi.fn() });

    expect(scope.skipWaiting).toHaveBeenCalled();
    expect(scope.clients.claim).toHaveBeenCalled();
  });

  it('downloads each image only once', async () => {
    const { network, request } = startWorker(async () => new Response('png'));

    expect(await (await request(SPRITE))!.text()).toBe('png');
    expect(await (await request(SPRITE))!.text()).toBe('png');

    expect(network.mock.calls).toMatchSnapshot();
  });

  it('does not keep failed downloads', async () => {
    const { cache, request } = startWorker(async () => new Response('', { status: 404 }));

    expect((await request(SPRITE))!.status).toBe(404);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('shows the image even when it cannot be stored', async () => {
    const { cache, request } = startWorker(async () => new Response('png'));
    cache.put.mockRejectedValue(new Error('quota'));

    expect(await (await request(SPRITE))!.text()).toBe('png');
  });

  it('leaves every other request alone', () => {
    const { request } = startWorker(async () => new Response());

    expect(request('https://pokeapi.co/api/v2/pokemon?limit=151')).toBeUndefined();
    expect(request('/api/captures')).toBeUndefined();
    expect(request(SPRITE, 'HEAD')).toBeUndefined();
  });
});
