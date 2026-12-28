# Search visibility

Newsbeat uses `https://www.rarebird.network` as its canonical origin. [Site metadata](../apps/web/lib/seo.ts) defines the site directory, titles, canonical URLs, structured data and social cards. Public pages use the [Newsbeat preview image](../apps/web/public/brand/newsbeat-social.png).

## When adding a public page

1. Add the page to `SITE_DIRECTORY` so the human-readable directory and XML sitemap stay aligned. Exclude redirect aliases, filtered variants, private routes and API endpoints.
2. Use `pageMetadata` with a unique title, useful description and canonical path. Keep provider calls out of metadata generation.
3. Check the [crawler rules](../apps/web/app/robots.ts) and rendered HTML. The crawler rules exclude API and authentication handlers. Authorization stays on the server.

## Local verification

Follow the [development guide](DEVELOPMENT.md) to build the app. With the local server running, adjust the loopback URL below to match its port.

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3012 npm run test:ui -w rarebird-web -- e2e/seo.spec.ts --project=desktop-dark
```

The [SEO tests](../apps/web/e2e/seo.spec.ts) inspect server HTML with JavaScript disabled. Check that the [public sitemap](https://www.rarebird.network/sitemap.xml) lists the expected pages after deployment. Use the `sc-domain:rarebird.network` property in Google Search Console for indexing and traffic reports.
