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

describe('API version guard for client-scoped keys', () => {
    const originalFetch = global.fetch;
    const base_url = 'https://api.example.com/';

    function mockFetch() {
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({}),
        });
        return global.fetch;
    }

    afterEach(() => {
        global.fetch = originalFetch;
    });

    test('vrfk_ key on v7 throws without calling fetch', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
        client.api_version = 'v7';
        await expect(client.get_documents()).rejects.toThrow('Client-scoped (vrfk_) API keys only work with API v8');
        expect(fetch).not.toHaveBeenCalled();
    });

    test('vrfk_ key with a per-request v7 override throws without calling fetch', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
        await expect(client._request('GET', '/documents/', {}, {}, false, {api_version: 'v7'}))
            .rejects.toThrow('Client-scoped (vrfk_) API keys only work with API v8');
        expect(fetch).not.toHaveBeenCalled();
    });

    test('vrfk_ key on v8 sends the request', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
        await client.get_documents();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(/^https:\/\/api\.example\.com\/api\/v8\/partner\/documents\//);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('Bearer vrfk_abc123');
    });

    test('vrfk_ key still sends the v1 API-key settings call', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
        await client.verify_api_key();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/partner\/settings\/api-keys\/verify\//);
    });

    test('vrfk_ key on release notifications throws without calling fetch', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', undefined, 'vrfk_abc123', base_url);
        await expect(client.get_release_notifications())
            .rejects.toThrow("Client-scoped (vrfk_) API keys can't call GET /release-notifications/; use a legacy API key");
        expect(fetch).not.toHaveBeenCalled();
    });

    test('legacy key on release notifications still sends the request', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', 'user', 'legacykey', base_url);
        await client.get_release_notifications();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/release-notifications\//);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('apikey user:legacykey');
    });

    test('legacy key on v7 still sends the request', async () => {
        const fetch = mockFetch();
        const client = new Client('cid', 'secret', 'user', 'legacykey', base_url);
        client.api_version = 'v7';
        await client.get_documents();
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v7\/partner\/documents\//);
        expect(fetch.mock.calls[0][1].headers['Authorization']).toBe('apikey user:legacykey');
    });
});
