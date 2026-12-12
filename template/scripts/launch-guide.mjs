#!/usr/bin/env node
/**
 * Writes LAUNCH.md, the going-live guide, from the site's own files: plain steps for a person with no web development
 * skills, or for their own agent. It looks up the domain's email records once, so the hard stop before the domain moves
 * names what is there, and the account-security step says whether DMARC is missing. Steps that don't apply (no form,
 * sign-up box or analytics) are left out. While wrangler.jsonc
 * still names the Worker `site`, it is set to the business's slug.
 */
import { Resolver } from 'node:dns/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageIn, readRedirects, redirectLines } from './cloudflare-redirects.mjs';

const HELP = `usage: npm run launch-guide [-- --no-dns] [-- --out LAUNCH.md]
Writes LAUNCH.md: this site's going-live guide, step by step, from its own files (business.ts, data.ts, the plan's
redirects, wrangler.jsonc). Looks up the domain's email records once (--no-dns: not). Sets wrangler.jsonc's Worker
name to the business's slug while it is still the template's "site". Run it again after a change to business.ts or
the plan: it rewrites the file.`;

/** DKIM names the lookup tries: Google Workspace, Microsoft 365, common hosting panels and mail services. */
export const DKIM_SELECTORS = ['google', 'selector1', 'selector2', 'default', 'dkim', 'mail', 'k1', 'k2', 's1', 's2'];

/** The Worker's name Cloudflare takes: lowercase letters, digits and dashes, at most 63. */
export const workerName = (slug) =>
  String(slug ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63) || 'site';

export function hostsOf(url) {
  const host = new URL(url).hostname.toLowerCase();
  const apex = host.replace(/^www\./, '');
  return { host, apex, other: host === apex ? `www.${apex}` : apex };
}

/** `oldSite` is false for a new site with none before it (plan.json `fromScratch`). */
export function factsOf(site, live, { redirects = [], isPage, worker, git = false, oldSite = true } = {}) {
  const { business, settings } = site;
  const hosts = hostsOf(business.url);
  const listed = live.listedPages(site).map((e) => ({ path: e.data.path, title: e.data.title, privacy: e.data.path === business.privacy }));
  const paths = new Set(site.entries().map((e) => e.data.path));
  const pageCheck = isPage ?? ((p) => paths.has(p) || paths.has(p.endsWith('/') ? p : `${p}/`));
  const { lines, skipped } = redirectLines(redirects, { isPage: pageCheck });
  const kept = redirects.filter((r) => !skipped.some((s) => s.from === String(r.from ?? '').trim()));
  const target = (from) => redirects.find((r) => String(r.from ?? '').trim() === from)?.to ?? null;
  const signup = settings.footer?.signup;
  const booking = business.bookingUrl && !business.bookingUrl.startsWith('/') ? business.bookingUrl : null;
  const mapLink = business.mapLink ?? business.locations?.find((l) => l.mapLink)?.mapLink ?? null;
  return {
    name: business.name,
    slug: business.slug,
    url: business.url,
    ...hosts,
    realAddress: live.isRealAddress(business.url),
    worker: worker && worker !== 'site' ? worker : workerName(business.slug),
    git,
    oldSite,
    mode: live.isLive(business) ? 'live' : 'preview',
    pages: listed,
    stubs: site.entries().filter((e) => live.isStub(e)).length,
    privatePages: site.entries().filter((e) => live.isPrivatePage(e)).length,
    searchConsole: business.live?.searchConsole ?? null,
    analyticsId: business.live?.analyticsId ?? null,
    form: business.enquiryForm
      ? {
          to: business.live?.forms?.to ?? business.email ?? null,
          from: business.live?.forms?.from ?? `website@${hosts.apex}`,
          set: Boolean(business.live?.forms),
          turnstile: business.live?.turnstileSiteKey?.trim() || null,
        }
      : null,
    signup: signup ? { title: signup.title, action: signup.send?.action ?? null } : null,
    email: business.email ?? null,
    mapLink,
    booking,
    chat: business.chat?.provider ?? null,
    redirects: { total: redirects.length, lines: lines.length, kept, skipped: skipped.map((s) => ({ ...s, to: target(s.from) })) },
  };
}

