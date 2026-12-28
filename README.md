# Cabin Tax

An independent guide to cabin baggage fees on European flights. The site compares entry fares, checks packed bag dimensions in the browser and helps passengers document charges.

## Local development

Use Node 26 LTS and npm. Run `npm ci` followed by `npm run dev` and open the local URL printed by Astro. Run `npm run check` for type checks, `npm run build` to generate the static site and `npm run preview` to review the build.

## Passenger reports

The report form asks for a travel month, airline, charge, reason, checks and outcome. The departure airport, fare and measurements are optional. Passengers can list supporting records and attach up to three redacted photo excerpts. Passengers use the same private code at `/report/status/` and `/report/withdraw/`. The code travels in the request body. Status checks show review and complaint progress and any request for more details.

### Photo evidence

The browser reads one local image at a time. Passengers select a region, then cover details with opaque rectangles. Native face and barcode detection runs where supported. A locally bundled QR detector also checks for a code. These checks can miss text, faces, barcodes and other identifiers. Require a visual check of the final copy. No remote recognition service receives the original.

Only the selected pixels are drawn onto a new canvas. The browser flattens the masks, resizes, encodes a JPEG and strips metadata. The preview, optional local copy and submitted report use the same JPEG bytes. The Worker checks the file structure, size and dimensions and rejects additional metadata or trailing data. It cannot prove that a person or custom client removed every identifier. Review each photo privately and discard reports with identifying details. Keep images out of complaint drafts and public records.

D1 stores structured reports and private object references. R2 stores the approved excerpts in one private object per report. Each image is limited to 320 KiB and 1440 pixels per side. The reviewer displays images only when a reviewer opens the evidence section. A withdrawal removes the report from the inbox before deleting its object. Failed deletions are retried during cleanup.

### Local end-to-end preview

1. Run `npm run db:local` to apply pending migrations locally. Run `npm run build` after changes to the Astro pages.
2. Run `npm run preview` and visit `http://127.0.0.1:8787/report/`. This starts the local Worker and enables test submissions. Use synthetic data. Wrangler's local explorer can inspect test data. Keep the server on loopback.
3. Confirm permission to submit. The browser generates a private withdrawal code. Save it, then try `/report/withdraw/` to remove the report. A repeated submission with the same code and payload returns the original success. The database stores only a digest of the code.
4. The Astro-only preview from `npm run dev` offers a local download when the API is unavailable. The production setting for intake defaults to off.

### Private dashboard

The Worker serves `/admin` behind Cloudflare Access. The dashboard reads D1 directly and checks the signed Access token, application audience, issuer and allowed email before every action. Both inboxes use status tabs and pages of 20 entries. The airline filter applies across report tabs. Open **Complaint and follow-up** to request details or update the complaint stage of a reviewed report. A passenger can reply with the displayed reference while keeping their private code secret.

### Offline complaint drafting

Run `npm run inbox` to export the latest ten active local reports with photos to `.private/inbox-local.json`. Use `npm run review` to build the offline reviewer at `.private/review.html`. Open it directly in a browser and select the fresh export. The public API has no list or read route.

The production CLI requires authorised Cloudflare access. Use `npm run inbox -- --remote` for up to 250 reports without images or `npm run inbox -- --remote --photos` for ten with evidence. Add the printed `--before=...` cursor for the next batch. The tool writes each page to a separate file under `.private/`. Select the relevant files together in the reviewer. For local data, use `npm run inbox -- --metadata-only` for the larger batch.

The reviewer validates files, excludes repeated IDs and disables selection without consent or an identified airline. Check provenance, withdrawals, duplicate incidents and reidentification risk before selecting reports for one airline. The draft uses aggregate counts and requires at least two reports. Closing the page clears its batch. Refresh the export before each use, including immediately before sending a complaint. Replace old files and delete obsolete drafts. Withdrawals clear the report data and leave a digest to prevent a retry restoring it.

### Private email inbox

Run `npm run db:local` and `npm run office` to open the local privacy inbox. Use the private loopback link printed in the terminal. Stop the server with Ctrl+C. The link expires when the server stops. The inbox shows the latest 100 entries in each view and lets you mark requests in progress, resolve them or reopen them. The Gmail link searches the first signed-in Google account by message ID, or by sender when no ID is available.

For a local test, start `npx wrangler dev --local --ip 127.0.0.1 --var PRIVACY_FORWARD_TO:office@example.test` after building the site. Use Wrangler’s simulated email handler at `/cdn-cgi/local/email` with synthetic mail addressed to privacy@cabintax.com.

The local email inbox remains available with `npm run office -- --remote` and authorised Wrangler access. The server only listens on loopback and reads D1 using the CLI. Keep the private link out of shared logs and messages. See [DEPLOY.md](DEPLOY.md) for the delivery setup.

### Before enabling collection

Confirm the controller, contact details, storage location, consent text and retention plan with the owner. Finish the privacy review before collecting passenger data. See [DEPLOY.md](DEPLOY.md) for provisioning and the launch sequence. Reports expire from review after 180 days. Cloudflare D1 recovery can retain earlier versions for 7 or 30 days depending on plan. Restrict restores and reconcile withdrawals before using restored copies.

Sources for the privacy review include the [Swiss FDPIC information duty](https://www.edoeb.admin.ch/en/duty-to-provide-information), [EU guidance on consent](https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/legal-grounds-processing-data_en) and [Cloudflare D1 backup documentation](https://developers.cloudflare.com/d1/reference/time-travel/).

## Editorial workflow

Update the validated airline data in `src/content/policies.ts` after checking the linked carrier pages. Record the check date and specify the circumstances of each fee. The comparison and bag checker share the same limits.

Keep case drafts, source records and personal correspondence in private storage. Any future public case needs separate permission and a review for identifying details. Record corrections and airline replies on the relevant case. See [PLAN.md](PLAN.md) and [AGENTS.md](AGENTS.md).

## Publication

The local build writes to `dist/`. Run `npm run verify:release` to type-check, test, build the production site in `dist-release/`, scan its assets and perform a Wrangler dry run. The production asset check rejects case pages. Obtain owner approval before connecting the repository, publishing the build, changing DNS or opening submissions.
