/*
 * Root route (React Router framework mode): the HTML document, the query cache and the root
 * error screen. Pages live in routes.ts; the app chrome (header, tab bar) is routes/layout.tsx.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

import { DEFAULT_DESCRIPTION, SITE } from "../shared/page";
import { RouteError } from "./components/RouteError";
import { queryClient } from "./lib/api";
import { serverQueryClient } from "./lib/page";

import appCss from "./styles/app.css?url";

export const links = () => [
  { rel: "stylesheet", href: appCss },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

// Apply the saved theme before first paint to avoid a flash (lib/theme.ts owns it afterwards).
const THEME = `try{var t=localStorage.getItem("starter-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set by the inline script before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
        {/* Browser chrome colors can't read CSS variables: these mirror --bg in tokens.css. */}
        {/* oxlint-disable-next-line stxcks/no-hex-colors -- theme-color meta needs a literal; mirrors the light --bg token. */}
        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        {/* oxlint-disable-next-line stxcks/no-hex-colors -- theme-color meta needs a literal; mirrors the dark --bg token. */}
        <meta name="theme-color" content="#101012" media="(prefers-color-scheme: dark)" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content={SITE} />
        {/* oxlint-disable-next-line react/no-danger -- constant inline script (no user data); must run before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/** Pages without their own meta (the canvas, errors) still get a title and description. */
export const meta = () => [{ title: SITE }, { name: "description", content: DEFAULT_DESCRIPTION }];

export default function App() {
  // One cache per server render (never shared between visitors); the module cache in the browser.
  const [client] = useState(() => (typeof window === "undefined" ? serverQueryClient() : queryClient));
  return (
    <QueryClientProvider client={client}>
      <Outlet />
    </QueryClientProvider>
  );
}

export const ErrorBoundary = RouteError;
