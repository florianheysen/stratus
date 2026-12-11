import "./index.css";
import { StrictMode, forwardRef } from "react";
import { createRoot } from "react-dom/client";
import { Link as RRLink, RouterProvider } from "react-router";
import { LinkProvider, Toasty, TooltipProvider, type LinkComponentProps } from "@cloudflare/kumo";
import { QueryClientProvider } from "@tanstack/react-query";
import { SkulletProvider } from "skullet/react";
import "skullet/styles.css";
import { router } from "./router";
import { queryClient } from "./lib/data";

// Route every Kumo link (Sidebar, Breadcrumbs, DropdownMenu.LinkItem…) through React Router.
const AppLink = forwardRef<HTMLAnchorElement, LinkComponentProps>(({ href, ...rest }, ref) => {
  if (!href || /^(https?:|mailto:)/.test(href)) return <a ref={ref} href={href} {...rest} />;
  return <RRLink ref={ref} to={href} {...rest} />;
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
    <SkulletProvider mode="system" reveal="smart" theme={{ radius: "6px", animation: "shimmer" }}>
    <LinkProvider component={AppLink}>
      <TooltipProvider>
        <Toasty>
          <RouterProvider router={router} />
        </Toasty>
      </TooltipProvider>
    </LinkProvider>
    </SkulletProvider>
    </QueryClientProvider>
  </StrictMode>,
);
