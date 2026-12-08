import type { Metadata } from 'next';
import { Archivo, Source_Sans_3 } from 'next/font/google';
import type { ReactNode } from 'react';

import { ScrollToTop } from '@/components/common/ScrollToTop';
import { SiteLayout, siteLayoutMetadata } from '@/components/site/SitePages';
import { site } from '@/content/data';

import './globals.css';
// After globals.css: the theme sets the brand's values over the default tokens.
import './theme.css';

// The brand's two faces, loaded with next/font. theme.css reads their variables.
const head = Archivo({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-head', display: 'swap' });
const body = Source_Sans_3({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-sans', display: 'swap' });

/**
 * The business's name as the default title, its favicon, and noindex on every page: until the redesign replaces the
 * live site on the business's own domain it is a preview, and a preview is never indexed (public/robots.txt says the
 * same).
 */
export const metadata: Metadata = { ...siteLayoutMetadata(site), robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>
        <ScrollToTop />
        <SiteLayout site={site} fonts={[head, body]}>
          {children}
        </SiteLayout>
      </body>
    </html>
  );
}