/** A lookup that fails gives nothing. */
export async function lookupEmail(apex, { resolver, date = new Date() } = {}) {
  const dns = resolver ?? new Resolver({ timeout: 3000, tries: 2 });
  const quiet = async (fn) => {
    try {
      return await fn();
    } catch (error) {
      return error?.code === 'ENODATA' || error?.code === 'ENOTFOUND' ? [] : null;
    }
  };
  const text = (records) => (records ?? []).map((parts) => parts.join(''));
  const ns = await quiet(() => dns.resolveNs(apex));
  const mx = await quiet(() => dns.resolveMx(apex));
  const txt = await quiet(() => dns.resolveTxt(apex));
  const dmarc = await quiet(() => dns.resolveTxt(`_dmarc.${apex}`));
  const dkim = [];
  for (const selector of DKIM_SELECTORS) {
    const found = text(await quiet(() => dns.resolveTxt(`${selector}._domainkey.${apex}`))).filter((v) => /v=DKIM1|p=/i.test(v));
    if (found.length) dkim.push({ selector, value: found[0] });
  }
  // A mail server named on the domain itself (mail.<domain>) needs its own address record carried over too.
  const hosts = [];
  for (const { exchange } of mx ?? []) {
    const name = exchange.toLowerCase();
    if (name !== apex && !name.endsWith(`.${apex}`)) continue;
    for (const address of (await quiet(() => dns.resolve4(name))) ?? []) hosts.push({ name, address });
  }
  const failed = ns === null && mx === null;
  return {
    date: date.toISOString().slice(0, 10),
    failed,
    ns: (ns ?? []).map((n) => n.toLowerCase()).sort(),
    mx: (mx ?? []).sort((a, b) => a.priority - b.priority),
    spf: text(txt).filter((v) => /^v=spf1/i.test(v)),
    dmarc: text(dmarc).filter((v) => /^v=DMARC1/i.test(v)),
    dkim,
    hosts,
  };
}

const onCloudflare = (dns) => Boolean(dns?.ns?.length) && dns.ns.every((n) => n.endsWith('.ns.cloudflare.com'));
const short = (value, max = 70) => (value.length > max ? `${value.slice(0, max)}...` : value);
const code = (value) => `\`${value}\``;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const table = (head, rows) =>
  [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map((c) => String(c).replace(/\|/g, '\\|')).join(' | ')} |`)].join('\n');

function emailFound(f, dns) {
  if (!dns) return [`The records were not looked up when this guide was written. Look them up as below.`];
  if (dns.failed) return [`The lookup on ${dns.date} got no answer (no network?). Look the records up as below.`];
  const rows = [
    ...dns.ns.map((n) => ['NS', f.apex, n]),
    ...dns.mx.map((m) => ['MX', f.apex, `${m.exchange} (priority ${m.priority})`]),
    ...(dns.hosts ?? []).map((h) => ['A', h.name, h.address]),
    ...dns.spf.map((v) => ['TXT (SPF)', f.apex, short(v)]),
    ...dns.dmarc.map((v) => ['TXT (DMARC)', `_dmarc.${f.apex}`, short(v)]),
    ...dns.dkim.map((d) => ['TXT (DKIM)', `${d.selector}._domainkey.${f.apex}`, short(d.value, 40)]),
  ];
  const out = [`What ${f.apex} has today (looked up ${dns.date}):`, '', table(['Type', 'Name', 'Value'], rows), ''];
  out.push(
    dns.mx.length
      ? `Its email arrives at ${dns.mx.map((m) => code(m.exchange)).join(', ')}. Those MX records, and the SPF, DMARC and DKIM records, must be on Cloudflare before the name servers change.`
      : `No MX record was found: the domain may take no email. Ask the business anyway: an inbox on this domain stops working if a record is missed.`,
  );
  if (dns.hosts?.length) {
    out.push(`The mail server is named on the domain itself, so its \`A\` record (${[...new Set(dns.hosts.map((h) => code(h.name)))].join(', ')}) must be carried over too, with the same address, proxy off (DNS only).`);
  }
  if (dns.spf.some((v) => /\sa(\s|$)/i.test(v))) {
    out.push("The SPF record's `a` stands for the website's own address, which changes when the site moves: the rest of the record must still cover the server the email is sent from. Ask the email provider if unsure.");
  }
  out.push(
    dns.dkim.length
      ? `DKIM was found under ${dns.dkim.map((d) => code(d.selector)).join(', ')}. The lookup tries only common names; there may be others.`
      : `No DKIM record was found under the common names tried (${DKIM_SELECTORS.join(', ')}). Ask the email provider for its DKIM record's name: neither this lookup nor Cloudflare's scan finds a DKIM record under an unusual name.`,
  );
  return out;
}

