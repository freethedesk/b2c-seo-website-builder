/**
 * The names and patterns the inventory recognises: booking systems, social networks, logins, maps, phone numbers
 * and addresses. Phone numbers, states and street types are Australian for now (see the roadmap: country as a fact).
 */

/* Outside booking, quoting and form systems. A key is a whole part of the host ("nookal" matches
   bookings.nookal.com; "cal.com" does not match a host that only ends in those letters), with a path where the
   host is shared. */
export const BOOKING_HOSTS = {
  nookal: 'Nookal', cliniko: 'Cliniko', calendly: 'Calendly', halaxy: 'Halaxy', hotdoc: 'HotDoc',
  healthengine: 'HealthEngine', gettimely: 'Timely', fresha: 'Fresha', setmore: 'Setmore',
  acuityscheduling: 'Acuity', 'as.me': 'Acuity', simplybook: 'SimplyBook',
  'squareup.com/appointments': 'Square Appointments', 'app.squareup.com/appointments': 'Square Appointments',
  'square.site': 'Square', servicem8: 'ServiceM8', tradifyhq: 'Tradify', tradify: 'Tradify', hipages: 'hipages',
  jotform: 'Jotform', typeform: 'Typeform', 'docs.google.com/forms': 'Google Forms', 'forms.gle': 'Google Forms',
  'forms.office.com': 'Microsoft Forms', formstack: 'Formstack', cognitoforms: 'Cognito Forms', wufoo: 'Wufoo',
  hsforms: 'HubSpot Forms', 'meetings.hubspot.com': 'HubSpot Meetings', 'zcal.co': 'zcal',
  'youcanbook.me': 'YouCanBook.me', mindbodyonline: 'Mindbody', bookwell: 'Bookwell', mytime: 'MyTime',
  vagaro: 'Vagaro', booksy: 'Booksy', appointy: 'Appointy', bookeo: 'Bookeo', opentable: 'OpenTable',
  resdiary: 'ResDiary', nowbookit: 'NowBookIt', simprogroup: 'simPRO', 'fergus.com': 'Fergus', getjobber: 'Jobber',
  'clienthub.getjobber.com': 'Jobber', housecallpro: 'Housecall Pro', aroflo: 'AroFlo',
  'outlook.office365.com/owa/calendar': 'Microsoft Bookings', 'bookings.cloud.microsoft': 'Microsoft Bookings',
  practicehub: 'PracticeHub', coreplus: 'Coreplus', powerdiary: 'Zanda', zandahealth: 'Zanda',
  'bookme.name': 'BookMe', zohobookings: 'Zoho Bookings', tidycal: 'TidyCal', oncehub: 'OnceHub',
  'cal.com': 'Cal.com', serviceseeking: 'ServiceSeeking', oneflare: 'Oneflare', airtasker: 'Airtasker',
};
/* Of those, the ones that are forms: an iframe or script from one is an embedded form. */
export const FORM_HOSTS = new Set(['Jotform', 'Typeform', 'Google Forms', 'Microsoft Forms', 'Formstack', 'Cognito Forms', 'Wufoo', 'HubSpot Forms']);
export const BOOK_TEXT = /\b(book(ing|ings)?|appointments?|quotes?|enquire online|request a call)\b/i;

export const SOCIAL_HOSTS = {
  'facebook.com': 'Facebook', 'fb.com': 'Facebook', 'instagram.com': 'Instagram', 'linkedin.com': 'LinkedIn',
  'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'tiktok.com': 'TikTok', 'twitter.com': 'X', 'x.com': 'X',
  'pinterest.com': 'Pinterest', 'pinterest.com.au': 'Pinterest', 'houzz.com': 'Houzz', 'houzz.com.au': 'Houzz',
  'threads.net': 'Threads', 'vimeo.com': 'Vimeo', 'yelp.com': 'Yelp', 'yelp.com.au': 'Yelp', 'snapchat.com': 'Snapchat',
};
/* Share buttons and the like, not a profile. */
export const NOT_PROFILE = /sharer|\/share|intent\/|\/dialog\/|\/plugins\/|\/hashtag\/|\/embed|\/watch\?|\/p\/|\/reel\/|\/posts?\/|\/photo|\/events?\/|\/groups\/|\/status\/|\/pin\/create|\/ads\/|\/privacy|\/polic(y|ies)|\/help(\/|$)|\/legal|\/terms/i;
/* Site builders leave their own profiles in a template's social icons, and templates leave placeholders. */
export const BUILDER_HANDLES = new Set([
  'create', 'createdotnet', 'wix', 'squarespace', 'godaddy', 'wordpress', 'elementor', 'weebly', 'shopify', 'jimdo',
  'duda', 'strikingly', 'webflow', 'hostinger', 'myaussiewebsite', 'yourname', 'username', 'your-page', 'yourpage',
  'facebook', 'instagram', 'twitter', 'linkedin', 'youtube',
]);

