import "./styles/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Layout } from "./components/Layout";
import { useSession } from "./lib/auth";
import { applyTheme } from "./lib/theme";
import { Article } from "./pages/Article";
import { Discover } from "./pages/Discover";
import { Category, Publication } from "./pages/Publication";
import { Search } from "./pages/Search";
import { Account, Following, NotFound, Profile, Shelves } from "./pages/Shelves";

applyTheme();

function MeRedirect() {
  // /account is the mobile "Me" tab; same component either way.
  useSession();
  return <Account />;
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Discover /> },
      { path: "/search", element: <Search /> },
      { path: "/a/:id", element: <Article /> },
      { path: "/p/:slug", element: <Publication /> },
      { path: "/c/:name", element: <Category /> },
      { path: "/me", element: <Shelves /> },
      { path: "/following", element: <Following /> },
      { path: "/u/:handle", element: <Profile /> },
      { path: "/account", element: <MeRedirect /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
