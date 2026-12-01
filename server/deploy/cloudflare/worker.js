// A domain of your own for the shared dashboard on Cloud Run (docs/sharing.md).
// Cloud Run maps custom domains only in a few regions, and Cloudflare can't
// rewrite the Host header Cloud Run routes by; this Worker passes each request
// on to the service's own address instead, cookies and all.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The page posts its key: never over plain http.
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
      return Response.redirect(url, 301);
    }
    const target = new URL(url.pathname + url.search, env.ORIGIN);
    // Nothing is cached on the way: a new deploy shows at once, and the house's
    // data never sits in Cloudflare's cache.
    return fetch(new Request(target, request), { cache: 'no-store' });
  },
};