/* A web designer's or builder's credit line: "Designed and built by ...". */
export const CREDIT = /\b(website|site|web design|designed|built|developed|powered|hosted|made) (and built )?by\b|designed with|website by/i;
export const HIDDEN_STYLE = /display:\s*none|visibility:\s*hidden|(left|top):\s*-\d{3,}px/i;
export const SPAM_TRAP = /(honeypot|hp_|_hp$|hp$|\[hp\]$|_wpcf7|ak_hp|^url-\d+$|^fax_only|^gform_)/i;
/* A spam trap that says so in its label. */
export const TRAP_LABEL = /^leave this( field)? (empty|blank)/i;
export const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?|rtf|odt|ods|csv|zip|txt)$/i;
export const DOC_HOSTS = /(drive\.google\.com\/file|docs\.google\.com\/(document|spreadsheets|presentation)|dropbox\.com\/(s|scl)\/|onedrive\.live\.com|1drv\.ms)/i;

export const LOGIN_TEXT = /\b(log ?in|sign ?in|client (portal|area|login|hub)|portal|my account|member(s)? area|customer (login|portal|area)|patient portal)\b/i;
export const LOGIN_PATH = /\/(login|log-in|signin|sign-in|portal|client-portal|my-account|account\/login|members)(\/|$|\?)/i;
export const LOGIN_HOSTS = /(portal|secure|login|clientarea|my)\.|practiceignition|ignitionapp|fyidocs|suitefiles|karbonhq|taxdome|clienthub|xero\.com\/login|myob|mygovid|my\.gov/i;
/* The site's own admin login is not a visitor's job. */
export const ADMIN_LOGIN = /\/wp-(admin|login)|\/admin(\/|$)|\/user\/login|\/ghost\/|\/umbraco/i;

export const MAP_HOSTS = /(google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|maps\.googleapis\.com|openstreetmap\.org|api\.mapbox\.com|maps\.apple\.com|bing\.com\/maps|waze\.com|storepoint|mapquest)/i;

/* Australian phone numbers: mobiles and landlines (with or without +61), 1300/1800 and 13 xx xx. */
export const PHONE = /(?<![\d/.-])(?:\(?(?:\+?61|0)\)?[\s.-]?\(?[23478]\)?(?:[\s.-]?\d){8}|1[38]00(?:[\s.-]?\d){6}|13[\s.-]\d{2}[\s.-]?\d{2})(?![\d/-])/g;
export const NOT_PHONE_BEFORE = /(abn|acn|arbn|lic(ence|ense)?|reg(istration)?|no\.?|ec|pl|bsb|account|acc)\W{0,6}$/i;
/*
 * Licence and registration numbers as written: letters before the digits, a second group of digits, a letter after
 * ("EC1234", "PL 5678", "DB-U 12345", "123456C"); never part of a price, a date or a longer number. A number counts
 * after a word for one (`LICENCE_WORD`: "Electrical Contractor Licence", "BRN:", "Lic. No."), or with a trade's own
 * prefix and no such word (`LICENCE_PREFIX`: WA's electrical, plumbing, gas and building licences, Victoria's REC).
 */
