# Deploy Atelier Browser

This service packages the validated tabbed Scramjet prototype with its own Wisp relay. It runs separately from the desktop and cloud storage. Publishing it does not switch the live desktop automatically.

[Deploy the browser on Render](https://render.com/deploy?repo=https://github.com/victorofsec/Atelier-WEBOS)

1. Sign in to Render and open the deployment link.
2. Review the `atelier-browser` service. The blueprint selects the **Free** plan and Docker runtime.
3. Deploy and wait for the service to become **Live**.
4. Open its HTTPS `onrender.com` URL and verify that GitHub opens inside a tab.
5. Use that service URL as the desktop browser endpoint. Keep it on a different origin from the desktop so proxied pages cannot access desktop files or account storage.

Render supplies `RENDER_EXTERNAL_URL` automatically. No Wisp URL, API key, database, or DNS change is required. `ATELIER_ORIGIN` defaults to `https://atelier.run.place`; change it if the desktop moves. A custom service domain also requires setting `PUBLIC_ORIGIN` to that exact HTTPS origin.

For manual Render setup, create a Docker Web Service from this repository, set root directory `browser-service`, Dockerfile `./Dockerfile`, Free plan, and health check `/healthz`.

The free service sleeps after 15 idle minutes and may take approximately a minute to wake. Bandwidth and resource quotas apply. See [Render's current free-plan documentation](https://render.com/docs/free). Auto-deployment is off: select **Manual Deploy** when updating this service.

## Local build and verification

Requires Node 24 and npm:

```sh
cd browser-service
npm ci
npm run build
npm test
npm start
```

Open `http://127.0.0.1:6769`. Tests verify static assets, host and relay-origin rejection, Wisp handshake, and an actual certificate-validated HTTPS request to GitHub. They do not establish account-login compatibility. The engine uses stable Scramjet 2.1.0 with controller 0.1.0 and upstream default compatibility flags. Google account acceptance must still be verified interactively.

## Isolation and limits

- Service and desktop must use distinct origins.
- Frames cannot open native popups or navigate the outer desktop.
- The relay accepts only its configured browser origin and HTTP ports 80/443; direct IP, private-network, loopback, and UDP destinations are disabled.
- At most 32 relay sockets and 128 streams per Wisp connection. These caps limit concurrency, not total bandwidth.
- Origin checks restrict browser clients; they are not authentication against arbitrary non-browser clients. This deployment is a public browser relay. Monitor hosting quotas before opening access to a large audience.
- Desktop cloud credentials are never passed to this service. Engine cookies are managed by the browser engine, separately from the desktop.

## Source and licensing

This directory is licensed under AGPL-3.0-only; see `LICENSE`. The browser's **Source** link exposes this directory and upstream sources. Exact npm dependencies and integrity hashes are in `package-lock.json`. Build with `npm ci && npm run build`; source modifications are in `src/`, and the relay is `server.mjs`.

Upstream projects: [Scramjet and controller](https://github.com/MercuryWorkshop/scramjet), [CurlTransport](https://github.com/MercuryWorkshop/CurlTransport), [libcurl.js](https://github.com/ading2210/libcurl.js), and [wisp-js](https://github.com/MercuryWorkshop/wisp-js). Retain their licenses when redistributing.

## Browser compatibility

YouTube watch pages and Shorts use the original site through Scramjet, without conversion to standalone embeds. Playback remains dependent on upstream proxy compatibility and YouTube accepting the relay's requests; a 403 is not silently retried through another player. Google login and Gmail loading are separate compatibility checks.

The service worker holds proxy requests during controller reconnection after worker suspension, instead of letting them fall through to the static server as 404s. Reconnection times out with a retryable 503; account cookies are not cleared.

With the desktop dependencies installed, `node test-ui-local.mjs` verifies internal tabs, original YouTube routes and popup handling in a DOM harness. `npm test` includes service-worker restart routing tests. These checks do not verify authenticated Gmail or actual video playback.

### Chromium view-transition workaround

YouTube's original UI is retained, with view-transition animations skipped using the workaround recommended by a Scramjet maintainer in [issue #222](https://github.com/MercuryWorkshop/scramjet/issues/222). The native transition object and update callback remain intact. This addresses the reported Chromium crash path, not video-server 403 responses.

The Diagnostics button displays local, in-memory request counts grouped by a fixed list of service hosts (all others are grouped together). It records neither complete URLs nor headers, bodies, cookies or error messages. It sends nothing to a telemetry server. Pending counts end when response headers arrive; they do not prove completion of a streamed response. Gmail loading is still under investigation.

### Comparing connections

Diagnostics offers an optional Epoxy connection over the same Wisp relay. Switching retains controller cookies and tabs, reloads only the current tab and can be reverted to libcurl. This is a compatibility experiment, not a bypass for upstream 403 responses: the relay's outbound IP does not change. At most one initialized instance of each transport is retained per browser session.

Stream diagnostics now count active, completed, failed and cancelled response bodies, without reading or retaining their contents. The wrapper honors backpressure. Runtime errors are counted using a fixed set of exception types; messages and stack traces are not retained. Active streams can legitimately be long-lived, so their presence alone does not establish a fault.

### Page-owned frame targets

The tab integration delegates `window.open` targeting an existing frame (including `_self`, `_parent` and `_top`) to Scramjet's own implementation, preserving the returned window handle. Links and forms targeting existing frames are not redirected to Atelier tabs. New popup windows still stay inside Atelier, and the outer iframe retains its popup restriction. This fixes target handling in the integration; Gmail startup still requires validation with an authenticated session.

### Gmail execution trace

Diagnostics includes per-tab counters for Gmail's database-open outcomes, worker creation/errors, blocked resources/policy events and controller request errors. Instrumentation is limited to mail.google.com documents; it observes the operations performed by the page without opening or deleting any database. It records no database names, data, error messages, stacks or worker URLs. Counts are cumulative for the tab lifetime. This is diagnostic instrumentation, not a confirmed Gmail compatibility fix.

Gmail-only `captureErrors` instrumentation also counts exceptions handled by page code. The engine's default error dump is replaced with fixed technical categories; messages and stack traces are not logged. Other origins, including Google sign-in and YouTube, retain their existing flags. Synchronous XHR requests are counted without changing their behavior. Caught exceptions may be intentional feature probes and do not alone prove the cause of the loading failure.

The Gmail trace retains up to 20 unique TypeError/ReferenceError signatures. Only strict JavaScript identifiers from standard missing-variable/property errors and numeric stack positions are retained. Script URLs are reduced to fixed categories; arbitrary error text, function names and full stacks are discarded. These signatures locate failures but do not distinguish intentional feature probes from fatal startup errors on their own.
