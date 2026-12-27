import { reportSchema, saveFile, type Report } from '../src/content/report';

const files = document.querySelector<HTMLInputElement>('#files')!;
const airline = document.querySelector<HTMLSelectElement>('#airline')!;
const status = document.querySelector<HTMLElement>('#status')!;
const rows = document.querySelector<HTMLElement>('#rows')!;
const draft = document.querySelector<HTMLElement>('#draft')!;
const download = document.querySelector<HTMLButtonElement>('button')!;
const review = document.querySelector<HTMLElement>('#review')!;
let reports: Report[] = [];
let revision = 0;

function countBy(items: Report[], key: 'stage' | 'reason' | 'currency' | 'check') {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = item[key];
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Array.from(counts, ([value, count]) => value + ' (' + count + ')').join(', ');
}

function updateDraft() {
  const selected = Array.from(rows.querySelectorAll<HTMLInputElement>('input:checked'), input => reports[Number(input.value)]);
  download.disabled = selected.length < 2;
  if (download.disabled) {
    draft.textContent = 'Select at least two eligible reports for the same airline.';
    return;
  }
  const paid = selected.filter(item => item.outcome === 'Paid');
  const quoted = selected.filter(item => item.outcome === 'Quoted only');
  const refunded = paid.filter(item => item.response.endsWith('refund')).length;
  const receipts = paid.filter(item => item.evidence.includes('Payment receipt')).length;
  const months = selected.map(item => item.month).sort();
  const period = months[0] === months.at(-1) ? months[0] : months[0] + ' to ' + months.at(-1);
  draft.textContent = [
    'Request for review of ' + airline.selectedOptions[0].textContent + ' cabin baggage practices',
    'We ask you to review the disclosure and application of cabin baggage fees on European flights. We received ' + selected.length + ' passenger reports for ' + period + '.',
    'Passengers reported paying a fee in ' + paid.length + ' cases, receiving a quote without paying in ' + quoted.length + ' cases and facing no fee in ' + (selected.length - paid.length - quoted.length) + ' cases. ' + refunded + ' reported a full or partial refund.',
    paid.length ? 'Payments by currency and number of reports: ' + countBy(paid, 'currency') + '. In ' + receipts + ' cases, passengers said they had a payment receipt.' : '',
    'Stage of travel: ' + countBy(selected, 'stage') + '.',
    'Reason given by staff: ' + countBy(selected, 'reason') + '.',
    'How staff checked bags: ' + countBy(selected, 'check') + '.',
    'These accounts come from passengers who chose to report their experiences. They describe the selected incidents and cannot establish the frequency of these practices across all flights.',
    'Please explain how passengers can find the applicable fee before booking, how staff assess bags and how a passenger can obtain a written record of the measurements and tariff used. We would welcome a written response.',
  ].filter(Boolean).join('\n\n');
}

function showRows() {
  rows.replaceChildren();
  reports.forEach((report, index) => {
    if (report.airline.toLowerCase() !== airline.value) return;
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = String(index);
    input.disabled = !report.complaintPermission || report.airline === 'Other airline';
    const detail = [
      report.month, report.departure, report.destination, report.fare, report.stage, report.reason, report.check,
      report.outcome, report.amount, report.currency, report.response,
      report.evidence.join(', ') || 'No records listed',
      !report.complaintPermission ? 'Permission absent' : report.airline === 'Other airline' ? 'Airline unspecified' : 'Permission recorded',
    ].filter(Boolean).join(' · ');
    label.append(input, detail);
    rows.append(label);
    if (report.photos?.length) {
      const gallery = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = 'Review ' + report.photos.length + ' redacted photo(s) privately';
      gallery.append(title);
      report.photos.forEach((photo, number) => {
        const image = document.createElement('img');
        image.src = 'data:image/jpeg;base64,' + photo;
        image.alt = 'Passenger evidence ' + (number + 1);
        gallery.append(image);
      });
      rows.append(gallery);
    }
  });
  updateDraft();
}

files.addEventListener('change', async () => {
  const batch = ++revision;
  review.hidden = true;
  reports = [];
  rows.replaceChildren();
  draft.textContent = '';
  download.disabled = true;
  status.textContent = 'Reading files…';
  const incoming = new Map<string, Report>();
  const duplicates = new Set<string>();
  let invalid = 0;
  for (const file of Array.from(files.files ?? [])) {
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('Oversized file');
      const parsed = JSON.parse(await file.text());
      const batchReports = (Array.isArray(parsed) ? parsed : [parsed]).map(item => reportSchema.parse(item));
      for (const item of batchReports) {
        const key = item.id.toLowerCase();
        if (incoming.has(key)) duplicates.add(key);
        incoming.set(key, item);
      }
    } catch {
      invalid++;
    }
  }
  if (batch !== revision) return;
  // A second version may revoke consent. Leave both out until the owner resolves it.
  for (const key of duplicates) incoming.delete(key);
  reports = Array.from(incoming.values());
  const airlines = new Map(reports.map(report => [report.airline.toLowerCase(), report.airline]));
  airline.replaceChildren(...Array.from(airlines, ([value, name]) => new Option(name, value)));
  status.textContent = reports.length + ' valid reports. ' + invalid + ' invalid files. ' + duplicates.size + ' repeated IDs excluded for review.';
  review.hidden = !reports.length;
  showRows();
});

airline.addEventListener('change', showRows);
rows.addEventListener('change', updateDraft);
download.addEventListener('click', () => saveFile('joint-complaint-draft.txt', draft.textContent!, 'text/plain'));
