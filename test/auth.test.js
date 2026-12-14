/**
 * Test Authorization header selection: legacy `apikey` vs client-scoped Bearer keys.
 */

const Client = require('../lib/client/client.js');
const {expect, describe, test, afterEach} = require("@jest/globals");

describe('Authorization header', () => {
    test('legacy key uses apikey username:key', () => {
        const client = new Client('cid', 'secret', 'user', 'legacykey');
        const headers = client._get_headers();
        expect(headers['Authorization']).toBe('apikey user:legacykey');
        expect(headers['Client-Id']).toBe('cid');
    });

    test('vrfk_ key uses Bearer and needs no username', () => {
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123');
        const headers = client._get_headers();
        expect(headers['Authorization']).toBe('Bearer vrfk_abc123');
        expect(headers['Client-Id']).toBe('cid');
    });

    test('vrfk_ key accepts an empty or null username', () => {
        expect(new Client('cid', 'secret', '', 'vrfk_abc')._get_headers()['Authorization']).toBe('Bearer vrfk_abc');
        expect(new Client('cid', 'secret', null, 'vrfk_abc')._get_headers()['Authorization']).toBe('Bearer vrfk_abc');
    });

    test('vrfk_ key ignores a provided username', () => {
        const client = new Client('cid', 'secret', 'user', 'vrfk_xyz');
        const headers = client._get_headers();
        expect(headers['Authorization']).toBe('Bearer vrfk_xyz');
    });

    test.each([
        ['xvrfk_abc', 'prefix not at the start'],
        ['VRFK_abc', 'prefix is case-sensitive'],
        ['vrfkabc', 'missing underscore'],
    ])('%s is a legacy key (%s)', (api_key) => {
        const client = new Client('cid', 'secret', 'user', api_key);
        expect(client._get_headers()['Authorization']).toBe(`apikey user:${api_key}`);
    });
});

describe('Request headers with a client-scoped key', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        global.fetch = originalFetch;
    });

    test('sends Bearer auth, Client-Id and the request signature', async () => {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({}),
        });
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', 'https://api.example.com/');
        await client._request('POST', '/documents/', {file_url: 'https://example.com/r.png'});

        expect(global.fetch).toHaveBeenCalledTimes(1);
        const headers = global.fetch.mock.calls[0][1].headers;
        expect(headers['Authorization']).toBe('Bearer vrfk_abc123');
        expect(headers['Client-Id']).toBe('cid');
        expect(headers['X-Veryfi-Request-Signature']).toEqual(expect.any(String));
        expect(headers['X-Veryfi-Request-Signature'].length).toBeGreaterThan(0);
        expect(headers['X-Veryfi-Request-Timestamp']).toEqual(expect.any(Number));
    });
});