export const LICENCE_NUMBER = /(?<![\w$.,/-])(?:[A-Z]{1,4}(?:-[A-Z])?[ -]?)?\d{3,8}(?: \d{3,5}(?! ?\d))?[A-Z]?(?![\w-]|[.,/]\d)/g;
export const LICENCE_WORD = /^(licen[cs]es?|lic\.?|registration|registered|reg\.?|BRN|REC|QBCC|ARCtick)$/i;
export const LICENCE_PREFIX = /^(EC|EW|PL|GF|BC|REC)[ -]?\d/;
export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
export const NOT_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|@(\d+x|sentry|example\.|domain\.|email\.com$|yourdomain|wixpress|sentry-next)/i;

const STREET_TYPES =
  'Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Place|Pl|Court|Ct|Crescent|Cres|Way|Highway|Hwy|Parade|Pde|Boulevard|Blvd|' +
  'Lane|Ln|Terrace|Tce|Close|Cl|Circuit|Cct|Grove|Gr|Loop|Mews|Rise|Retreat|Esplanade|Esp|Square|Sq|Gardens|Gdns|' +
  'Vista|View|Promenade|Link|Entrance|Turn|Bend|Ramble|Concourse|Mall|Approach|Alley|Arcade|Boulevarde|Brace|Chase|' +
  'Circle|Cove|Crest|Elbow|Freeway|Fwy|Gateway|Glade|Glen|Grange|Haven|Heights|Hts|Junction|Landing|Lookout|Meander|' +
  'Outlook|Parkway|Pkwy|Pass|Pathway|Quay|Ridge|Spur|Strip|Track|Trail|Vale|Walk|Wharf|Wynd';
const STATE_CODES = 'WA|NSW|VIC|QLD|SA|TAS|NT|ACT';
export const STATES = `${STATE_CODES}|Western Australia|New South Wales|Victoria|Queensland|South Australia|Tasmania`;
/* The suburb (up to three words, never the state's code), the state and the postcode: "Mandurah WA 6210". */
const PLACE =
  `(?:[,\\s]+(?!(?:${STATE_CODES})\\b)[A-Z][A-Za-z']+(?:\\s+(?!(?:${STATE_CODES})\\b)[A-Z][A-Za-z']+){0,2})?` +
  `(?:[,\\s]+(?:${STATES}))?(?:[,\\s]+\\d{4})?`;
export const ADDRESS = new RegExp(
  `\\b(?:(?:Unit|Suite|Shop|Level|Lot)\\s*\\d+[A-Za-z]?[,/\\s]+)?\\d+[A-Za-z]?(?:\\s*[/-]\\s*\\d+[A-Za-z]?)?\\s+` +
    `(?:[A-Z][A-Za-z']+\\s+){1,3}(?:${STREET_TYPES})\\.?\\b${PLACE}`,
  'g',
);
export const PO_BOX = new RegExp(`\\b(?:PO|P\\.O\\.|Post Office) Box \\d+${PLACE}`, 'gi');
/* A street address names its state or postcode: "3 Day Turn" and "24 Hour Way" do not. */
export const HAS_PLACE = new RegExp(`\\b(${STATES})\\b|\\b\\d{4}$`);
export const ABBREVIATIONS = {
  st: 'street', rd: 'road', ave: 'avenue', dr: 'drive', pl: 'place', ct: 'court', cres: 'crescent', hwy: 'highway',
  pde: 'parade', blvd: 'boulevard', ln: 'lane', tce: 'terrace', cl: 'close', cct: 'circuit', gr: 'grove',
  esp: 'esplanade', sq: 'square', gdns: 'gardens', fwy: 'freeway', hts: 'heights', pkwy: 'parkway',
};

