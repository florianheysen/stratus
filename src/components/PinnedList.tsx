// Pinned projects in the sidebar, reordered by drag and drop (Atlassian's Pragmatic drag and drop).
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Tooltip, cn } from "@cloudflare/kumo";
import { PushPinSlashIcon } from "@phosphor-icons/react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { draggable, dropTargetForElements, monitorForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { attachClosestEdge, extractClosestEdge, type Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import { reorderWithEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/util/reorder-with-edge";
import { usePinned } from "../lib/pins";
import { ProjectIcon } from "./ui";

const KIND = "pinned-project";
const isPinnedDrag = (data: Record<string | symbol, unknown>) => data.kind === KIND;

export function PinnedList({ team }: { team: string }) {
  const { pinned, toggle, setOrder } = usePinned(team);

  useEffect(
    () =>
      monitorForElements({
        canMonitor: ({ source }) => isPinnedDrag(source.data),
        onDrop({ source, location }) {
          const target = location.current.dropTargets[0];
          if (!target) return;
          const startIndex = pinned.indexOf(source.data.name as string);
          const indexOfTarget = pinned.indexOf(target.data.name as string);
          if (startIndex < 0 || indexOfTarget < 0) return;
          setOrder(reorderWithEdge({ list: pinned, startIndex, indexOfTarget, closestEdgeOfTarget: extractClosestEdge(target.data), axis: "vertical" }));
        },
      }),
    [pinned, setOrder],
  );

  if (pinned.length === 0) {
    return <p className="truncate px-3 py-1 text-xs text-kumo-inactive opacity-0 transition-opacity duration-150 group-hover/pins:opacity-100">Pin from a project’s ⋯ menu</p>;
  }
  return (
    <ul className="flex flex-col gap-0.5">
      {pinned.map((name) => (
        <PinnedItem key={name} name={name} to={`/${team}/${name}`} onUnpin={() => toggle(name)} />
      ))}
    </ul>
  );
}

function PinnedItem({ name, to, onUnpin }: { name: string; to: string; onUnpin: () => void }) {
  const itemRef = useRef<HTMLLIElement>(null);
  const handleRef = useRef<HTMLAnchorElement>(null);
  const [dragging, setDragging] = useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);

  useEffect(() => {
    const item = itemRef.current;
    const handle = handleRef.current;
    if (!item || !handle) return;
    return combine(
      draggable({
        element: handle,
        getInitialData: () => ({ kind: KIND, name }),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: item,
        canDrop: ({ source }) => isPinnedDrag(source.data) && source.data.name !== name,
        getData: ({ input, element }) => attachClosestEdge({ kind: KIND, name }, { input, element, allowedEdges: ["top", "bottom"] }),
        onDrag: ({ self }) => setEdge(extractClosestEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      }),
    );
  }, [name]);

  return (
    <li ref={itemRef} className="group relative">
      <Link
        ref={handleRef}
        to={to}
        className={cn(
          "flex h-[34px] items-center gap-2.5 rounded-lg pr-9 pl-3 text-[13px] font-medium text-kumo-default transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-strong active:bg-kumo-recessed active:duration-0 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
          dragging && "opacity-40",
        )}
      >
        <ProjectIcon name={name} size={16} />
        <span className="truncate">{name}</span>
      </Link>
      <Tooltip
        content="Unpin"
        side="right"
        render={
          <button
            aria-label={`Unpin ${name}`}
            onClick={onUnpin}
            className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-kumo-subtle opacity-0 transition-opacity duration-150 hover:bg-kumo-recessed hover:text-kumo-strong group-hover:opacity-100 focus-visible:opacity-100 outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50"
          >
            <PushPinSlashIcon size={14} />
          </button>
        }
      />
      {edge && (
        <span
          aria-hidden
          className={cn("pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-kumo-brand", edge === "top" ? "-top-[2px]" : "-bottom-[2px]")}
        />
      )}
    </li>
  );
}
