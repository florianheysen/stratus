import { Link, useParams } from "react-router";
import { RocketLaunchIcon } from "@phosphor-icons/react";
import { Skeleton } from "skullet/react";
import { useDeployments, type Deployment } from "../lib/data";
import { SAMPLE_DEPLOYMENTS } from "../lib/samples";
import { Avatar, ErrorState, Page, PageTitle, StatusDot } from "../components/ui";

type Event = { when: string; who: string; icon: typeof RocketLaunchIcon; text: React.ReactNode; to?: string; meta?: React.ReactNode };

export function RecentsPage() {
  const q = useDeployments();

  return (
    <Page>
      <PageTitle title="Recents" description="Latest Worker versions across this account, most recent first." />
      {q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <Skeleton id="recents:list" data={q.data} sample={SAMPLE_DEPLOYMENTS}>
          {(deployments) => <EventList deployments={deployments} />}
        </Skeleton>
      )}
    </Page>
  );
}

function EventList({ deployments }: { deployments: Deployment[] }) {
  const { team } = useParams();
  const events: Event[] = deployments.slice(0, 30).map((d) => ({
    when: d.created,
    who: d.author === "—" ? d.source || "Cloudflare" : d.author,
    icon: RocketLaunchIcon,
    to: `/${team}/${d.project}/deployments/${d.id}`,
    text: <>uploaded a version of <b className="font-medium text-kumo-strong">{d.project}</b>{d.current ? " (live)" : ""} · {d.commitMessage}</>,
    meta: <StatusDot state={d.state} />,
  }));

  if (events.length === 0) return <p className="rounded-lg bg-kumo-base px-4 py-10 text-center text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline">No activity yet.</p>;
  return (
    <ol className="relative overflow-hidden rounded-lg bg-kumo-base ring-1 ring-kumo-hairline">
      {events.map((e, i) => (
        <li key={i} className="border-b border-kumo-hairline last:border-b-0">
          <Link to={e.to ?? "#"} className="flex min-h-14 items-center gap-3 px-4 py-3 text-[14px] hover:bg-kumo-tint active:bg-kumo-tint sm:py-0 sm:text-[13px]">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-kumo-recessed text-kumo-subtle ring-1 ring-kumo-hairline">
              <e.icon size={14} />
            </span>
            <span className="hidden sm:block"><Avatar name={e.who} size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-kumo-subtle sm:block sm:truncate">
                <span className="font-medium text-kumo-default">{e.who}</span> {e.text}
              </span>
              <span className="mt-0.5 block text-xs text-kumo-subtle sm:hidden">{e.when}</span>
            </span>
            {e.meta && <span className="hidden w-24 shrink-0 sm:block">{e.meta}</span>}
            <span className="hidden w-20 shrink-0 text-right text-kumo-subtle sm:block">{e.when}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
