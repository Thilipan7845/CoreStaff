import { useEffect, useRef, useState } from 'react';
import { getLoaderConfig } from './loaderRegistry';
import VisualAB from './LoaderVisualsAB';
import VisualCD from './LoaderVisualsCD';
import VisualEF from './LoaderVisualsEF';
import './loaders.css';

const SIZE_MAP = {
  xs: 20,
  sm: 32,
  md: 48,
  lg: 64,
  xl: 84,
};

export default function LoaderRenderer({
  variant,
  operation,
  size = 'md',
  tone = 'employee',
  paused = false,
  className = '',
}) {
  const hostRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [docVisible, setDocVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
  );

  useEffect(() => {
    const onVisibility = () => {
      setDocVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const config = getLoaderConfig(operation || variant);
  const resolvedVariant = config.id;
  const px = typeof size === 'number' ? size : SIZE_MAP[size] || SIZE_MAP.md;
  const isPaused = paused || !inView || !docVisible;

  return (
    <div
      ref={hostRef}
      className={`ems-loader-root ${className}`}
      data-tone={tone}
      data-paused={isPaused ? 'true' : 'false'}
      data-loader-id={resolvedVariant}
      style={{ minWidth: px, minHeight: px }}
      aria-hidden="true"
    >
      <VisualAB variant={resolvedVariant} px={px} />
      <VisualCD variant={resolvedVariant} px={px} />
      <VisualEF variant={resolvedVariant} px={px} />
    </div>
  );
}
