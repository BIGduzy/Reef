/**
 * Sends a request to the local Reef server and returns its JSON response
 *
 * Rejects with the server's error message, and the HTTP status as `status`, when the server
 * refuses the request.
 *
 * @param {string} url URL of the request
 * @param {Object} [options] Method and JSON body of the request (if any)
 * @param {string} [options.method] HTTP method, GET by default
 * @param {Object} [options.body] Body to send as JSON
 * @param {AbortSignal} [options.signal] Gives the request up (if any)
 * @returns {Promise<Object>}
 */
export async function serverRequest(
  url,
  { method = "GET", body, signal, client } = {},
) {
  const init = body
    ? {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(client && { "X-Reef-Client": client }),
        },
        body: JSON.stringify(body),
        signal,
      }
    : { method, signal };
  const response = await fetch(url, init);
  const result = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(result.error ?? response.statusText), {
      status: response.status,
    });
  }
  return result;
}
