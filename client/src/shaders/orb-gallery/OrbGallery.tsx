import { useEffect, useRef, useState, useMemo, type CSSProperties } from "react";

import orbGallerySource from "./sources/orb-gallery.html?raw";

export type OrbGalleryProps = {
  className?: string;
  style?: CSSProperties;
  background?: boolean;
};

export function OrbGallery({ className = "", style, background = false }: OrbGalleryProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [documentVisible, setDocumentVisible] = useState(() => (
    typeof document === "undefined" || !document.hidden
  ));
  const [hostVisible, setHostVisible] = useState(true);
  const [ready, setReady] = useState(true);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      setHostVisible(entry?.isIntersecting ?? true);
    }, { rootMargin: "80px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const update = () => setDocumentVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const mounted = hostVisible && documentVisible;

  const finalSource = useMemo(() => {
    let src = orbGallerySource;
    if (typeof window !== "undefined") {
      src = src.replace('<head>', `<head><base href="${window.location.origin}/" />`);
    }
    if (!background) return src;
    return src.replace(
      '</style>',
      `
      .nav, .band, .hint { display: none !important; }
      html, body { background: transparent !important; }
      </style>`
    );
  }, [background]);

  return (
    <div
      ref={hostRef}
      className={`threeui-background orb-gallery${className ? ` ${className}` : ""}`}
      role="group"
      aria-label="Interactive sphere of interface gallery cards"
      data-state={!mounted ? "paused" : ready ? "ready" : "loading"}
      style={{
        position: "relative",
        overflow: "hidden",
        background: background ? "transparent" : "#1f1f21",
        pointerEvents: "auto",
        ...style,
      }}
    >
      {mounted ? (
        <iframe
          title="Orb Gallery"
          srcDoc={finalSource}
          sandbox="allow-scripts"
          loading="eager"
          onLoad={() => setReady(true)}
          style={{
            position: "absolute",
            inset: 0,
            display: "block",
            width: "100%",
            height: "100%",
            border: 0,
            background: background ? "transparent" : "#1f1f21",
            opacity: ready ? 1 : 0,
            pointerEvents: ready ? "auto" : "none",
            transition: "opacity 240ms ease-out",
          }}
        />
      ) : null}
    </div>
  );
}
