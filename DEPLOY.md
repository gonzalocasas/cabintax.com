# Cabin Tax on Cloudflare

The production Worker serves the static Astro build at cabintax.com and handles the report API, private dashboard and incoming privacy email. Public submissions use the managed Turnstile widget. The steps below distinguish local verification from account changes and launch.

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

Run `npm run verify:release` again and inspect the build. Check the production asset directory, the Worker bindings and the absence of private files, source maps and unapproved case pages. Confirm `INTAKE_ENABLED` matches the approved intake state.

## Dashboard access

Protect `cabintax.com/admin` with a self-hosted Cloudflare Access application and a single email allow rule. Set `ACCESS_ISSUER` to the team URL including https, `ACCESS_AUD` to the application audience and `ADMIN_EMAIL` to the allowed address using production Worker secrets. Apply `0005_review.sql` before deploying the dashboard. Check that anonymous requests encounter the Access login and that the owner can see both inboxes. The Worker denies requests without a valid signed identity, including requests for photos and status changes.

## Publish only after approval

Use `npx wrangler deploy --env production --keep-vars` from the verified checkout to publish the site and attach the custom domain. The configuration disables workers.dev and preview URLs. Verify HTTPS, canonical links, the sitemap, the form, cache headers and the intake status. Confirm that the private evidence files and bucket are inaccessible over HTTP.

For Workers Builds, use the existing private repository, root directory, Node 26 and the verified production branch. Use `npm run verify:release` as the build command and `npx wrangler deploy --env production` as the deploy command. Disable non-production builds until preview access and data isolation are configured. A preview must never point at the production inbox.

Before accepting reports, verify that HTTP redirects to HTTPS. Confirm the scheduled job, the privacy contact, the consent text, the production Turnstile configuration, operator access and the moderation process. Use a protected test environment with separate data and synthetic reports. Check a submission, a duplicate retry, a withdrawal and the next private export. Test the photo flow against the Workers Free plan CPU limit of 10 ms per request. Only after owner approval, change the production `INTAKE_ENABLED` value to `true`, rerun verification and deploy. Verify that the status endpoint returns `open`, a submission without a valid challenge is rejected, and a test report can be withdrawn.

## Privacy email

The production `OWNER_ALERTS` binding sends a short notice from `alerts@cabintax.com` to the verified `ADMIN_EMAIL` after a new report is ready. It includes a link to the protected dashboard. Retries do not trigger another notice. Delivery runs in the background and failure leaves the saved report available for review.

Apply `0006_follow_up.sql` before deploying the status page. The Free plan uses status checks for follow-up requests. Leave the `NOTIFICATIONS` email binding and `NOTIFICATION_FROM` unset until outbound mail to passengers is available and approved. The form then hides the opt-in and the Worker rejects submissions containing an email address. When enabled, an explicit request for details can send one notification per opted-in report. The email address stays outside the report JSON and exports.

Cloudflare Email Routing sends privacy@cabintax.com to the Worker. The Worker forwards the original first, then indexes the sender, subject, receipt time and message ID in D1. Message bodies and attachments stay in the destination mailbox. An indexing failure can leave a message in Gmail without a matching inbox entry. Keep the mailbox as the delivery record.

The daily Worker job deletes mail index entries after 180 days, measured from receipt. The office hides expired entries even before cleanup runs. Closing a mail entry only changes its status. The expiry does not delete the original from Gmail.

After approval, apply migration `0004_privacy_mail.sql` to production and deploy the verified build with the direct forwarding rule still active. Set `PRIVACY_FORWARD_TO` through `npx wrangler secret put PRIVACY_FORWARD_TO --env production` using the existing verified destination. Confirm the secret name and the Worker version. Change only the privacy address rule from forwarding directly to invoking the `cabintax` Worker. Verify delivery and the inbox entry with an authorised test message. Restore the direct forwarding action if delivery fails. Keep the personal destination out of source control.

## Operations

- Monitor Worker error rate, CPU, D1 size and query latency, R2 storage, and the daily cleanup job. Keep request bodies, receipt codes and image contents out of logs. Check the backlog of incomplete writes and pending deletions with counts only.
- Review reports in bounded batches using the [private review workflow](README.md). Refresh before relying on a draft. Remove superseded exports and discard drafts containing withdrawn material. Never share individual photos in a joint complaint without separate permission.
- Expiry and withdrawal remove active report data and associated photos. If object deletion fails, the next daily cleanup retries it. D1 recovery snapshots may retain prior metadata. Before restoring any copy, reconcile withdrawals and confirm the photo references still exist. Never expose a restored inbox to public access.
- To pause new intake, set `INTAKE_ENABLED` to `false` and redeploy the verified production configuration. Withdrawal stays available. Record the active Worker version before changes. Confirm database compatibility before rolling back an earlier Worker.
- D1 processes transactions serially per database. Keep images in R2 and watch queueing and storage. Test anticipated peaks in a separate environment with synthetic records before a campaign. A local page test is not a production capacity estimate.

## References

[Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [D1 location](https://developers.cloudflare.com/d1/configuration/data-location/) · [R2 location](https://developers.cloudflare.com/r2/reference/data-location/) · [Turnstile validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) · [Static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
