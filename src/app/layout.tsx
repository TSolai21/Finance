import type { Metadata, Viewport } from 'next'
import '../index.css'
import './workspace.css'
import './interactions.css'
import './steps.css'
import './theme.css'
import './loaders.css'
import './experience.css'
import './finish.css'
import { AppQueryProvider } from '@/lib/react-query'
import { ClientLayout } from './ClientLayout'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e8055',
}

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/favicon.svg?v=2', type: 'image/svg+xml', sizes: 'any' },
    ],
    apple: { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
  title: 'RAM Finance — Field & Operations',
  description: 'RAM Finance Loan Management Platform',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'RAM Finance',
  },
  formatDetection: {
    telephone: false,
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(() => {
          let theme;
          try { theme = localStorage.getItem("ram-finance-v2-theme") } catch {}
          document.documentElement.dataset.palette=theme||"light";
          try {document.documentElement.dataset.reduce=localStorage.getItem("ram21:reduce")||""} catch {}
          document.documentElement.dataset.theme =
            theme && theme !== "system" ? (theme==="dark"?"dark":"light") :
            theme==="system" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        })()` }} />
      </head>
      <body className="antialiased ">
        <AppQueryProvider>
          <ClientLayout>{children}</ClientLayout>
        </AppQueryProvider>
      </body>
    </html>
  )
}