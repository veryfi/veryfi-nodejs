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
