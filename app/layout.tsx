import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Everywhere } from '../components/ui.tsx';
import './globals.css';

const slab = localFont({ src: '../fonts/alfa-slab-one.woff2', variable: '--slab', display: 'swap', fallback: ['Rockwell', 'Georgia', 'serif'] });
const sans = localFont({ src: '../fonts/work-sans.woff2', variable: '--sans', weight: '100 900', display: 'swap', fallback: ['Arial', 'sans-serif'] });
const description = 'Build a quiz, put it on the TV, and turn every phone into a buzzer. Free, with no sign-up.';

export const metadata: Metadata = {
  metadataBase: new URL('https://buzzed.tommcclean.me'),
  title: { default: 'Buzzed: A Quiz Night in Your Browser', template: '%s | Buzzed' },
  description,
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192' }], apple: '/icon-180.png' },
  appleWebApp: { capable: true, title: 'Buzzed', statusBarStyle: 'black-translucent' },
  openGraph: { title: 'Buzzed', description, url: '/', siteName: 'Buzzed', images: ['/social.png'], locale: 'en_GB', type: 'website' },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f3d2e' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB" className={`${slab.variable} ${sans.variable}`}><body>{children}<Everywhere /></body></html>;
}
