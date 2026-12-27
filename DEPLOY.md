# Cabin Tax on Cloudflare

The production Worker serves the static Astro build at cabintax.com and handles only /api/* requests. Public intake is off. The steps below distinguish local verification from account changes and launch.

## Verify locally

Use Node 26 LTS and the npm lockfile. Run `npm ci` on a clean checkout, then `npm run verify:release`. This runs Astro checks, the Worker tests, a production asset scan and a Wrangler dry run. It requires no Cloudflare login. The production assets go to `dist-release/` and the dry-run bundle goes to `.wrangler/release/`. Neither folder belongs in Git.

For local submissions, run `npm run db:local`, `npm run build` and `npm run preview`. Use only synthetic test reports. The local bindings and report database are independent of production. To inspect the closed release on loopback, use `npx wrangler dev --env production --local --ip 127.0.0.1 --port 8790`. Verify that `/api/reports` returns `{"code":"closed"}`, the public site works and the unapproved case URLs return 404.

## Account preparation

After owner approval, authenticate interactively with `npx wrangler login` and check `npx wrangler whoami`. Verify the active cabintax.com zone, the account, any existing Worker and custom domain, and the intended private repository. Check the existing DNS records before attaching a route. Keep credentials in Cloudflare or a local credential store.

The production environment uses the EU jurisdiction for both stores. D1 jurisdiction is set at creation. Use an existing resource only if its account, jurisdiction and purpose match. The production binding uses the verified database UUID in `env.production.d1_databases`. Do not copy the local ID.

The production database and bucket already exist and the migrations have run. Use the creation commands only for new, approved resources. Obtain explicit approval for the 180-day R2 deletion rule before applying it.

```sh
npx wrangler d1 create cabintax-reports-eu --jurisdiction eu
npx wrangler r2 bucket create cabintax-evidence-eu --jurisdiction eu
npx wrangler r2 bucket lifecycle add cabintax-evidence-eu expire-evidence reports/ --expire-days 180 --jurisdiction eu
npx wrangler d1 migrations apply REPORTS --env production --remote
npx wrangler d1 migrations list REPORTS --env production --remote
```

Keep the R2 bucket private with public access disabled. The lifecycle rule backs up Worker deletion. Confirm its presence, the D1 jurisdiction, the applied migrations and the restricted reviewer permissions in the dashboard. Store only the redacted copies in R2. The service needs no public bucket, access key in the browser or public inbox endpoint.

## Prepare the release

Set the public build variables `PUBLIC_DATA_CONTROLLER` and `PUBLIC_PRIVACY_CONTACT` to the approved controller and monitored address. Review the published privacy page, retention and withdrawal wording. The browser keeps submission disabled if either value is missing. Confirm the corrections channel.

Create a managed Turnstile widget for cabintax.com. Use the real production site key and secret in the production Worker. Enter these through Cloudflare or through the prompts from `wrangler secret put` after the initial closed deployment. Never include the secret in a build variable or client code. The Worker requires both keys to open intake and checks the returned hostname and action. Test the widget in a restricted environment before opening reports.

Run `npm run verify:release` again and inspect the build. Check the production asset directory, the Worker bindings and the absence of private files, source maps and unapproved case pages. Confirm `INTAKE_ENABLED` is `false`.

## Publish only after approval

Use `npx wrangler deploy --env production` from the verified checkout to publish the closed site and attach the custom domain. The configuration disables workers.dev and preview URLs. Verify HTTPS, canonical links, the sitemap, the form, cache headers and the closed endpoint. Confirm that the private evidence files and bucket are inaccessible over HTTP.

For Workers Builds, use the existing private repository, root directory, Node 26 and the verified production branch. Use `npm run verify:release` as the build command and `npx wrangler deploy --env production` as the deploy command. Disable non-production builds until preview access and data isolation are configured. A preview must never point at the production inbox.

Before accepting reports, verify that HTTP redirects to HTTPS. Confirm the scheduled job, the privacy contact, the consent text, the production Turnstile configuration, operator access and the moderation process. Use a protected test environment with separate data and synthetic reports. Check a submission, a duplicate retry, a withdrawal and the next private export. Test the photo flow against the Workers Free plan CPU limit of 10 ms per request. Only after owner approval, change the production `INTAKE_ENABLED` value to `true`, rerun verification and deploy. Verify that the status endpoint returns `open`, a submission without a valid challenge is rejected, and a test report can be withdrawn.

## Operations

- Monitor Worker error rate, CPU, D1 size and query latency, R2 storage, and the daily cleanup job. Keep request bodies, receipt codes and image contents out of logs. Check the backlog of incomplete writes and pending deletions with counts only.
- Review reports in bounded batches using the [private review workflow](README.md). Refresh before relying on a draft. Remove superseded exports and discard drafts containing withdrawn material. Never share individual photos in a joint complaint without separate permission.
- Expiry and withdrawal remove active report data and associated photos. If object deletion fails, the next daily cleanup retries it. D1 recovery snapshots may retain prior metadata. Before restoring any copy, reconcile withdrawals and confirm the photo references still exist. Never expose a restored inbox to public access.
- To pause new intake, set `INTAKE_ENABLED` to `false` and redeploy the verified production configuration. Withdrawal stays available. Record the active Worker version before changes. Confirm database compatibility before rolling back an earlier Worker.
- D1 processes transactions serially per database. Keep images in R2 and watch queueing and storage. Test anticipated peaks in a separate environment with synthetic records before a campaign. A local page test is not a production capacity estimate.

## References

[Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [D1 location](https://developers.cloudflare.com/d1/configuration/data-location/) · [R2 location](https://developers.cloudflare.com/r2/reference/data-location/) · [Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) · [Static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
