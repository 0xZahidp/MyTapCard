import { useEffect, useRef, useState } from "react";
import { PREVIEW_DESIGN, PREVIEW_READY, type DesignFields } from "@/lib/design-preview";

interface CardFrameProps {
  src: string;
  title: string;
  /** Sent to the card on every change, so it never has to reload */
  design: Partial<DesignFields>;
  /** Screen width to show the card at, in pixels. It is scaled to fit the box. */
  screenWidth: number;
  className?: string;
}

/** The real public card, scaled down to fit. */
export function CardFrame({ src, title, design, screenWidth, className = "" }: CardFrameProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latest = useRef(design);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setBox({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    latest.current = design;
    send(frameRef.current, design);
  }, [design]);

  useEffect(() => {
    // The card says when it is ready, so changes made while it loads aren't lost
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === PREVIEW_READY) send(frameRef.current, latest.current);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const scale = box.width / screenWidth;
  return (
    <div ref={boxRef} className={`relative overflow-hidden bg-card ${className}`}>
      <iframe
        ref={frameRef}
        title={title}
        src={src}
        className="absolute left-0 top-0 origin-top-left border-0"
        style={{
          width: screenWidth,
          height: scale ? box.height / scale : 0,
          transform: `scale(${scale || 1})`,
        }}
      />
    </div>
  );
}

function send(frame: HTMLIFrameElement | null, design: Partial<DesignFields>) {
  frame?.contentWindow?.postMessage({ type: PREVIEW_DESIGN, design }, window.location.origin);
}
