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

// Noindex on every page until `business.live.mode` is 'live' (lib/live.ts).
export const metadata: Metadata = siteLayoutMetadata(site);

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
