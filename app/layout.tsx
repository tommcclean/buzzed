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

// If the page arrives without its styles, for example part way through an update, get it again. Gives up after four goes.
const heal = `addEventListener('load',function(){var k='buzzed.heal',s=sessionStorage,n;try{n=+s.getItem(k)||0;if(getComputedStyle(document.documentElement).getPropertyValue('--green')){s.removeItem(k);return}if(n>3)return;s.setItem(k,n+1)}catch(e){return}setTimeout(function(){caches.keys().then(function(a){return Promise.all(a.map(function(c){return caches.delete(c)}))}).catch(function(){}).then(function(){location.replace(location.pathname+location.search)})},n*3000)})`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en-GB" className={`${slab.variable} ${sans.variable}`}><body><script dangerouslySetInnerHTML={{ __html: heal }} />{children}<Everywhere /></body></html>;
}
