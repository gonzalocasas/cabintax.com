# Cabin Tax project plan

## Live service

As of 28 December 2026, [Cabin Tax](https://cabintax.com/) accepts passenger reports. The [status page](https://cabintax.com/report/status/) uses the private code issued at submission. The [owner dashboard](https://cabintax.com/admin) shows reports and privacy mail. Passengers check for requests for details on the status page. Passenger email notifications are off on the Workers Free plan.

## Public website

Help passengers compare the cost of taking a bag on European flights. Start with published fare rules, practical advice and a private reporting form.

- [x] Protect private files before starting development.
- [x] Build a static Astro site with an airline comparison, passenger guide and editorial standards.
- [ ] Review a first design using ivory paper, black type, orange ink and an illustrated bag. Two other directions for review are a monochrome newspaper with annotated documents or a blue and white field guide with measured diagrams.
- [x] Check each fare against the operating airline's rules. Date the comparison and distinguish under-seat allowance, overhead baggage and charges at the airport.
- [x] Compare European entry fares with a public Usury score based on cabin limits. Show the breakdown and airline sources.
- [ ] Revisit complaint weighting once enough reviewed reports have permission for aggregate use. Publish the sample threshold and weighting before changing the score.
- [x] Test layout, keyboard navigation, links and the production build.
- [x] Publish the approved site, data controller and privacy and corrections contact.
- [ ] Configure Workers Builds and protected previews after approval.
- [x] Make passenger reporting the main action. Let passengers save a structured report and choose whether their experience can count towards a joint complaint.
- [x] Build an offline reviewer for private files and draft a complaint from selected reports for one airline.
- [x] Implement and test the local submission endpoint, consent, rate limiting, receipt, withdrawal and private review.
- [x] Add client-side photo selection, opaque redaction, metadata removal and a required preview check. Limit each report to three approved copies.
- [x] Prepare the Cloudflare release with static assets, private D1 and R2 bindings, Turnstile, migrations, bounded exports and separate local and release builds. See [DEPLOY.md](DEPLOY.md).
- [x] Test local retry, withdrawal during an upload, cleanup after a failed deletion, the closed release configuration and static page traffic.
- [ ] Complete the Swiss and EU privacy review, including consent wording, recipients, backup locations and the handling of missed identifiers. Check restored data against withdrawals before using it.
- [ ] Test photo submissions across mobile devices and supported formats. Measure Worker CPU use with three photos near the size limit and document the moderation process.
- [x] Verify the Cloudflare account and zone, provision EU D1 and private R2 storage and apply the database migrations.
- [x] Publish the site with submissions paused, attach the custom domain and verify the HTTPS pages and closed API.
- [x] Enable Cloudflare’s Always Use HTTPS and verify redirects on the live site.
- [x] Confirm the 180-day R2 lifecycle rule, configure Turnstile and verify submission and withdrawal with synthetic data.
- [x] Enable public submissions with owner approval. Verify that a live test report reaches D1 and disappears from review after withdrawal.
- [x] Restrict the dashboard to the owner through Cloudflare Access and verify the sign-in redirect. Review redacted photos on demand and save review decisions in D1.
- [x] Route privacy mail through the Worker to the verified inbox. Confirm incoming messages appear in the private mail index.
- [x] Deploy private status checks, complaint progress and requests for details. Add status tabs and pagination to both dashboard inboxes and retain the airline filter across report tabs.
- [x] Notify the verified owner when a new report is ready for review. Keep the notification limited to a dashboard link.
- [ ] Verify an end-to-end notification delivery test with an authorised recipient before enabling passenger alerts.
- [ ] Enable optional follow-up emails once outbound delivery to passengers is available and approved.
- [ ] Require separate permission and review before publishing individual records.

## Joint complaints

Use the same fields for every incident. Check the relevant fare and policy at the time of travel. Compare like cases by airline, stage, reason and whether a fee was paid. Record what passengers say they hold separately from documents actually reviewed.

Review each report for consent, repeat submissions, withdrawals and possible identification. Use only the agreed aggregate details in the draft. Review the recipient's remit, evidence and wording before seeking approval to send. Record the complaint reference and any replies. For a follow-up, distinguish new reports from those already included.

## Consumer outreach

Prepare policy questions, consumer organisation correspondence and editorial material in parallel. Check jurisdiction and sources before approaching regulators. Obtain approval for each external message. Keep any personal evidence private unless the passenger specifically approves a redacted disclosure. Record responses and distinguish individual outcomes from changes to published policy.
