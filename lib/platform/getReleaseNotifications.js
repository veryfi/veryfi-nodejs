const Client = require('../client/constructor');
/**
 * Get release notifications. https://docs.veryfi.com/api/get-release-notifications/
 *
 * Needs a legacy API key: this route doesn't accept client-scoped (vrfk_) keys, so with one
 * the call throws before sending.
 *
 * @memberof Client
 * @param {Object} kwargs Additional request parameters
 * @returns {JSON} Release notifications
 */
Client.prototype.get_release_notifications = async function ({...kwargs} = {}) {
    let endpoint_name = "/release-notifications/";
    let response = await this._request("GET", endpoint_name, {}, kwargs, false, { api_version: "v1", skip_partner: true, client_scoped_key_unsupported: true });
    return response['data'];
}
