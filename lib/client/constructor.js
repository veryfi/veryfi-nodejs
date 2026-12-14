/**
 * Create instance of a Client
 * @class
 * @param {string} client_id Your Veryfi client id
 * @param {string | undefined} client_secret Your Veryfi client secret
 * @param {string | undefined} username Your Veryfi username. Not needed for client-scoped keys (`vrfk_...`); pass `undefined` or `""`.
 * @param {string} api_key Your Veryfi API key. Client-scoped keys (`vrfk_...`, recommended) are sent as
 *   `Authorization: Bearer <key>`; other keys use the legacy `apikey <username>:<key>` format.
 * @param {string} base_url
 * @param {Number} timeout
 */
function Client(
    client_id,
    client_secret,
    username,
    api_key,
    base_url = "https://api.veryfi.com/",
    timeout = 120) {
    this.client_id = client_id;
    this.client_secret = client_secret;
    // username is optional: client-scoped keys (vrfk_...) authenticate as a Bearer token.
    this.username = username || "";
    this.api_key = api_key;
    this.base_url = base_url;
    this.timeout = timeout;
    this.api_version = "v8";
}

module.exports = Client;
