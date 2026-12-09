/**
 * What a shop's add-ons decide, apart from how they look (ShopAddons.tsx): which labels a product wears, whether an
 * email address or a phone number is one, and the countries a phone number may be from. Nothing here imports, so
 * the tests run it as it is.
 */

/* ------------------------------------------------------------------------------------------------ labels */

/** Where a product is shown: its own page, or a card on a collection, the home page, a search's results or another page. */
export type LabelPage = 'product' | 'collection' | 'home' | 'search' | 'other';
export type LabelTone = 'success' | 'warning' | 'danger' | 'info' | 'dark' | 'brand';
export type LabelIcon = 'check' | 'weight';

/**
 * One of the original's labels: its words and look, where it sits, and which products wear it. A product wears it
 * when every condition it sets holds.
 */
export interface LabelRule {
  /** Its words, as the original's label has them ("in stock"). */
  text: string;
  /** The line the original showed on hover; drawn beside the badge. */
  hint?: string;
  tone: LabelTone;
  icon?: LabelIcon;
  /** `picture`: a round sticker in a corner of the product's picture and its cards'; `badge`: under the product page's title. */
  place: 'picture' | 'badge';
  /** A sticker's corner. Default top-right. */
  corner?: 'top-left' | 'top-right';
  pages: LabelPage[];
  /** In stock: any of its choices can be bought. */
  stock?: 'in' | 'out';
  /** Any of these tags (any case). */
  tags?: string[];
  /** None of these tags. */
  notTags?: string[];
  /** One of these products, by handle. */
  products?: string[];
  /** Its price (the lowest of its choices) from `min` to `max`. */
  price?: { min?: number; max?: number };
}

/** A product as the rules read it. */
export interface Labelled {
  handle: string;
  tags: readonly string[];
  available: boolean;
  price: number;
}

/** A label as a page draws it. */
export type Label = Pick<LabelRule, 'text' | 'hint' | 'tone' | 'icon' | 'corner'>;

const tagSet = (tags: readonly string[] | undefined) => new Set((tags ?? []).map((t) => t.trim().toLowerCase()));

function wears(product: Labelled, rule: LabelRule): boolean {
  const tags = tagSet(product.tags);
  if (rule.stock && (rule.stock === 'in') !== product.available) return false;
  if (rule.tags?.length && ![...tagSet(rule.tags)].some((t) => tags.has(t))) return false;
  if (rule.notTags?.length && [...tagSet(rule.notTags)].some((t) => tags.has(t))) return false;
  if (rule.products?.length && !rule.products.includes(product.handle)) return false;
  if (rule.price?.min !== undefined && product.price < rule.price.min) return false;
  if (rule.price?.max !== undefined && product.price > rule.price.max) return false;
  return true;
}

/** The labels a product wears on a page, in `place`, in the rules' order. */
export function labelsFor(product: Labelled, rules: readonly LabelRule[], page: LabelPage, place: LabelRule['place']): Label[] {
  return rules
    .filter((rule) => rule.place === place && rule.pages.includes(page) && wears(product, rule))
    .map(({ text, hint, tone, icon, corner }) => ({ text, ...(hint ? { hint } : {}), tone, ...(icon ? { icon } : {}), ...(corner ? { corner } : {}) }));
}

/** Every tag the rules read, lowercased: what a listing written for the browser must carry of a product's tags. */
export function ruleTags(rules: readonly LabelRule[]): string[] {
  return [...new Set(rules.flatMap((r) => [...tagSet(r.tags), ...tagSet(r.notTags)]))];
}

/* ------------------------------------------------------------------------------------------------ checks */

/** An email address: something, an @, a domain with a dot in it. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(value.trim());
}

/**
 * A phone number as typed in a country's own way ("0412 345 678"), or with its country code ("+61 412 345 678"): its
 * digits after the country code and the leading 0, or null where it is no phone number. `dial` is the country's code
 * ("61"). A number holds 15 digits at most with its country code (E.164), and at least 6 here.
 */
