import { z } from 'astro/zod';
import { isCleanPhoto, maxPhotoChars, maxPhotos } from './images.ts';
import { carrierNames } from './airlines.ts';

export const airlines = [...carrierNames, 'Other airline'] as const;
export const fares = [
  'Basic', 'Economy Basic', 'Economy Light', 'Light', 'Standard', 'Regular', 'Classic', 'Flex',
  'Economy', 'Economy MINI', 'Economy Superlight', 'Economy Zero', 'Fly Light', 'Mini',
  'LowFare', 'Saver', 'SKY offer', 'SunLight', 'Other fare',
] as const;
export const retentionDays = 180;
export const consentVersion = 2;
export const consentText = 'I agree that Cabin Tax may review my report and any photos I approved, and include the figures in a joint complaint to an airline or consumer authority.';
export const complaintStages = {
  draft: 'Included in a draft', filed: 'Filed', response: 'Response received', closed: 'Closed',
};
export const detailRequests = {
  fare: 'Which fare did you book, and what cabin baggage did it include?',
  charge: 'What amount and currency did the airline quote or charge, and did you pay it?',
  measurement: 'How did staff measure your bag, and what dimensions or weight did they record?',
  evidence: 'Which records do you have that show the fee or the baggage allowance?',
};

export const stages = ['Check-in', 'Bag drop', 'Boarding gate', 'Other', 'Unsure'] as const;
export const reasons = ['Bag size', 'Bag weight', 'Too many bags', 'Fare allowance', 'Other', 'No reason given', 'Unsure'] as const;
export const outcomes = ['Paid', 'Quoted only', 'No fee'] as const;
export const measures = ['Bag sizer', 'Tape measure', 'Scale', 'Visual check', 'No check', 'Unsure'] as const;
export const responses = ['No complaint yet', 'Awaiting reply', 'Refund refused', 'Partial refund', 'Full refund', 'Other reply'] as const;
export const evidence = ['Payment receipt', 'Booking confirmation', 'Baggage tag', 'Photos of bag or measurements', 'Airline reply'] as const;
export const currencies = ['EUR', 'CHF', 'GBP', 'USD', 'PLN', 'CZK', 'DKK', 'NOK', 'SEK', 'HUF', 'RON', 'TRY', 'ISK', 'RSD', 'ALL', 'BAM', 'BGN', 'MKD', 'UAH', 'MDL'] as const;

const name = z.string().trim().min(2).max(60).regex(/^[\p{L}\p{N}][\p{L}\p{N} .&'()-]*$/u);
const airport = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const size = z.number().positive().max(300);
export const reportSchema = z.strictObject({
  version: z.literal(1),
  id: z.uuidv4(),
  airline: name,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).refine(value => value >= '1900-01' && value <= new Date().toISOString().slice(0, 7)),
  departure: airport.optional(),
  destination: airport.optional(),
  fare: name.optional(),
  stage: z.enum(stages),
  reason: z.enum(reasons),
  check: z.enum(measures),
  outcome: z.enum(outcomes),
  amount: z.number().positive().max(999999).multipleOf(0.01).optional(),
  currency: z.enum(currencies).optional(),
  dimensionsCm: z.tuple([size, size, size]).optional(),
  weightKg: z.number().positive().max(100).optional(),
  response: z.enum(responses),
  evidence: z.array(z.enum(evidence)).max(evidence.length).refine(items => new Set(items).size === items.length),
  photos: z.array(z.string().max(maxPhotoChars).refine(isCleanPhoto)).max(maxPhotos).optional(),
  complaintPermission: z.boolean(),
}).refine(report => report.outcome === 'No fee'
  ? report.amount === undefined && report.currency === undefined
  : report.amount !== undefined && report.currency !== undefined,
  { path: ['amount'], message: 'Enter the amount and currency for the fee.' }
).refine(report => report.outcome === 'Paid' || !report.response.endsWith('refund'),
  { path: ['response'], message: 'A refund requires a payment.' });

export type Report = z.infer<typeof reportSchema>;

// Older local files can include free-text airline and fare names and a destination.
// The inbox accepts only the structured fields offered by the current form.
export const submissionSchema = z.strictObject({
  receipt: z.uuidv4(),
  challenge: z.string().min(1).max(2048).optional(),
  followUp: z.strictObject({
    email: z.email().max(254),
    permission: z.literal(true),
  }).optional(),
  consentVersion: z.union([z.literal(1), z.literal(consentVersion)]),
  report: reportSchema.safeExtend({
    airline: z.enum(airlines),
    fare: z.enum(fares).optional(),
    destination: z.never().optional(),
    complaintPermission: z.literal(true),
  }),
}).refine(data => (!data.report.photos?.length && !data.followUp) || data.consentVersion === consentVersion);
export const withdrawalSchema = z.strictObject({ receipt: z.uuidv4() });

export function saveFile(filename: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