function liveBlock(f) {
  const lines = ['  live: {', "    mode: 'live',", `    searchConsole: '${f.searchConsole ?? 'THE-CODE-FROM-SEARCH-CONSOLE'}',`];
  if (f.analyticsId) lines.push(`    analyticsId: '${f.analyticsId}',`);
  if (f.form) lines.push(`    forms: { to: '${f.form.to ?? 'THE-BUSINESS-INBOX'}', from: '${f.form.from}' },`);
  if (f.form?.turnstile) lines.push(`    turnstileSiteKey: '${f.form.turnstile}',`);
  lines.push('  },');
  return ['```ts', ...lines, '```'];
}

function eventsOf(f) {
  return [
    'call_click (a phone number pressed)',
    ...(f.email ? ['email_click (the email address pressed)'] : []),
    ...(f.mapLink ? ['directions_click (a map link pressed)'] : []),
    ...(f.booking ? ['booking_click (the booking button pressed)'] : []),
    ...(f.form ? ['generate_lead (an enquiry sent)'] : []),
    ...(f.signup ? ['newsletter_signup (a sign-up sent)'] : []),
    ...(f.chat ? ['chat_open (the chat opened)'] : []),
  ];
}

export function guideFor(f, dns = null, { date = new Date().toISOString().slice(0, 10) } = {}) {
  const out = [];
  const push = (...lines) => out.push(...lines);
  const site = `https://${f.host}`;
  const free = `https://${f.worker}.<your-account>.workers.dev`;
  // Each step's number: the Resend and Turnstile steps are there only for a site with an enquiry form.
  const order = ['github', 'host', 'email', ...(f.form ? ['resend', 'turnstile'] : []), 'accounts', 'live', 'domain', 'checks', 'console', 'keep'];
  const S = Object.fromEntries(order.map((k, i) => [k, i + 1]));
  const step = (k, title, who) => push('', `## ${S[k]}. ${title}${who ? ` (${who})` : ''}`, '');

  push(
    `# Going live: ${f.name}`,
    '',
    `This guide puts the new site for ${f.name} on ${f.host}, step by step. \`npm run launch-guide\` wrote it for this site on ${date}, from the site's own files; run that again after changing \`src/content/business.ts\` or the plan, and it rewrites this file.`,
    '',
    "We'll walk you through it, or you can arrange for someone to do it for you.",
    '',
    "Do the steps in order. A step marked **you** needs the business's own accounts, so only the business, or someone it adds to them, can do it; each says what doesn't work until it is done. The rest an agent can do from this file.",
    '',
    '**Who owns what.** The business owns its domain and every account here (GitHub, Cloudflare' +
      (f.form ? ', Resend' : '') +
      ", Google), each opened with the business's own email. Someone helping is added as a member of those accounts; the site is never hosted in the helper's own.",
    '',
    '## The site',
    '',
    `- Address: ${f.url}${f.realAddress ? '' : ' (not a real address yet: buy the domain first, in the business\'s name, set it as `url` in `business.ts`, and run `npm run launch-guide` again; the build refuses live mode without it)'}`,
    `- Pages: ${f.pages.length}${f.stubs ? `, and ${plural(f.stubs, 'page')} not built yet: build ${f.stubs === 1 ? 'it' : 'them'} first (the full build), as live mode refuses a stub` : ''}`,
    ...(f.form ? [`- Enquiry form: sends to ${f.form.to ? code(f.form.to) : 'the business inbox (not set yet)'} once live`] : []),
    ...(f.signup ? [`- Sign-up box: posts to ${f.signup.action ? code(new URL(f.signup.action).host) : 'its service (not set yet)'}, the list the original site used`] : []),
    `- Measuring: ${f.analyticsId ? `Google Analytics, ${code(f.analyticsId)}` : `none (optional, in step ${S.live})`}`,
    ...(f.redirects.total
      ? [`- Old addresses: ${plural(f.redirects.total, 'old address', 'old addresses')} sent on to their new pages${f.redirects.skipped.length ? `; ${f.redirects.skipped.length} that Cloudflare's file can't hold are listed in step ${S.checks}` : ''}`]
      : []),
    `- Now: ${f.mode === 'live' ? 'live mode is already on in `business.ts`' : 'a preview: no page can be found on Google, and the forms send nothing'}`,
  );

  step('github', 'A private GitHub repository', 'you');
  push(
    "**Until this is done:** the site can't be put on the host. GitHub keeps the site's files; Cloudflare builds the site from them.",
    '',
    "1. Open a GitHub account with the business's email (github.com), or use the one it has.",
    `2. Create a **private** repository named ${code(f.slug)}, with nothing in it (no README).`,
    `3. Put this folder in it. An agent can run, in this folder${f.git ? ' (it is a git repository already)' : ''}:`,
    '',
    '   ```sh',
    ...(f.git ? [] : ['   git init -b main', '   git add -A && git commit -m "The new site"']),
    `   git remote add origin https://github.com/<the-account>/${f.slug}.git`,
    '   git push -u origin main',
    '   ```',
    '',
    "   `.gitignore` keeps out the installs, the builds and any local secrets.",
  );

  step('host', 'The site on Cloudflare, at its free address, still a preview', 'you');
  push(
    `**Until this is done:** there is nowhere to try the site on the web. Nothing changes for the domain${f.oldSite ? ': the old site stays where it is' : ''}.`,
    '',
    "1. Open a Cloudflare account with the business's email (dash.cloudflare.com, the free plan).",
    '2. **Workers & Pages** > **Create** > **Import a repository**. Connect GitHub, giving it this repository only.',
    `3. Name the Worker ${code(f.worker)}: the same as \`"name"\` in \`wrangler.jsonc\`, or the build fails.`,
    '4. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Then **Deploy**.',
    `5. When the build is done, the site is at its free address, ${code(free)}. Click through it. It is still a preview: no page can be found on Google, and the forms say nothing was sent.`,
    '',
    'From now on every push to GitHub rebuilds the site by itself (the Worker\'s **Deployments** tab shows each build).',
  );

  step('email', 'Email records: the hard stop', 'you');
  push(
    `**Stop here until this step is done.**${f.oldSite ? '' : ` A domain bought only for this site has no email records yet: if ${f.apex} is new and has no inbox, there is nothing to carry over, so go on to 2.`} Many small businesses get their email from the company that ${f.oldSite ? 'hosts their old site' : 'sold them the domain'}, and its records sit in that company's DNS. Moving ${f.apex} to Cloudflare without carrying those records over stops the business's email, with no warning. Do not cancel the old hosting until email has moved.`,
    '',
    ...emailFound(f, dns),
    '',
  );
  if (onCloudflare(dns)) {
    push(
      `${f.apex}'s DNS is already on Cloudflare (${dns.ns.map(code).join(', ')}). Check it is in the business's own Cloudflare account, the one with the Worker. If it is, nothing moves: go on to the next step. If it is in someone else's account, it moves to the business's: export its DNS records there (**DNS** > **Records** > **Import and Export**), add the domain in the business's account, import them, and follow 3 and 4 below.`,
      '',
    );
  }
  push(
    '1. List every record the domain has. Best: ask the company that runs its DNS now for an export of all records (a zone file). As well, an agent can look them up:',
    '',
    '   ```sh',
    `   dig +short NS ${f.apex}`,
    `   dig +short MX ${f.apex}`,
    `   dig +short TXT ${f.apex}`,
    `   dig +short TXT _dmarc.${f.apex}`,
    `   dig +short TXT <name>._domainkey.${f.apex}    # each DKIM name the email provider gives`,
    '   ```',
    '',
    `2. In Cloudflare: **Add a domain**, ${code(f.apex)}, the free plan. Cloudflare scans for records and copies the common ones; import the zone file too where there is one (**DNS** > **Records** > **Import and Export**). Then compare: every MX, SPF (TXT \`v=spf1\`), DMARC and DKIM record from 1 above must be on Cloudflare's **DNS Records** page, exactly. Add any that is missing. ${f.oldSite ? `Leave the website's own records (for ${code(f.apex)} and ${code(`www.${f.apex}`)}) as they are: the old site keeps running until step ${S.domain}.` : ''}`,
    "3. Where the domain was bought (its registrar), turn DNSSEC off if it is on. Then change the name servers to the two Cloudflare gives.",
    `4. Wait until Cloudflare says the domain is **Active**. Then send an email to the business's address from another account, and one from it: both must arrive. If either doesn't, put the old name servers back and find the missing record.`,
  );

  if (f.form) {
    step('resend', 'Where the enquiry form sends: Resend', 'you');
    push(
      `**Until this is done:** the enquiry form can't send on the live site, and the build refuses live mode without it. Resend sends each enquiry to ${f.form.to ? code(f.form.to) : 'the business inbox'}, with the visitor's address to reply to. Nothing is stored.`,
      '',
      "1. Open a Resend account with the business's email (resend.com). The free plan is enough: 3,000 emails a month, 100 a day.",
      `2. **Domains** > **Add domain**: ${code(f.apex)}. With the DNS on Cloudflare, **Sign in to Cloudflare** adds Resend's records by itself; otherwise add each one it lists in Cloudflare's **DNS Records**, proxy off (DNS only). They sit on \`send.${f.apex}\` and \`resend._domainkey.${f.apex}\`, so they don't touch the business's inbox. Wait until the domain shows **Verified**.`,
      '3. **API Keys** > **Create API key**: sending access, this domain only. Copy it (it is shown once).',
      `4. In Cloudflare: the Worker ${code(f.worker)} > **Settings** > **Variables and Secrets** > **Add**: type **Secret**, name \`RESEND_API_KEY\`, the key as its value. The key never goes in the repository or \`business.ts\`.`,
      '',
      'Nothing to set for the limit on sends: the Worker takes at most 5 enquiries a minute from one visitor (`wrangler.jsonc`), and a person sending more is asked to wait a minute.',
    );

    step('turnstile', 'Keep bots off the form: Turnstile', 'you, recommended');
    push(
      "**Without it:** the form still sends, and the limit on sends and the hidden trap stop most spam, but a script can still get through. Turnstile is Cloudflare's free check that a person is sending: most visitors never see it; a doubtful one gets a box to tick.",
      '',
      ...(f.form.turnstile ? [`\`business.ts\` already has its site key (${code(f.form.turnstile)}): check 1 and 2 are done for this widget.`, ''] : []),
      `1. In Cloudflare: **Turnstile** > **Add widget**. Name it ${code(f.slug)}. Under hostnames add ${code(f.host)}, ${code(f.other)} and the free address's ${code(`${f.worker}.<your-account>.workers.dev`)} (to test on it). Mode: **Managed**. Then **Create**.`,
      `2. Copy the **Secret key**. The Worker ${code(f.worker)} > **Settings** > **Variables and Secrets** > **Add**: type **Secret**, name \`TURNSTILE_SECRET_KEY\`, the secret as its value. Like the Resend key, it never goes in the repository or \`business.ts\`.`,
      `3. Copy the **Site key**: it is public, and goes in \`business.ts\` as \`turnstileSiteKey\` in step ${S.live}. Add the secret first: with the site key and no secret, the form refuses every enquiry until the secret is there.`,
    );
  }

  step('accounts', 'Lock the accounts and the domain', 'you');
  const reportTo = f.email && f.email.toLowerCase().endsWith(`@${f.apex}`) ? f.email : `<an inbox at ${f.apex}>`;
  const dmarc = `\`v=DMARC1; p=none; rua=mailto:${reportTo}\``;
  const dmarcAdd = `add one in Cloudflare's **DNS Records**: type \`TXT\`, name \`_dmarc\`, content ${dmarc}.`;
  push(
    "**Until this is done:** someone who gets into one of these accounts can take the site, its domain or its email, and the business may not find out until they have.",
    '',
    `1. **Two-step sign-in on every account the site depends on:** where ${f.apex} was bought (its registrar), GitHub, Cloudflare${f.form ? ', Resend' : ''}, and the business's Google account (Analytics, Search Console and the Business Profile sit behind it). Whoever controls these controls the site, its domain and its email. Use an authenticator app or a security key where the account offers one, rather than text messages, and keep the backup codes somewhere safe, off the computer. Someone helping signs in with their own login as a member, never with the business's password.`,
    `2. **The transfer lock.** At the registrar, check ${code(f.apex)} has its transfer lock (or registrar lock) on: it stops the domain being moved to another company without the business's say-so. An agent can check: \`whois ${f.apex} | grep -i status\` shows \`clientTransferProhibited\` when it is on. Where the registrar has no such switch, the domain's password (auth code or EPP code) is what guards a transfer: keep it private, and never send it by email.`,
    `3. **DNSSEC, now ${f.apex} is Active on Cloudflare.** DNSSEC signs the domain's records, so nobody can send visitors or email to a fake address in their place. ${onCloudflare(dns) ? 'If it is already on, skip this. ' : `It was turned off at the registrar in step ${S.email}; now it goes back on, with Cloudflare's key. `}In Cloudflare: **DNS** > **Settings** > **DNSSEC** > **Enable DNSSEC**. It shows a DS record (key tag, algorithm 13, digest type 2, digest). At the registrar, add it where DNSSEC or DS records are set (algorithm 13 may be named ECDSA Curve P-256 with SHA-256). Within a day or two Cloudflare shows DNSSEC as **Active**. Some registrars pick it up by themselves.`,
  );
  if (!dns || dns.failed) {
    push(
      `4. **DMARC.** It tells other mail servers what to do with email that pretends to come from ${f.apex}. Check for one: \`dig +short TXT _dmarc.${f.apex}\`. If that prints nothing, ${dmarcAdd} \`p=none\` only watches: nothing is blocked, and reports go to that address. Or turn on Cloudflare's **Email** > **DMARC Management**, which adds the record and reads the reports for you.`,
    );
  } else if (!dns.dmarc.length) {
    push(
      `4. **DMARC: ${f.apex} has none** (looked up ${dns.date}). It tells other mail servers what to do with email that pretends to come from ${f.apex}; without one, anyone can send mail as the business more easily. ${dmarcAdd[0].toUpperCase()}${dmarcAdd.slice(1)} \`p=none\` only watches: nothing is blocked, and reports go to that address. Or turn on Cloudflare's **Email** > **DMARC Management**, which adds the record and reads the reports for you. After a few weeks of reports showing only the business's own email, \`p=quarantine\` sends fakes to spam.`,
    );
  } else {
    push(`4. **DMARC:** ${f.apex} has a record already (step ${S.email} carried it over). Nothing to add.`);
  }

  step('live', 'Live mode');
  push(
    `**Until this is done:** no page can be found on Google${f.form ? ', and the enquiry form sends nothing' : ''}${f.signup ? ', and the sign-up box sends nothing' : ''}.`,
    '',
    `1. **You:** in Google Search Console (search.google.com/search-console, the business's Google account), **Add property** > **URL prefix**: ${code(`${site}/`)}. Choose **HTML tag** and copy the code inside \`content="..."\`. Don't press Verify yet: the tag isn't on the site until it is rebuilt.`,
  );
  if (!f.analyticsId) {
    push(
      `2. **You, optional:** to measure calls${f.form ? ', enquiries' : ''} and the rest, create a Google Analytics property with a web stream for ${code(`${site}/`)} and copy its measurement ID (\`G-...\`). Without it nothing is measured; it goes in as \`analyticsId: 'G-...'\` below.`,
    );
  }
  push(
    `${f.analyticsId ? 2 : 3}. In \`src/content/business.ts\`, set the \`live\` block to:`,
    '',
    ...liveBlock(f).map((l) => `   ${l}`),
    '',
    ...(f.form ? [`   \`to\` is the inbox enquiries go to; \`from\` must be on the domain verified in Resend. ${f.form.turnstile ? `\`turnstileSiteKey\` is Turnstile's site key (step ${S.turnstile}).` : `With Turnstile (step ${S.turnstile}), add a line inside it: \`turnstileSiteKey: '<its site key>',\`.`}`, ''] : []),
    `${f.analyticsId ? 3 : 4}. Run \`npm run build\`. It refuses a half-set live site and says what is missing. Then commit and push: Cloudflare rebuilds the site.`,
    ...(f.form
      ? [
          `${f.analyticsId ? 4 : 5}. On the free address, send a test enquiry with your own email. It must arrive at ${f.form.to ? code(f.form.to) : 'the inbox'}, and Reply must go to the address you typed. If the form says it couldn't send, the Worker's **Observability** logs say why (most often the Resend domain isn't verified yet, or a key or secret is missing). With Turnstile, its check shows above the button; if the check shows an error, the free address is missing from the widget's hostnames (step ${S.turnstile}).`,
        ]
      : []),
  );

  step('domain', `Put the site on ${f.host}`, 'you');
  push(
    `**Until this is done:** visitors to ${f.host} ${f.oldSite ? 'still see the old site' : "don't see the new one"}.`,
    '',
    `1. The Worker ${code(f.worker)} > **Settings** > **Domains & Routes** > **Add** > **Custom Domain**: ${code(f.host)}. Cloudflare points ${f.host} at the new site and makes its certificate. If it refuses because a CNAME record exists for ${f.host}, delete that record (it points at the old host) and add the domain again.`,
    `2. ${code(f.other)} must lead to ${code(f.host)} too. In **DNS** > **Records**, replace its record with an \`A\` record for ${code(f.other === f.apex ? '@' : 'www')}, value \`192.0.2.0\`, **proxied**. Then **Rules** > **Redirect Rules** > the template **${f.host === f.apex ? 'Redirect from WWW to root' : 'Redirect from root to WWW'}**, status 301.`,
    '3. **SSL/TLS** > **Edge Certificates**: turn **Always Use HTTPS** on.',
  );

  step('checks', 'Check the live site');
  const kept = f.redirects.kept.slice(0, 10);
  push('Open each of these, or have an agent fetch them:', '');
  if (f.redirects.total) {
    push(
      `- **Old addresses lead to their new pages.** For example (\`curl -sI <address>\` shows a 301 and the new page as \`location\`):`,
      '',
      ...kept.map((r) => `  - ${site}${r.from} → ${r.to}`),
      ...(f.redirects.kept.length > kept.length ? [`  - and ${f.redirects.kept.length - kept.length} more: the full list is \`src/content/redirects.json\`; the host's copy is \`out/_redirects\``] : []),
      '',
    );
    if (f.redirects.skipped.length) {
      push(`  Cloudflare's redirects file can't hold ${plural(f.redirects.skipped.length, 'old address', 'old addresses')}:`, '');
      for (const s of f.redirects.skipped) push(`  - ${code(s.from)}${s.to ? ` (to ${s.to})` : ''}: ${s.why}`);
      const query = f.redirects.skipped.filter((s) => /query string|pattern/.test(s.why));
      if (query.length) {
        push(
          '',
          '  An address with a query string (or a `*` or `:`) needs a rule of its own, where it still gets visits: **Rules** > **Redirect Rules** > **Create rule** > **Custom filter expression** > **Edit expression**, for example',
          '',
          ...query.slice(0, 1).flatMap((s) => {
            const [path, q = ''] = s.from.split('?');
            const to = s.to ? new URL(s.to, `${site}/`).href : "the new page's full address";
            return [`  \`(http.request.uri.path eq "${path}" and http.request.uri.query eq "${q}")\``, '', `  then **Static**, ${s.to ? code(to) : to}, 301. The free plan allows only a few such rules: keep the ones Search Console shows still get visits.`];
          }),
        );
      }
      push('');
    }
  }
  push(
    `- **The files for search engines:** ${site}/sitemap.xml lists ${plural(f.pages.length, 'page')}; ${site}/robots.txt says \`Allow: /\` and names the sitemap; ${site}/llms.txt names the business and its pages.`,
    `- **No page is hidden from Google:** \`curl -s ${site}/ | grep -i noindex\` prints nothing, on the home page and on one more page.${f.privatePages ? ' (The cart, wish list and account pages keep theirs on purpose.)' : ''}`,
    ...(f.form ? [`- **An enquiry arrives:** send one on ${f.host}. It must reach ${f.form.to ? code(f.form.to) : 'the inbox'}, not in spam, and Reply must go to the visitor's address.`] : []),
    ...(f.signup
      ? [`- **A sign-up reaches the list:** sign up with your own email in the footer's box ("${f.signup.title}"), then check the address is on the list${f.signup.action ? ` at ${code(new URL(f.signup.action).host)}` : ''}. This path is new: if it isn't there, the box needs looking at before the business relies on it.`]
      : []),
    ...(f.booking ? [`- **Booking works:** the booking button opens ${code(new URL(f.booking).host)}.`] : []),
    ...(f.analyticsId
      ? [
          `- **Measuring works:** in Google Analytics, **Reports** > **Realtime**, while you use the site: ${eventsOf(f).join(', ')}. Then, in **Admin** > **Key events**, mark ${f.form ? '`generate_lead`' : '`call_click`'}${f.signup ? ' and `newsletter_signup`' : ''} as key events.`,
        ]
      : []),
  );

  step('console', 'Google Search Console', 'you');
  push(
    "**Until this is done:** Google finds the new site only by itself, slowly, and nobody can see how it is doing in search.",
    '',
    `1. In the property from step ${S.live}, press **Verify**: the tag is on every page now.`,
    `2. **Sitemaps**: submit \`sitemap.xml\`.`,
    `3. **URL inspection**: the home page, then the main pages, one at a time > **Request indexing**:`,
    '',
    ...f.pages
      .filter((p) => !p.privacy)
      .slice(0, 8)
      .map((p) => `   - ${site}${p.path}`),
  );

  if (f.oldSite) step('keep', 'Keep the old site a few weeks', 'you');
  if (f.oldSite) push(
    'Keep the old hosting, and its files, for a few weeks after the switch. Cancel it only when:',
    '',
    `- the business's email has worked since step ${S.email} (it doesn't depend on the old host any more);`,
    '- Search Console shows the new pages indexed and the old addresses redirecting;',
    '- nothing else lives there: other mailboxes, other subdomains, files other sites link to.',
  );

  const leftOut = [
    ...(f.chat ? [`The chat (${f.chat}) still says "Not sent" and offers the phone and email: connecting it to the business's own chat service is not built yet.`] : []),
    ...(f.privatePages ? ["The shop's checkout and sign-in stay on the shop's own service: connecting them is a separate job."] : []),
  ];
  if (leftOut.length) push('', '## Not covered by this guide', '', ...leftOut.map((l) => `- ${l}`));
  return `${out.join('\n')}\n`;
}

const readPlan = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

export function nameWorker(file, name) {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  const now = /"name"\s*:\s*"([^"]*)"/.exec(text)?.[1] ?? null;
  if (now !== 'site') return now;
  writeFileSync(file, text.replace(/("name"\s*:\s*)"site"/, `$1"${name}"`));
  return name;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  process.chdir(project);
  const { createJiti } = await import('jiti');
  const src = resolve(project, 'src');
  const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
  const { site } = await jiti.import(`${src}/content/data.ts`);
  const live = await jiti.import(`${src}/lib/live.ts`);
  const out = join(project, 'out');
  const worker = nameWorker(join(project, 'wrangler.jsonc'), workerName(site.business.slug));
  const facts = factsOf(site, live, {
    redirects: readRedirects(join(project, 'src/content/redirects.json')),
    isPage: existsSync(out) ? pageIn(out) : undefined,
    worker,
    git: existsSync(join(project, '.git')),
    oldSite: !readPlan(join(project, 'plan.json')).fromScratch,
  });
  const dns = args.includes('--no-dns') || !facts.realAddress ? null : await lookupEmail(facts.apex);
  const at = args.indexOf('--out');
  const file = resolve(project, at >= 0 ? args[at + 1] : 'LAUNCH.md');
  writeFileSync(file, guideFor(facts, dns));
  console.log(`launch-guide: ${relative(process.cwd(), file)}, the going-live guide for ${facts.host}${worker ? ` (Worker ${facts.worker})` : ''}`);
  if (dns?.failed) console.log('launch-guide: the email records lookup got no answer; the guide says how to look them up');
}
