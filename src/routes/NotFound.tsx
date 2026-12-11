import { Link } from "react-router";
import { ArrowLeftIcon, CompassIcon } from "@phosphor-icons/react";
import { Page } from "../components/ui";

export function NotFound() {
  return (
    <Page className="flex max-w-[480px] flex-col items-center pt-24 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl bg-kumo-base text-kumo-subtle ring-1 ring-kumo-hairline">
        <CompassIcon size={24} />
      </span>
      <div className="mt-5 font-mono text-xs text-kumo-subtle">404</div>
      <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.01em] text-kumo-strong">Page not found</h1>
      <p className="mt-1 text-[13px] text-kumo-subtle">The project or page you're looking for doesn't exist, or you don't have access to it.</p>
      <Link to="/" className="mt-6 inline-flex h-8 items-center gap-1.5 rounded-lg bg-kumo-base px-3 text-[13px] font-medium text-kumo-default ring-1 ring-kumo-line hover:bg-kumo-tint">
        <ArrowLeftIcon size={12} /> Back to dashboard
      </Link>
    </Page>
  );
}
