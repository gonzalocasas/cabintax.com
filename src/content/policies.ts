import { z } from 'astro/zod';
import { carrierNames } from './airlines';

const dimensions = z.tuple([z.int().positive(), z.int().positive(), z.int().positive()]);
const policy = z.object({
  name: z.enum(carrierNames),
  fare: z.string().min(1),
  personal: dimensions.optional(),
  weight: z.int().positive().optional(),
  combined: z.int().positive().optional(),
  allowance: z.enum(['Extra', 'Included', 'Single']),
  overhead: dimensions,
  overheadWeight: z.int().positive(),
  fee: z.string().min(1).optional(),
  conditions: z.string().min(1),
  source: z.url(),
  fees: z.url().optional(),
});

export const checked = '27 December 2026';
const entries = z.array(policy).parse([
  {
    name: 'SWISS', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60–110',
    conditions: 'SWISS charges by route to put a non-compliant cabin bag in the hold at check-in or the gate. On Basic, buy an overhead bag online up to two hours before departure.',
    source: 'https://www.swiss.com/ch/en/prepare/economy-basic',
    fees: 'https://www.swiss.com/ch/en/prepare/baggage/hand-baggage',
  },
  {
    name: 'Ryanair', fare: 'Basic', personal: [40, 30, 20], allowance: 'Extra',
    overhead: [55, 40, 20], overheadWeight: 10, fee: '€70–75',
    conditions: 'The fee applies to a bag larger than 55 × 40 × 20 cm at the gate if the airline accepts it for the hold. Ryanair may refuse the bag. Priority & 2 Cabin Bags adds an overhead bag.',
    source: 'https://help.ryanair.com/hc/en-gb/articles/12888036565521-Ryanair-s-Bag-Policy',
    fees: 'https://www.ryanair.com/content/ryanair/gb/en/useful-info/help-centre/fees.tab-content.html',
  },
  {
    name: 'easyJet', fare: 'Standard', personal: [45, 36, 20], weight: 15, allowance: 'Extra',
    overhead: [56, 45, 25], overheadWeight: 15, fee: '£60',
    conditions: 'easyJet lists this gate charge for a large cabin bag without an allowance. It travels in the hold. Include wheels and handles when measuring and make sure you can lift the bag yourself.',
    source: 'https://www.easyjet.com/en/help/baggage/cabin-bags',
  },
  {
    name: 'Lufthansa', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60–110',
    conditions: 'Lufthansa charges by route for non-compliant bags placed in the hold at check-in or the gate. Economy Light includes an overhead bag. Some frequent flyers also get one on Basic.',
    source: 'https://www.lufthansa.com/de/en/carry-on-baggage',
  },
  {
    name: 'Aegean Airlines', fare: 'Light', allowance: 'Single',
    overhead: [56, 45, 25], overheadWeight: 8,
    conditions: 'Choose one personal item or one cabin bag. The dimensions shown apply to Airbus aircraft. On turboprops the cabin bag limit is 55 × 40 × 23 cm.',
    source: 'https://en.aegeanair.com/travel-info/travelling-with-aegean/fares-classes/compare-fare-classes/',
  },
  {
    name: 'Aer Lingus', fare: 'Saver', personal: [40, 30, 20], allowance: 'Extra',
    overhead: [55, 40, 24], overheadWeight: 10, fee: '€35',
    conditions: 'On European flights, drop off the 10 kg bag at check-in for free. Bringing it to the gate without a cabin allowance costs €35 and the bag travels in the hold.',
    source: 'https://www.aerlingus.com/localized/en/modals/baggage-information.html',
  },
  {
    name: 'Air Corsica', fare: 'Economy', allowance: 'Included',
    overhead: [55, 35, 25], overheadWeight: 12,
    conditions: 'The 12 kg limit applies on Airbus A320 aircraft. On ATR 72 flights it falls to 8 kg. A small accessory such as a handbag or laptop must fit under the seat, except in exit rows.',
    source: 'https://www.aircorsica.com/questions-reponses.html?question=combien-de-bagages-sont-autorises-en-cabine',
    fees: 'https://www.aircorsica.com/questions-reponses.html?question=quels-sont-le-poids-et-les-dimensions-maximum-d-un-bagage-en-cabine',
  },
  {
    name: 'Air Dolomiti', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'The fare includes a personal item. Buy the larger cabin bag online before your flight.',
    source: 'https://www.airdolomiti.it/tariffa-economy-basic',
  },
  {
    name: 'Air Europa', fare: 'Economy', personal: [40, 30, 15], allowance: 'Included',
    overhead: [55, 35, 25], overheadWeight: 10,
    conditions: 'If space runs out, the airline may check your compliant cabin bag into the hold for free.',
    source: 'https://www.aireuropa.com/us/en/aea/travel-information/baggage/carry-on-luggage.html',
  },
  {
    name: 'Air France', fare: 'Basic', personal: [40, 30, 15], combined: 12, allowance: 'Extra',
    overhead: [55, 35, 25], overheadWeight: 12,
    conditions: 'Where Basic is available, add a cabin bag to your booking for a fee. The 12 kg limit covers both items together.',
    source: 'https://www.airfrance.fr/en/information/bagages/bagage-cabine-soute',
    fees: 'https://armenia.airfrance.com/information/bagages/bagages-supplementaires-plus-grands-plus-lourds',
  },
  {
    name: 'Air Montenegro', fare: 'Economy', allowance: 'Single',
    overhead: [55, 40, 20], overheadWeight: 8,
    conditions: 'One cabin bag is included. The airline gives 55 × 40 × 20 cm as an example. The three sides together must total at most 115 cm and the bag must fit the sizer. Only specific accessories are allowed in addition.',
    source: 'https://www.airmontenegro.com/en/baggage/',
  },
  {
    name: 'Air Serbia', fare: 'Economy Light', weight: 4, allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'The airline gives a 4 kg weight limit for the small item under the seat. Its baggage guide lists examples such as a purse or laptop bag.',
    source: 'https://www.airserbia.com/en/explore/services/baggage',
  },
  {
    name: 'airBaltic', fare: 'Economy MINI', personal: [40, 30, 15], weight: 8, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 12, combined: 12,
    conditions: 'The personal item alone can weigh up to 8 kg. Adding a heavy cabin bag raises the combined allowance to 12 kg and includes priority boarding.',
    source: 'https://www.airbaltic.com/en/baggage/cabin-baggage',
  },
  {
    name: 'Austrian Airlines', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60–110',
    conditions: 'Buy a carry-on online up to two hours before departure. The gate charge for putting a bag outside the allowance in the hold depends on the route.',
    source: 'https://www.austrian.com/de/en/plan/tariffs/economy-basic',
  },
  {
    name: 'British Airways', fare: 'Economy Basic', personal: [40, 30, 15], weight: 23, allowance: 'Included',
    overhead: [56, 45, 25], overheadWeight: 23,
    conditions: 'Each bag can weigh up to 23 kg. You must be able to lift the larger bag into the overhead locker yourself.',
    source: 'https://www.britishairways.com/content/en/information/baggage-essentials',
  },
  {
    name: 'Brussels Airlines', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60–110',
    conditions: 'Buy a carry-on online up to two hours before departure. The airline charges by route for bags outside the allowance sent to the hold at the gate.',
    source: 'https://www.brusselsairlines.com/be/en/plan-your-trip/economy-basic',
  },
  {
    name: 'Bulgaria Air', fare: 'Economy', personal: [40, 30, 15], combined: 12, allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 10,
    conditions: 'On the airline’s own flights, the cabin bag can weigh up to 10 kg. With a handbag or laptop, the two items together must stay within 12 kg.',
    source: 'https://air.bg/en/baggage-policy',
  },
  {
    name: 'Condor', fare: 'Economy Zero', personal: [40, 30, 15], weight: 6, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'On short and medium routes, Economy Zero includes one small bag. You can add a cabin bag for a fee. Check the operating airline on partner flights.',
    source: 'https://www.condor.com/eu/fly-enjoy/travel-classes/economy/short-and-medium-haul-routes.jsp',
    fees: 'https://www.condor.com/de-de/informationen-services/klassen-tarife/economy-class/',
  },
  {
    name: 'Edelweiss', fare: 'Economy', personal: [40, 30, 15], allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'In addition to the cabin bag, you can bring a handbag, laptop bag or shoulder bag within the smaller dimensions.',
    source: 'https://www.flyedelweiss.com/language-masters/en/home/prepare/baggage/free-baggage/hand-baggage.html',
  },
  {
    name: 'Eurowings', fare: 'Basic', personal: [40, 30, 25], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60',
    conditions: 'The gate fee applies when a bag exceeds the dimensions permitted for your booking. You can add the large cabin bag to Basic in advance.',
    source: 'https://www.eurowings.com/en/information/baggage/hand-baggage-policy.html',
  },
  {
    name: 'Finnair', fare: 'Economy Superlight', personal: [40, 30, 15], combined: 8, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€60–140',
    conditions: 'The gate fee depends on the destination and applies to an unbooked cabin bag or one over the size or weight limit. Some Finnair Plus members get a carry-on free.',
    source: 'https://www.finnair.com/at-en/baggage-on-finnair-flights/carry-on-baggage',
  },
  {
    name: 'FLYONE', fare: 'Light', personal: [40, 30, 20], weight: 7, allowance: 'Extra',
    overhead: [55, 40, 25], overheadWeight: 10, fee: '€80–210',
    conditions: 'For FLYONE Moldova (5F), the airline lists this gate fee for bags over the allowance. Other FLYONE operators have different rules. A large cabin bag comes with higher fares.',
    source: 'https://flyone.eu/en/How-to-book/Fare-Families',
    fees: 'https://flyone.eu/en/Before-flights/Baggage',
  },
  {
    name: 'Iberia', fare: 'Economy', personal: [40, 30, 15], allowance: 'Included',
    overhead: [56, 40, 25], overheadWeight: 10,
    conditions: 'The personal item goes under the seat. The airline includes pockets, wheels and handles when measuring the cabin bag.',
    source: 'https://agencias.iberia.com/en-us/informacion-viaje/equipajes/hand-baggage/',
  },
  {
    name: 'Iberia Express', fare: 'Economy', allowance: 'Included',
    overhead: [56, 40, 25], overheadWeight: 10,
    conditions: 'The airline allows a personal item such as a small handbag in addition to the cabin bag. It recommends dropping the cabin bag at check-in for free.',
    source: 'https://www.iberiaexpress.com/en/general-info/passenger-information/before-you-go/baggage/hand-baggage',
  },
  {
    name: 'Icelandair', fare: 'Economy Light', personal: [40, 30, 15], allowance: 'Included',
    overhead: [55, 40, 20], overheadWeight: 10,
    conditions: 'Economy Light includes a cabin bag and a personal item. Checked baggage costs extra.',
    source: 'https://www.icelandair.com/en-ie/support/terms-and-conditions/optional-service-and-fees/',
  },
  {
    name: 'ITA Airways', fare: 'Economy Basic', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'Add the cabin bag up to two hours before departure. Light, Comfort and Flex include it.',
    source: 'https://www.ita-airways.com/gb/en/book-and-prepare/travel-information/baggage/carry-on-baggage',
  },
  {
    name: 'Jet2', fare: 'Standard', personal: [40, 30, 20], allowance: 'Included',
    overhead: [56, 45, 25], overheadWeight: 10, fee: '£45 / €55',
    conditions: 'The airport price is for an extra overhead bag beyond the included cabin bag and under-seat item.',
    source: 'https://www.jet2.com/en/faqs/?category=baggage-allowances-and-fees&topic=baggage-and-sports-equipment',
  },
  {
    name: 'KLM', fare: 'Basic', personal: [40, 30, 15], combined: 12, allowance: 'Extra',
    overhead: [55, 35, 25], overheadWeight: 12,
    conditions: 'Where Basic is available, you can buy one overhead bag. The 12 kg allowance covers both bags together.',
    source: 'https://www.klm.com/information/baggage/hand-baggage-allowance',
    fees: 'https://www.klm.com/information/legal/extra-options/extra-baggage',
  },
  {
    name: 'KM Malta Airlines', fare: 'Economy Basic', personal: [40, 34, 18], allowance: 'Extra',
    overhead: [55, 40, 25], overheadWeight: 10, fee: '€45',
    conditions: 'The Priority 10 bundle adds a cabin bag. If a bag exceeds the cabin limits and needs to go in the hold, the airport rate for up to 15 kg is €45 on Basic.',
    source: 'https://passaggi.kmmaltairlines.com/en/baggage-information/cabin-baggage-allowance',
    fees: 'https://passaggi.kmmaltairlines.com/en/baggage-information/extra-baggage-overweight-baggage-fees',
  },
  {
    name: 'LOT', fare: 'Economy', personal: [40, 35, 12], weight: 2, allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'On short and medium routes, the 2 kg limit applies to the personal item. The cabin bag has its own 8 kg limit.',
    source: 'https://www.lot.com/gb/en/journey/baggage/short-haul-baggage',
  },
  {
    name: 'Luxair', fare: 'Economy', personal: [40, 30, 20], allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€75',
    conditions: 'Luxair charges at the gate for cabin baggage exceeding 55 × 40 × 23 cm, regardless of fare.',
    source: 'https://www.luxair.lu/en/information/cabin-baggage',
  },
  {
    name: 'Norwegian', fare: 'LowFare', personal: [40, 30, 20], combined: 10, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 10,
    conditions: 'Buy an overhead bag online for each flight. Both bags together must stay within 10 kg.',
    source: 'https://www.norwegian.com/en/booking/booking-information/our-ticket-types/',
    fees: 'https://www.norwegian.com/en/booking/booking-information/optional-service-charges/',
  },
  {
    name: 'Pegasus', fare: 'Light', personal: [40, 30, 15], weight: 3, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'On international and North Cyprus flights, Light includes a 3 kg under-seat item. You can add a cabin bag if space is available. Domestic flights have different rules.',
    source: 'https://www.flypgs.com/en/useful-info/info-about-flights/general-rules',
    fees: 'https://www.flypgs.com/en/pegasus-baggage-allowance',
  },
  {
    name: 'SAS', fare: 'Economy Light', personal: [40, 30, 15], allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8, fee: '€45–50',
    conditions: 'Within Europe, Economy Light includes one under-seat bag of up to 18 litres. The airport price for adding a carry-on is €45 within Scandinavia and €50 on routes such as Athens. Flights outside Europe include the larger bag.',
    source: 'https://www.flysas.com/be-en/travel-info/ticket-types/regular',
    fees: 'https://www.flysas.com/en/travel-info/baggage/carry-on',
  },
  {
    name: 'SKY express', fare: 'SKY offer', personal: [40, 30, 15], allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'SKY offer includes a personal item under the seat and one 8 kg cabin bag in the overhead locker.',
    source: 'https://www.skyexpress.gr/en/sky-experience/before-fly/fare-types',
  },
  {
    name: 'SunExpress', fare: 'SunLight', personal: [40, 30, 20], weight: 4, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'SunLight includes a 4 kg personal item. To carry a trolley on board, buy the hand baggage option.',
    source: 'https://www.sunexpress.com/en-gb/information/luggage-info/hand-baggage',
  },
  {
    name: 'TAP Air Portugal', fare: 'Economy', personal: [40, 30, 15], weight: 2, allowance: 'Included',
    overhead: [55, 40, 25], overheadWeight: 10, fee: '€70',
    conditions: 'This low-season gate charge for excess hand baggage applies to routes such as France, Germany and Switzerland. It varies by destination and season.',
    source: 'https://www.flytap.com/en-es/information/baggage/hand-baggage',
  },
  {
    name: 'Transavia', fare: 'Basic', personal: [40, 30, 20], combined: 10, allowance: 'Extra',
    overhead: [55, 40, 25], overheadWeight: 10, fee: '€60',
    conditions: 'Transavia charges €60 to check an unbooked cabin bag at the airport. Bags exceeding size or weight limits at the gate can cost €70 or more.',
    source: 'https://www.transavia.com/help/en-nl/baggage/cabin-baggage/how-much-to-bring',
    fees: 'https://www.transavia.com/help/en-eu/baggage/cabin-baggage/cabin-bag-fees',
  },
  {
    name: 'Turkish Airlines', fare: 'Economy', personal: [40, 30, 15], weight: 4, allowance: 'Included',
    overhead: [55, 40, 23], overheadWeight: 8,
    conditions: 'Economy includes one personal item up to 4 kg and one cabin bag up to 8 kg.',
    source: 'https://www.turkishairlines.com/en-in/any-questions/free-baggage/baggage-calculator/',
  },
  {
    name: 'Volotea', fare: 'Basic', personal: [40, 30, 20], combined: 10, allowance: 'Extra',
    overhead: [55, 40, 25], overheadWeight: 10, fee: '€65',
    conditions: 'Priority boarding adds a cabin bag. Volotea lists this fee per passenger per flight for bringing a cabin bag without priority boarding.',
    source: 'https://www.volotea.com/en/your-booking/add-luggage/',
    fees: 'https://assets.volotea.com/en/service-fees',
  },
  {
    name: 'Vueling', fare: 'Fly Light', personal: [40, 30, 20], allowance: 'Extra',
    overhead: [55, 40, 20], overheadWeight: 10, fee: '€60–75',
    conditions: 'At the gate, an oversized under-seat bag costs €60–75 per item per flight to check. A bag exceeding 55 × 40 × 20 cm costs €110–140.',
    source: 'https://help.vueling.com/hc/en-gb/articles/19798835176081-Hand-Luggage-Allowance-Cabin-bags-allowance',
  },
  {
    name: 'Widerøe', fare: 'Mini', personal: [40, 30, 15], combined: 8, allowance: 'Extra',
    overhead: [55, 40, 20], overheadWeight: 8,
    conditions: 'Mini includes a small bag. You can add a cabin bag in My Trips. The combined limit for all cabin baggage is 8 kg.',
    source: 'https://help.wideroe.no/hc/en-gb/articles/29531904831378-Baggage-Rules',
  },
  {
    name: 'Wizz Air', fare: 'Basic', personal: [40, 30, 20], weight: 10, allowance: 'Extra',
    overhead: [55, 40, 23], overheadWeight: 10,
    conditions: 'WIZZ Priority adds an overhead trolley bag. Each of the two bags can weigh up to 10 kg.',
    source: 'https://www.wizzair.com/en-gb/help-centre/booking-information-and-services/baggage/baggage-allowance',
  },
]);

if (new Set(entries.map(entry => entry.name)).size !== carrierNames.length || entries.length !== carrierNames.length) {
  throw new Error('Each airline needs exactly one entry fare.');
}

function rate(entry: z.infer<typeof policy>) {
  const overhead = { Extra: 5, Single: 2, Included: 0 }[entry.allowance];
  const litres = entry.personal && entry.personal.reduce((volume, side) => volume * side, 1) / 1000;
  const size = !litres ? 0 : litres <= 18 ? 3 : litres <= 24 ? 2 : litres <= 30 ? 1 : 0;
  const limit = entry.weight ?? entry.combined;
  const weight = !limit ? 0 : limit <= 5 ? 2 : limit <= 8 ? 1 : 0;
  return { total: overhead + size + weight, overhead, size, weight, litres, limit };
}

export const policies = entries
  .map(entry => ({ ...entry, rating: rate(entry) }))
  .sort((a, b) => b.rating.total - a.rating.total || a.name.localeCompare(b.name, 'en'));