describe('Client-scoped key route guard', () => {
    const originalFetch = global.fetch;
    const base_url = 'https://api.example.com/';
    const ONLY_USERNAME_AUTH = /this endpoint only accepts username \+ API key auth/;

    function mockFetch() {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({}),
        });
        return global.fetch;
    }

    const bearerClient = () => new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
    const legacyClient = () => new Client('cid', 'secret', 'user', 'legacykey', base_url);

    afterEach(() => {
        global.fetch = originalFetch;
    });

    const blocked = [
        ['get_client_keys', (c) => c.get_client_keys(), 'GET /api/v8/partner/client-keys'],
        ['create_client_keys', (c) => c.create_client_keys(), 'POST /api/v8/partner/client-keys'],
        ['reset_client_keys', (c) => c.reset_client_keys(), 'POST /api/v8/partner/client-keys/reset'],
        ['delete_client_key', (c) => c.delete_client_key(42), 'DELETE /api/v8/partner/client-keys/42'],
        ['get_tls_certificates', (c) => c.get_tls_certificates(), 'GET /api/v8/partner/settings/tls-certificate'],
        ['process_tls_certificate', (c) => c.process_tls_certificate(), 'POST /api/v8/partner/settings/tls-certificate'],
        ['delete_tls_certificate', (c) => c.delete_tls_certificate('cert-1'), 'DELETE /api/v8/partner/settings/tls-certificate/cert-1'],
        ['get_ocr_counts', (c) => c.get_ocr_counts(), 'GET /api/v8/partner/ocr-counts'],
        ['get_release_notifications', (c) => c.get_release_notifications(), 'GET /api/v1/release-notifications'],
    ];

    test.each(blocked)('vrfk_ key on %s throws without calling fetch', async (_name, call, route) => {
        const fetch = mockFetch();
        await expect(call(bearerClient())).rejects.toThrow(
            `Client-scoped (vrfk_) API keys can't call ${route}; this endpoint only accepts username + API key auth.`);
        expect(fetch).not.toHaveBeenCalled();
    });

    test.each(blocked)('legacy key on %s still sends', async (_name, call) => {
        const fetch = mockFetch();
        await call(legacyClient());
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('apikey user:legacykey');
    });

    test.each([
        ['get_api_keys', (c) => c.get_api_keys(), /\/api\/v1\/partner\/settings\/api-keys\/$/],
        ['create_api_key', (c) => c.create_api_key('ci-key'), /\/api\/v1\/partner\/settings\/api-keys\/$/],
        ['get_api_key', (c) => c.get_api_key('k1'), /\/api\/v1\/partner\/settings\/api-keys\/k1\/$/],
        ['update_api_key', (c) => c.update_api_key('k1', {name: 'x'}), /\/api\/v1\/partner\/settings\/api-keys\/k1\/$/],
        ['revoke_api_key', (c) => c.revoke_api_key('k1'), /\/api\/v1\/partner\/settings\/api-keys\/k1\/$/],
        ['rotate_api_key', (c) => c.rotate_api_key('k1'), /\/api\/v1\/partner\/settings\/api-keys\/k1\/rotate\/$/],
        ['get_api_key_permissions', (c) => c.get_api_key_permissions(), /\/api\/v1\/partner\/settings\/api-keys\/available-permissions\/$/],
        ['verify_api_key', (c) => c.verify_api_key(), /\/api\/v1\/partner\/settings\/api-keys\/verify\/$/],
    ])('vrfk_ key on v1 %s still sends', async (_name, call, url) => {
        const fetch = mockFetch();
        await call(bearerClient());
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(url);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('Bearer vrfk_abc123');
    });

    test.each([
        ['get_documents', (c) => c.get_documents(), /\/api\/v8\/partner\/documents\//],
        ['get_document', (c) => c.get_document(11), /\/api\/v8\/partner\/documents\/11\//],
        ['get_tax_lines', (c) => c.get_tax_lines(11), /\/api\/v8\/partner\/documents\/11\/tax-lines\//],
        ['get_blueprints', (c) => c.get_blueprints(), /\/api\/v8\/partner\/blueprints\//],
        ['get_open_api_schema', (c) => c.get_open_api_schema(), /\/api\/v8\/partner\/documents\/schema\//],
    ])('vrfk_ key on v8 %s still sends', async (_name, call, url) => {
        const fetch = mockFetch();
        await call(bearerClient());
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(url);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('Bearer vrfk_abc123');
    });

    test('vrfk_ key on v7 throws without calling fetch', async () => {
        const fetch = mockFetch();
        const client = bearerClient();
        client.api_version = 'v7';
        await expect(client.get_documents()).rejects.toThrow('Client-scoped (vrfk_) API keys only work with API v8');
        expect(fetch).not.toHaveBeenCalled();
    });

    test('vrfk_ key with a per-request v7 override throws without calling fetch', async () => {
        const fetch = mockFetch();
        await expect(bearerClient()._request('GET', '/documents/', {}, {}, false, {api_version: 'v7'}))
            .rejects.toThrow('Client-scoped (vrfk_) API keys only work with API v8');
        expect(fetch).not.toHaveBeenCalled();
    });

    test('vrfk_ key on a v1 route outside api-keys throws without calling fetch', async () => {
        const fetch = mockFetch();
        await expect(bearerClient()._request('GET', '/documents/', {}, {}, false, {api_version: 'v1'}))
            .rejects.toThrow('Client-scoped (vrfk_) API keys only work with API v8 (and the v1 API-key settings endpoints)');
        await expect(bearerClient()._request('GET', '/settings/api-keys-other/', {}, {}, false, {api_version: 'v1'}))
            .rejects.toThrow('only work with API v8');
        expect(fetch).not.toHaveBeenCalled();
    });

    test('legacy key on v7 still sends the request', async () => {
        const fetch = mockFetch();
        const client = legacyClient();
        client.api_version = 'v7';
        await client.get_documents();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v7\/partner\/documents\//);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('apikey user:legacykey');
    });
});
