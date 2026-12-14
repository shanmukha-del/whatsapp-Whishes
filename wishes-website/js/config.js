/**
 * Wishes Website Configuration
 * Update HOST_API_URL to your deployed Host Backend URL when deploying separately
 * (e.g., https://vemu-host-api.onrender.com).
 * When running locally, defaults to http://localhost:5000.
 */
window.WISHES_CONFIG = {
  HOST_API_URL: (function () {
    const params = new URLSearchParams(window.location.search);
    const apiOverride = params.get('api');
    if (apiOverride) return apiOverride.replace(/\/+$/, '');
    if (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      return 'http://localhost:5000';
    }
    return 'https://vemu-host-portal.onrender.com';
  })(),
};
