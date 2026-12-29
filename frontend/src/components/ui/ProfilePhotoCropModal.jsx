import { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

const VIEWPORT_SIZE = 240;
const OUTPUT_SIZE = 512;

export default function ProfilePhotoCropModal({
  isOpen,
  imageUrl,
  fileName = 'profile-photo.png',
  mimeType = 'image/png',
  saving = false,
  onCancel,
  onSave,
}) {
  const imgRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const [loaded, setLoaded] = useState(false);
  const [natural, setNatural] = useState({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!isOpen || !imageUrl) return;
    setLoaded(false);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [isOpen, imageUrl]);

  const baseScale = Math.max(VIEWPORT_SIZE / natural.w, VIEWPORT_SIZE / natural.h);
  const effectiveScale = baseScale * zoom;
  const maxOffsetX = Math.max(0, (natural.w * effectiveScale - VIEWPORT_SIZE) / 2);
  const maxOffsetY = Math.max(0, (natural.h * effectiveScale - VIEWPORT_SIZE) / 2);

  const clampOffset = (x, y, nextZoom = zoom) => {
    const nextScale = baseScale * nextZoom;
    const mx = Math.max(0, (natural.w * nextScale - VIEWPORT_SIZE) / 2);
    const my = Math.max(0, (natural.h * nextScale - VIEWPORT_SIZE) / 2);
    return {
      x: Math.max(-mx, Math.min(mx, x)),
      y: Math.max(-my, Math.min(my, y)),
    };
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleZoomChange = (nextZoom) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handleConfirmSave = () => {
    const img = imgRef.current;
    if (!img || !loaded) return;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / VIEWPORT_SIZE;
    const drawW = natural.w * effectiveScale * ratio;
    const drawH = natural.h * effectiveScale * ratio;
    const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
    const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const outMime =
      mimeType === 'image/jpeg' || mimeType === 'image/webp' ? mimeType : 'image/png';
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const croppedFile = new File([blob], fileName, { type: outMime });
        onSave?.(croppedFile);
      },
      outMime,
      0.92
    );
  };

  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offset.x));
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offset.y));

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onCancel}
      title="Crop Profile Photo"
      description="Drag to reposition and use the slider to zoom before saving."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-3">
          {/* Interactive Crop Viewport */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-neutral-900 select-none touch-none cursor-grab active:cursor-grabbing"
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Crop workspace"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setNatural({ w: el.naturalWidth || 1, h: el.naturalHeight || 1 });
                  setLoaded(true);
                }}
                className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                style={{
                  width: natural.w * effectiveScale,
                  height: natural.h * effectiveScale,
                  transform: `translate(-50%, -50%) translate(${clampedX}px, ${clampedY}px)`,
                }}
              />
            )}
            {/* Circular crop guide overlay */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/85"
              style={{ boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)' }}
            />
          </div>

          {/* Zoom Controls */}
          <div className="flex w-full max-w-[260px] items-center gap-2">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-[var(--portal-surface-soft)] cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Zoom level"
              className="w-full accent-[var(--portal-accent-strong)] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-[var(--portal-surface-soft)] cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-[var(--portal-surface-soft)] cursor-pointer"
              aria-label="Reset crop"
              title="Reset crop"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--portal-line)] pt-3">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={saving}
            disabled={!loaded}
            onClick={handleConfirmSave}
          >
            Save Photo
          </Button>
        </div>
      </div>
    </Modal>
  );
}
