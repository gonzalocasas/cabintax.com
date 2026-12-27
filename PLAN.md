# Cabin Tax project plan

## Public website

Help passengers compare the cost of taking a bag on European flights. Start with published fare rules, practical advice and a private reporting form.

- [x] Protect private files before starting development.
- [x] Build a static Astro site with an airline comparison, passenger guide and editorial standards.
- [ ] Review a first design using ivory paper, black type, orange ink and an illustrated bag. Two other directions for review are a monochrome newspaper with annotated documents or a blue and white field guide with measured diagrams.
- [x] Check each fare against the operating airline's rules. Date the comparison and distinguish under-seat allowance, overhead baggage and charges at the airport.
- [x] Compare European entry fares with a public Usury score based on cabin limits. Show the breakdown and airline sources.
- [ ] Revisit complaint weighting once enough reviewed reports have permission for aggregate use. Publish the sample threshold and weighting before changing the score.
- [x] Test layout, keyboard navigation, links and the production build.
- [ ] Confirm a corrections contact. Review the proposed public material and obtain separate approval for publication.
- [ ] Configure Workers Builds and protected previews after approval.
- [x] Make passenger reporting the main action. Let passengers save a structured report and choose whether their experience can count towards a joint complaint.
- [x] Build an offline reviewer for private files and draft a complaint from selected reports for one airline.
- [x] Implement and test the local submission endpoint, consent, rate limiting, receipt, withdrawal and private review.
- [x] Add client-side photo selection, opaque redaction, metadata removal and a required preview check. Limit each report to three approved copies.
- [x] Prepare the Cloudflare release with static assets, private D1 and R2 bindings, Turnstile, migrations, bounded exports and separate local and release builds. See [DEPLOY.md](DEPLOY.md).
- [x] Test local retry, withdrawal during an upload, cleanup after a failed deletion, the closed release configuration and static page traffic.
- [ ] Before enabling photo intake publicly, confirm the storage region, file limits, moderation process and how to handle any missed identifiers. Test mobile devices and supported formats.
- [ ] Confirm the controller and rights contact, consent wording, recipients, hosting and backup locations, withdrawal process and retention period. Check restored data against withdrawals before using it. Complete Swiss and EU privacy review and obtain owner approval before public collection.
- [x] Verify the Cloudflare account and zone, provision EU D1 and private R2 storage and apply the database migrations.
- [x] Publish the site with submissions paused, attach the custom domain and verify the HTTPS pages and closed API.
- [ ] Enable the HTTP to HTTPS redirect and verify it before accepting reports.
- [ ] Confirm the R2 lifecycle rule, configure Turnstile and verify the inbox and withdrawal flow with synthetic data before opening public submissions.
- [ ] Require separate permission and review before publishing individual records.

## Joint complaints

Use the same fields for every incident. Check the relevant fare and policy at the time of travel. Compare like cases by airline, stage, reason and whether a fee was paid. Record what passengers say they hold separately from documents actually reviewed.

Review each report for consent, repeat submissions, withdrawals and possible identification. Use only the agreed aggregate details in the draft. Review the recipient's remit, evidence and wording before seeking approval to send. Record the complaint reference and any replies. For a follow-up, distinguish new reports from those already included.

## Consumer outreach

Prepare policy questions, consumer organisation correspondence and editorial material in parallel. Check jurisdiction and sources before approaching regulators. Obtain approval for each external message. Keep any personal evidence private unless the passenger specifically approves a redacted disclosure. Record responses and distinguish individual outcomes from changes to published policy.
