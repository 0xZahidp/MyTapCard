import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChevronDown, GripVertical, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReorderButtons } from "@/components/ui/reorder-buttons";
import { Switch } from "@/components/ui/switch";
import { useTr } from "@/hooks/use-tr";

const GAP = 8;
// Dragging this close to the top or bottom of the screen scrolls the page
const EDGE_TOP = 100;
const EDGE_BOTTOM = 140;

interface DragState {
  from: number;
  to: number;
  offset: number;
  height: number;
}

const DragContext = createContext<{
  drag: DragState | null;
  start: (index: number, event: PointerEvent<HTMLElement>) => void;
}>({ drag: null, start: () => {} });

/**
 * Rows only slide visually while one is dragged. The new order is reported once, on drop,
 * so a fast drag can't mix it up.
 */
export function SortableList({
  ids,
  onReorder,
  children,
}: {
  ids: string[];
  onReorder: (ids: string[]) => void;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef<() => void>(() => {});
  const [drag, setDrag] = useState<DragState | null>(null);

  useEffect(() => () => stopRef.current(), []);

  function start(from: number, event: PointerEvent<HTMLElement>) {
    const list = listRef.current;
    if (!list || event.button !== 0) return;
    stopRef.current();

    const handle = event.currentTarget;
    const rows = Array.from(list.children) as HTMLElement[];
    const heights = rows.map((row) => row.offsetHeight);
    const top = rows[from].offsetTop;
    const maxTop = list.offsetHeight - heights[from];
    const grabbedAt = event.clientY - list.getBoundingClientRect().top;
    let pointerY = event.clientY;
    let to = from;
    let frame = 0;

    function update() {
      const moved = pointerY - list!.getBoundingClientRect().top - grabbedAt;
      const y = Math.min(maxTop, Math.max(0, top + moved));
      // Count the other rows whose middle is above the dragged row's top edge
      let stackTop = 0;
      to = 0;
      heights.forEach((height, index) => {
        if (index === from) return;
        if (y > stackTop + height / 2) to++;
        stackTop += height + GAP;
      });
      setDrag({ from, to, offset: y - top, height: heights[from] });
    }
    function autoScroll() {
      // Only towards the edge the finger moved to, not wherever the drag began
      const moved = pointerY - event.clientY;
      const step =
        moved < 0 && pointerY < EDGE_TOP
          ? -10
          : moved > 0 && pointerY > window.innerHeight - EDGE_BOTTOM
            ? 10
            : 0;
      if (step) {
        window.scrollBy(0, step);
        update();
      }
      frame = requestAnimationFrame(autoScroll);
    }
    function onMove(next: globalThis.PointerEvent) {
      pointerY = next.clientY;
      update();
    }
    function stop() {
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", stop);
      stopRef.current = () => {};
      setDrag(null);
    }
    function onUp(last: globalThis.PointerEvent) {
      onMove(last);
      stop();
      if (to === from) return;
      const next = ids.filter((_, index) => index !== from);
      next.splice(to, 0, ids[from]);
      onReorder(next);
    }

    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", stop);
    stopRef.current = stop;
    frame = requestAnimationFrame(autoScroll);
    update();
  }

  return (
    <DragContext.Provider value={{ drag, start }}>
      <div ref={listRef} className="relative flex flex-col" style={{ gap: GAP }}>
        {children}
      </div>
    </DragContext.Provider>
  );
}

function rowStyle(drag: DragState | null, index: number): CSSProperties | undefined {
  if (!drag) return undefined;
  if (index === drag.from) {
    return {
      transform: `translateY(${drag.offset}px)`,
      zIndex: 10,
      boxShadow: "0 12px 32px rgb(25 13 48 / 0.18)",
    };
  }
  const space = drag.height + GAP;
  const shift =
    index > drag.from && index <= drag.to
      ? -space
      : index < drag.from && index >= drag.to
        ? space
        : 0;
  return { transform: `translateY(${shift}px)`, transition: "transform 150ms ease" };
}

/** What every row needs from the list it is in. */
export interface RowControls {
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  onMove: (delta: -1 | 1) => void;
}

/** One short line that opens on tap and is dragged by its handle. */
export function SortableRow({
  icon,
  title,
  subtitle,
  shown,
  onShownChange,
  onDelete,
  controls,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: ReactNode;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  onDelete: () => void;
  controls: RowControls;
  children: ReactNode;
}) {
  const { tr } = useTr();
  const { drag, start } = useContext(DragContext);
  const { index, total, open, onToggle, onMove } = controls;
  const rowRef = useRef<HTMLDivElement>(null);

  // A new link opens at the end of the list, which may be off the screen
  useEffect(() => {
    if (open) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  function onHandleKey(event: KeyboardEvent) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    onMove(event.key === "ArrowUp" ? -1 : 1);
  }

  return (
    <div
      ref={rowRef}
      className="relative scroll-mb-28 scroll-mt-20 rounded-2xl border border-border bg-card"
      style={rowStyle(drag, index)}
    >
      <div className="flex items-center gap-1 pr-3">
        <button
          type="button"
          aria-label={tr("Move {name}. Drag, or use the up and down arrow keys.", { name: title })}
          onPointerDown={(event) => start(index, event)}
          onKeyDown={onHandleKey}
          className="grid h-14 w-10 shrink-0 cursor-grab touch-none select-none place-items-center rounded-l-2xl text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left"
        >
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-lg text-primary ${shown ? "" : "opacity-50"}`}
          >
            {icon}
          </span>
          <span className={`min-w-0 flex-1 ${shown ? "" : "opacity-50"}`}>
            <span className="block truncate text-sm font-semibold">{title}</span>
            <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
        <Switch
          className="ml-2"
          checked={shown}
          onCheckedChange={onShownChange}
          aria-label={tr("Show {name} on your card", { name: title })}
        />
      </div>
      {open && (
        <div className="border-t border-border p-3">
          {children}
          <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
            <ReorderButtons index={index} total={total} onMove={onMove} />
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="h-4 w-4" /> {tr("Delete")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
