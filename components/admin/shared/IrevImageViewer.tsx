"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  Focus,
  Maximize2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface IrevImageViewerProps {
  src: string;
  alt: string;
  originalUrl?: string | null;
  onError?: () => void;
}

const MIN_SCALE = 0.25;
const MAX_SCALE = 6;
const ZOOM_STEP = 0.25;

function clampScale(value: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

export function IrevImageViewer({ src, alt, originalUrl, onError }: IrevImageViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);

  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const reset = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    reset();
  }, [src, reset]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setScale((current) => clampScale(current * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    };
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const zoomIn = () => setScale((current) => clampScale(current + ZOOM_STEP));
  const zoomOut = () => setScale((current) => clampScale(current - ZOOM_STEP));
  const rotateLeft = () => setRotation((current) => current - 90);
  const rotateRight = () => setRotation((current) => current + 90);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current?.requestFullscreen();
    }
  };

  const isControlTarget = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest("[data-viewer-control]"));

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isControlTarget(event.target) || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 1) {
      dragStartRef.current = { x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y };
      setDragging(true);
    } else if (pointersRef.current.size === 2) {
      dragStartRef.current = null;
      setDragging(false);
      const [first, second] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        distance: Math.hypot(first.x - second.x, first.y - second.y),
        scale,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const [first, second] = Array.from(pointersRef.current.values());
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (pinchRef.current.distance > 0) {
        setScale(clampScale(pinchRef.current.scale * (distance / pinchRef.current.distance)));
      }
      return;
    }

    if (dragStartRef.current) {
      setOffset({
        x: dragStartRef.current.offsetX + (event.clientX - dragStartRef.current.x),
        y: dragStartRef.current.offsetY + (event.clientY - dragStartRef.current.y),
      });
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      setDragging(false);
      return;
    }

    const [remaining] = Array.from(pointersRef.current.values());
    dragStartRef.current = {
      x: remaining.x,
      y: remaining.y,
      offsetX: offset.x,
      offsetY: offset.y,
    };
    setDragging(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomIn();
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      zoomOut();
    } else if (event.key === "0" || event.key.toLowerCase() === "r") {
      event.preventDefault();
      reset();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setOffset((current) => ({ ...current, x: current.x - 20 }));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setOffset((current) => ({ ...current, x: current.x + 20 }));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOffset((current) => ({ ...current, y: current.y - 20 }));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setOffset((current) => ({ ...current, y: current.y + 20 }));
    }
  };

  const downloadSheet = () => {
    const link = document.createElement("a");
    link.href = src;
    link.download = "irev-result-sheet";
    link.rel = "noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const toolButton = "h-7 w-7 text-white hover:bg-white/20 hover:text-white disabled:opacity-40";

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="group"
      aria-label="IReV result sheet image viewer"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onDoubleClick={(event) => {
        if (!isControlTarget(event.target)) setScale((current) => (current > 1.2 ? 1 : 2));
      }}
      onKeyDown={handleKeyDown}
      style={fullscreen ? { height: "100vh", width: "100vw", borderRadius: 0 } : undefined}
      className={cn(
        "relative flex h-full w-full touch-none items-center justify-center overflow-hidden rounded-lg border bg-muted outline-none",
        dragging ? "cursor-grabbing" : "cursor-grab"
      )}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onError={onError}
        className="pointer-events-none max-h-full max-w-full select-none object-contain bg-white shadow-sm"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${scale})`,
        }}
      />

      <div data-viewer-control className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md bg-black/60 p-1">
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Rotate left" aria-label="Rotate image left" onClick={rotateLeft}>
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Rotate right" aria-label="Rotate image right" onClick={rotateRight}>
          <RotateCw className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Reset view" aria-label="Reset image view" onClick={reset}>
          <Focus className="h-4 w-4" />
        </Button>
      </div>

      <div data-viewer-control className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-md bg-black/60 p-1">
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Zoom out" aria-label="Zoom out" onClick={zoomOut} disabled={scale <= MIN_SCALE}>
          <ZoomOut className="h-4 w-4" />
        </Button>
        <span className="min-w-[3rem] text-center text-xs tabular-nums text-white">{Math.round(scale * 100)}%</span>
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Zoom in" aria-label="Zoom in" onClick={zoomIn} disabled={scale >= MAX_SCALE}>
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Toggle fullscreen" aria-label="Toggle fullscreen preview" onClick={toggleFullscreen}>
          <Maximize2 className="h-4 w-4" />
        </Button>
      </div>

      <div data-viewer-control className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-md bg-black/60 p-1">
        <Button type="button" variant="ghost" size="icon" className={toolButton} title="Download sheet" aria-label="Download IReV sheet" onClick={downloadSheet}>
          <Download className="h-4 w-4" />
        </Button>
        {originalUrl && (
          <Button type="button" variant="ghost" size="icon" className={toolButton} title="Open original sheet" aria-label="Open original IReV sheet" asChild>
            <a href={originalUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        )}
      </div>

      <span className="pointer-events-none absolute bottom-2 left-2 z-10 hidden rounded bg-black/60 px-2 py-1 text-[11px] text-white sm:block">
        Drag to pan · scroll or pinch to zoom · double-click to zoom
      </span>
    </div>
  );
}
