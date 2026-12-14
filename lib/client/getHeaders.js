const Client = require('../client/constructor');

// Client-scoped API keys start with this prefix and authenticate as a Bearer token (no username).
const BEARER_KEY_PREFIX = "vrfk_";

/**
 * Whether the configured API key is a client-scoped key (`vrfk_` prefix, Bearer auth).
 * @private
 * @return {Boolean}
 */
Client.prototype._is_client_scoped_key = function () {
    return typeof this.api_key === "string" && this.api_key.startsWith(BEARER_KEY_PREFIX);
}

/**
 * Prepares the headers needed for a request.
 * @private
 * @param {Boolean} has_files Are there any files to be submitted as binary
 * @return {Object} Dictionary with headers
 */
Client.prototype._get_headers = function (has_files = false) {
    // Client-scoped keys (vrfk_ prefix) use Bearer auth; all others use the legacy apikey format.
    const authorization = this._is_client_scoped_key()
        ? `Bearer ${this.api_key}`
        : `apikey ${this.username}:${this.api_key}`;
    let final_headers = {
        "User-Agent": "Node.js Veryfi-Nodejs/1.7.0",
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Client-Id": this.client_id,
        "Authorization": authorization,
    };
    if (has_files) {
        final_headers["Content-Type"] = "multipart/form-data";
    }
    return final_headers;
}