export function phoneDigits(value: string, dial: string): string | null {
  const plain = value.trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(plain)) return null;
  let digits = plain.replace(/^\+/, '');
  if (plain.startsWith('+')) {
    if (!digits.startsWith(dial)) return null;
    digits = digits.slice(dial.length);
  }
  digits = digits.replace(/^0/, '');
  return digits.length >= 6 && digits.length + dial.length <= 15 ? digits : null;
}

/** "Shipping rate for {location}" with the location put in. */
export const fillIn = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

/* ------------------------------------------------------------------------------------------------ countries */

export interface Country {
  /** ISO 3166 code: "AU". */
  code: string;
  /** Its calling code: "61". */
  dial: string;
  name: string;
}

/** Every country a phone number may be from, by name: its code, its calling code, its name. */
const DIAL = `
AF 93 Afghanistan
AX 358 Åland Islands
AL 355 Albania
DZ 213 Algeria
AS 1 American Samoa
AD 376 Andorra
AO 244 Angola
AI 1 Anguilla
AG 1 Antigua and Barbuda
AR 54 Argentina
AM 374 Armenia
AW 297 Aruba
AU 61 Australia
AT 43 Austria
AZ 994 Azerbaijan
BS 1 Bahamas
BH 973 Bahrain
BD 880 Bangladesh
BB 1 Barbados
BY 375 Belarus
BE 32 Belgium
BZ 501 Belize
BJ 229 Benin
BM 1 Bermuda
BT 975 Bhutan
BO 591 Bolivia
BA 387 Bosnia and Herzegovina
BW 267 Botswana
BR 55 Brazil
IO 246 British Indian Ocean Territory
VG 1 British Virgin Islands
BN 673 Brunei
BG 359 Bulgaria
BF 226 Burkina Faso
BI 257 Burundi
KH 855 Cambodia
CM 237 Cameroon
CA 1 Canada
CV 238 Cape Verde
BQ 599 Caribbean Netherlands
KY 1 Cayman Islands
CF 236 Central African Republic
TD 235 Chad
CL 56 Chile
CN 86 China
CX 61 Christmas Island
CC 61 Cocos (Keeling) Islands
CO 57 Colombia
KM 269 Comoros
CG 242 Congo - Brazzaville
CD 243 Congo - Kinshasa
CK 682 Cook Islands
CR 506 Costa Rica
CI 225 Côte d’Ivoire
HR 385 Croatia
CU 53 Cuba
CW 599 Curaçao
CY 357 Cyprus
CZ 420 Czechia
DK 45 Denmark
DJ 253 Djibouti
DM 1 Dominica
DO 1 Dominican Republic
EC 593 Ecuador
EG 20 Egypt
SV 503 El Salvador
GQ 240 Equatorial Guinea
ER 291 Eritrea
EE 372 Estonia
SZ 268 Eswatini
ET 251 Ethiopia
FK 500 Falkland Islands
FO 298 Faroe Islands
FJ 679 Fiji
FI 358 Finland
FR 33 France
GF 594 French Guiana
PF 689 French Polynesia
GA 241 Gabon
GM 220 Gambia
GE 995 Georgia
DE 49 Germany
GH 233 Ghana
GI 350 Gibraltar
GR 30 Greece
GL 299 Greenland
GD 1 Grenada
GP 590 Guadeloupe
GU 1 Guam
GT 502 Guatemala
GG 44 Guernsey
GN 224 Guinea
GW 245 Guinea-Bissau
GY 592 Guyana
HT 509 Haiti
HN 504 Honduras
HK 852 Hong Kong SAR China
HU 36 Hungary
IS 354 Iceland
IN 91 India
ID 62 Indonesia
IR 98 Iran
IQ 964 Iraq
IE 353 Ireland
IM 44 Isle of Man
IL 972 Israel
IT 39 Italy
JM 1 Jamaica
JP 81 Japan
JE 44 Jersey
JO 962 Jordan
KZ 7 Kazakhstan
KE 254 Kenya
KI 686 Kiribati
XK 383 Kosovo
KW 965 Kuwait
KG 996 Kyrgyzstan
LA 856 Laos
LV 371 Latvia
LB 961 Lebanon
LS 266 Lesotho
LR 231 Liberia
LY 218 Libya
LI 423 Liechtenstein
LT 370 Lithuania
LU 352 Luxembourg
MO 853 Macao SAR China
MG 261 Madagascar
MW 265 Malawi
MY 60 Malaysia
MV 960 Maldives
ML 223 Mali
MT 356 Malta
MH 692 Marshall Islands
MQ 596 Martinique
MR 222 Mauritania
MU 230 Mauritius
YT 262 Mayotte
MX 52 Mexico
FM 691 Micronesia
MD 373 Moldova
MC 377 Monaco
MN 976 Mongolia
ME 382 Montenegro
MS 1 Montserrat
MA 212 Morocco
MZ 258 Mozambique
MM 95 Myanmar (Burma)
NA 264 Namibia
NR 674 Nauru
NP 977 Nepal
NL 31 Netherlands
NC 687 New Caledonia
NZ 64 New Zealand
NI 505 Nicaragua
NE 227 Niger
NG 234 Nigeria
NU 683 Niue
NF 672 Norfolk Island
KP 850 North Korea
MK 389 North Macedonia
MP 1 Northern Mariana Islands
NO 47 Norway
OM 968 Oman
PK 92 Pakistan
PW 680 Palau
PS 970 Palestinian Territories
PA 507 Panama
PG 675 Papua New Guinea
PY 595 Paraguay
PE 51 Peru
PH 63 Philippines
PL 48 Poland
PT 351 Portugal
PR 1 Puerto Rico
QA 974 Qatar
RE 262 Réunion
RO 40 Romania
RU 7 Russia
RW 250 Rwanda
WS 685 Samoa
SM 378 San Marino
ST 239 São Tomé and Príncipe
SA 966 Saudi Arabia
SN 221 Senegal
RS 381 Serbia
SC 248 Seychelles
SL 232 Sierra Leone
SG 65 Singapore
SX 1 Sint Maarten
SK 421 Slovakia
SI 386 Slovenia
SB 677 Solomon Islands
SO 252 Somalia
ZA 27 South Africa
KR 82 South Korea
SS 211 South Sudan
ES 34 Spain
LK 94 Sri Lanka
BL 590 St Barthélemy
SH 290 St Helena, Ascension and Tristan da Cunha
KN 1 St Kitts and Nevis
LC 1 St Lucia
MF 590 St Martin
PM 508 St Pierre and Miquelon
VC 1 St Vincent and the Grenadines
SD 249 Sudan
SR 597 Suriname
SJ 47 Svalbard and Jan Mayen
SE 46 Sweden
CH 41 Switzerland
SY 963 Syria
TW 886 Taiwan
TJ 992 Tajikistan
TZ 255 Tanzania
TH 66 Thailand
TL 670 Timor-Leste
TG 228 Togo
TK 690 Tokelau
TO 676 Tonga
TT 1 Trinidad and Tobago
TN 216 Tunisia
TR 90 Türkiye
TM 993 Turkmenistan
TC 1 Turks and Caicos Islands
TV 688 Tuvalu
UG 256 Uganda
UA 380 Ukraine
AE 971 United Arab Emirates
GB 44 United Kingdom
US 1 United States
UY 598 Uruguay
VI 1 US Virgin Islands
UZ 998 Uzbekistan
VU 678 Vanuatu
VA 39 Vatican City
VE 58 Venezuela
VN 84 Vietnam
WF 681 Wallis and Futuna
EH 212 Western Sahara
YE 967 Yemen
ZM 260 Zambia
ZW 263 Zimbabwe
`;

export const COUNTRIES: Country[] = DIAL.trim()
  .split('\n')
  .map((line) => {
    const [code, dial, ...name] = line.split(' ');
    return { code, dial, name: name.join(' ') };
  });

/** The countries with `first` (a code) at the top, as the original's list has the shop's own country. */
export function countriesFrom(first: string): Country[] {
  const top = COUNTRIES.find((c) => c.code === first);
  return top ? [top, ...COUNTRIES.filter((c) => c !== top)] : COUNTRIES;
}