/* Menu and heading words that are never a service. */
export const GENERIC = new RegExp(
  '^(home|about( us)?|contact( us)?|blog|news|gallery|our work|projects?|portfolio|testimonials?|reviews?|faqs?|' +
    'frequently asked questions|careers|jobs|privacy( policy)?|terms.*|sitemap|more|menu|services|our services|' +
    'what we do|why choose us|why us|get in touch|get a quote|free quote|request a quote|enquire( now)?|book now|' +
    'call( us)?( now| today)?|read more|learn more|view (all|more)|see more|links|resources|shop|cart|' +
    'checkout|my account|log ?in|search|next|previous|back|close|follow us|connect with us|quick links|' +
    'useful links|opening hours|hours|location|address|phone|email|our team|meet the team|team|welcome.*|' +
    'thank you.*|thanks.*|latest news|recent posts|categories|archives|newsletter|subscribe|sign up|' +
    'service areas?|areas we service|where we work|locations|specials|offers|promotions|payment options|' +
    'finance|warranty|disclaimer|cookie.*|accessibility|copyright.*|all rights reserved.*|leave a comment|' +
    'share|related posts|our story|history|mission|values|the team|our process|how it works|pricing|prices|' +
    'rates|fees|newsletter sign ?up|social|social media)$',
  'i',
);
/* Headings that open a sales line or an instruction, not a service's name. */
export const GENERIC_START = new RegExp(
  "^(why|reasons?|contact|submit|get|call|request|how|what|who|where|when|meet|about|welcome|thank|see|view|" +
    "read|learn|find|join|follow|choose|looking|need|ready|book|enquire|let'?s|discover|explore|check|folder:|" +
    'folder|connect|back|open|close|skip|trusted|reliable|comprehensive|friendly|affordable|quality|professional|experienced|' +
    'expert|the best|best|top|no\\.?\\s?1|number one|\\d+ (star|years?)|free|latest|recent|featured|frequently)\\b',
  'i',
);
/* Words that do not tell one service from another. The two place names are from the tool's first city. */
export const STOP = new Set(['and', 'the', 'of', 'for', 'in', 'a', 'an', 'to', '&', 'our', 'your', 'with', 'on', 'at', 'by', 'services', 'service', 'perth', 'wa']);

/* The parts of a page that are the site's frame, by exact id or class: "entry-header" sits inside the content. */
export const FRAME_ROLES = new Set(['banner', 'navigation', 'contentinfo']);
export const FRAME_NAMES = new Set([
  'header', 'site-header', 'masthead', 'main-header', 'elementor-location-header', 'footer', 'site-footer',
  'colophon', 'main-footer', 'elementor-location-footer', 'site-navigation', 'main-navigation', 'primary-menu', 'top-bar',
]);
export const PLACEHOLDER = /\b(coming soon|under construction|lorem ipsum|page not found|nothing (was )?found|this page (is|has been) (empty|removed)|content to come)\b/i;

/* Add-ons: outside scripts and embeds that do something on a page. A visitor uses most (a chat, a shipping
   calculator, a pay-later line, a back-in-stock alert); `tracking` and `consent` only watch or ask. Each pattern is
   tested against the script's or frame's whole address. A library (jQuery, fonts, a CDN) or the platform itself is
   not an add-on (LIBRARIES). */
