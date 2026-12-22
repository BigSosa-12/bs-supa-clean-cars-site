import { defineConfig } from 'vite';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const cfg = JSON.parse(fs.readFileSync('./site.config.json', 'utf8'));
const siteUrl = (process.env.SITE_URL || cfg.siteUrl || '').replace(/\/$/, '');
const NAME = "B's Supa Clean Cars LLC";
const DESC =
  "Mobile interior car and SUV detailing in Battle Creek, Michigan and the surrounding 30-mile area. Clear prices, text-to-book appointments, and request-a-time booking. Open daily 9:30 am to 9 pm.";

const offers = [
  ['Standard Service', 150], ['Deep Clean Package', 185], ['Supa Clean Package', 225],
  ['SUV Standard Service', 175], ['SUV Deep Clean Package', 225], ['SUV Supa Clean Package', 250],
].map(([name, price]) => ({
  '@type': 'Offer', priceCurrency: 'USD', price: String(price),
  itemOffered: { '@type': 'Service', name },
}));

const jsonld = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: NAME,
  description: DESC,
  founder: { '@type': 'Person', name: 'Brian Battle' },
  address: { '@type': 'PostalAddress', addressLocality: 'Battle Creek', addressRegion: 'MI', addressCountry: 'US' },
  areaServed: {
    '@type': 'GeoCircle',
    geoMidpoint: { '@type': 'GeoCoordinates', latitude: 42.3212, longitude: -85.1797 },
    geoRadius: 48280,
  },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],
    opens: '09:30',
    closes: '21:00',
  },
  award: `${cfg.award.title}, ${cfg.award.place}, ${cfg.award.category}`,
  makesOffer: offers,
  ...(siteUrl && { url: siteUrl + '/', image: siteUrl + '/og-image.jpg' }),
  ...(cfg.phone && { telephone: '+1' + cfg.phone.replace(/\D/g, '').slice(-10) }),
  ...(cfg.email && { email: cfg.email }),
  ...((cfg.googleProfileUrl || cfg.facebookUrl) && { sameAs: [cfg.googleProfileUrl, cfg.facebookUrl].filter(Boolean) }),
};

const head = (page) =>
  siteUrl
    ? `<link rel="canonical" href="${siteUrl}/${page}">
    <meta property="og:url" content="${siteUrl}/${page}">
    <meta property="og:image" content="${siteUrl}/og-image.jpg">
    <meta name="twitter:image" content="${siteUrl}/og-image.jpg">`
    : '';

// Security: a strict Content-Security-Policy, injected into every built page. Visitors can read and use the site
// normally; the browser refuses any script, frame, form post or network call that is not on this allow-list, so
// injected code cannot run or send data anywhere else. Hosts come from site.config.json so they never drift.
const origin = (u) => { try { return new URL(u).origin; } catch { return ''; } };
const connectHosts = [origin(cfg.analyticsEndpoint), origin(cfg.formEndpoint)].filter(Boolean);
const formHosts = [origin(cfg.formEndpoint)].filter(Boolean);
const csp = (html) => {
  const hashes = [...html.matchAll(/<script>([^<]+)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${connectHosts.join(' ')}`.trim(),
    `form-action 'self' ${formHosts.join(' ')}`.trim(),
    "base-uri 'self'", "object-src 'none'", "frame-src 'none'", "worker-src 'self' blob:", "manifest-src 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
};

function sitePlugin() {
  return {
    name: 'site-tokens',
    transformIndexHtml(html, ctx) {
      const page = ctx.filename.endsWith('index.html') ? '' : ctx.path.replace(/^\//, '');
      const out = html
        .replace('<!--SEO-->', head(page))
        .replace('<!--JSONLD-->', page === '' ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : '');
      if (ctx.server) return out; // dev server needs inline HMR scripts, so no policy there
      return out.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${csp(out)}">
    <meta name="referrer" content="strict-origin-when-cross-origin">`);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset', fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n${siteUrl ? `Sitemap: ${siteUrl}/sitemap.xml\n` : ''}`,
      });
      if (siteUrl) {
        const urls = ['', 'privacy.html', 'terms.html']
          .map((p) => `  <url><loc>${siteUrl}/${p}</loc></url>`).join('\n');
        this.emitFile({
          type: 'asset', fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
        });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [sitePlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        terms: resolve(import.meta.dirname, 'terms.html'),
        owner: resolve(import.meta.dirname, 'owner.html'),
      },
    },
  },
});