export const ADDONS = [
  [/cdn\.shopify\.com\/storefront\/web-components\/chat\.js/, 'Shopify Inbox', 'chat'],
  [/(^|\/\/|\.)tawk\.to\//, 'Tawk.to', 'chat'],
  [/code\.tidio\.co/, 'Tidio', 'chat'],
  [/widget\.intercom\.io|js\.intercomcdn\.com/, 'Intercom', 'chat'],
  [/client\.crisp\.chat/, 'Crisp', 'chat'],
  [/cdn\.livechatinc\.com/, 'LiveChat', 'chat'],
  [/static\.zdassets\.com/, 'Zendesk chat', 'chat'],
  [/js\.driftt\.com/, 'Drift', 'chat'],
  [/js\.hs-scripts\.com|js\.usemessages\.com/, 'HubSpot chat', 'chat'],
  [/freshchat\.com|wchat\.freshchat/, 'Freshchat', 'chat'],
  [/static\.olark\.com/, 'Olark', 'chat'],
  [/smartsupp/, 'Smartsupp', 'chat'],
  [/connect\.podium\.com/, 'Podium', 'chat'],
  [/gorgias\.chat/, 'Gorgias', 'chat'],
  [/customerchat|xfbml\.customerchat/, 'Facebook Messenger chat', 'chat'],
  [/getbutton\.io|whatsapp/, 'WhatsApp button', 'chat'],
  [/trustindex\.io/, 'Trustindex reviews', 'reviews'],
  [/judge\.me/, 'Judge.me reviews', 'reviews'],
  [/yotpo\.com/, 'Yotpo reviews', 'reviews'],
  [/stamped\.io/, 'Stamped reviews', 'reviews'],
  [/okendo\.io/, 'Okendo reviews', 'reviews'],
  [/reviews\.io|reviews\.co\.uk/, 'REVIEWS.io', 'reviews'],
  [/widget\.trustpilot\.com/, 'Trustpilot', 'reviews'],
  [/featurable\.com|embedsocial\.com|reviewsonmywebsite/, 'Reviews widget', 'reviews'],
  [/apps\.elfsight\.com|elfsightcdn\.com/, 'Elfsight widget', 'widget'],
  [/quadpay\.com|zip\.co\b/, 'Zip pay later', 'pay later'],
  [/afterpay\.com|clearpay/, 'Afterpay', 'pay later'],
  [/klarna(cdn)?\.(com|net)/, 'Klarna', 'pay later'],
  [/shophumm|humm/, 'humm', 'pay later'],
  [/latitudepay|latitudefinancial/, 'Latitude', 'pay later'],
  [/laybuy|openpay/, 'Pay later', 'pay later'],
  [/shipping-rates-calculator|shipping-calculator/, 'Shipping cost calculator', 'shipping calculator'],
  [/back-in-stock|backinstock|notify-me/, 'Back-in-stock alerts', 'stock alerts'],
  [/lb-upsell|selleasy|rebuyengine|frequently-bought/, 'Upsell suggestions', 'upsell'],
  [/bss-pl|product-labels/, 'Product labels', 'labels'],
  [/swymrelay|wishlist/, 'Wish list', 'wish list'],
  [/searchanise|boostcommerce|klevu|algolia/, 'Search', 'search'],
  [/addthis\.com|addtoany\.com|sharethis\.com/, 'Share buttons', 'share buttons'],
  [/klaviyo\.com|chimpstatic\.com|list-manage\.com|privy\.com|omnisend|justuno/, 'Sign-up pop-up', 'sign-up'],
  [/youtube(-nocookie)?\.com\/embed|player\.vimeo\.com|fast\.wistia/, 'Video', 'video'],
  [/userway\.org|acsbapp\.com|accessibe/, 'Accessibility widget', 'accessibility'],
  [/cookiebot|cookielaw\.org|onetrust|termly|iubenda|cookieyes/, 'Cookie banner', 'consent'],
  [/googletagmanager\.com|google-analytics\.com|connect\.facebook\.net|hotjar|clarity\.ms|analytics\.tiktok|snap\.licdn|bat\.bing|ads-twitter|doubleclick|googleadservices/, 'Tracking', 'tracking'],
];
export const LIBRARIES =
  /cdnjs\.cloudflare\.com|ajax\.googleapis\.com|ajax\.aspnetcdn\.com|code\.jquery\.com|cdn\.jsdelivr\.net|unpkg\.com|bootstrapcdn\.com|oss\.maxcdn\.com|html5shiv|use\.typekit\.net|fonts\.googleapis\.com|fontawesome|polyfill|cdn\.shopify\.com\/(shopifycloud|storefront\/(standard-actions|web-components\/(?!chat))|s\/)|shop\.app\/|recaptcha|gstatic\.com|wp-includes|\/jquery/;
/* A Shopify theme names each app it carries ("BEGIN app block: shopify://apps/<app>/..."). */
export const SHOPIFY_APPS = {
  inbox: ['Shopify Inbox', 'chat'], 'judge-me-reviews': ['Judge.me reviews', 'reviews'], 'product-reviews': ['Product reviews', 'reviews'],
  'cbb-shipping-rates': ['Shipping cost calculator', 'shipping calculator'], 'ta-labels-badges': ['Product labels', 'labels'],
  'appikon-back-in-stock': ['Back-in-stock alerts', 'stock alerts'], 'lb-upsell': ['Upsell suggestions', 'upsell'],
};
/* An add-on a visitor never uses: the plan need not place it. */
export const NOT_VISITOR = new Set(['tracking', 'consent']);
