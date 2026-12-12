import { createContext, useContext, useEffect, useState } from 'react';

const original = '/images/gg-board-logo.png';
export const LogoSource = createContext(original);

function useLoadedLogo(id?: string | null) {
  const source = id ? `/images/festivals/${id}.webp` : original;
  const [loaded, setLoaded] = useState(original);
  useEffect(() => {
    setLoaded(original);
    if (source === original) return;
    const image = new Image();
    image.onload = () => setLoaded(source);
    image.src = source;
    return () => { image.onload = null; };
  }, [source]);

  return loaded === source ? loaded : original;
}

export function useLogoSource(active?: string | null, logo = true, favicon = false, logoActive = active) {
  const brand = useLoadedLogo(logo ? logoActive : null);
  const ready = useLoadedLogo(favicon ? active : null);
  useEffect(() => {
    if (!favicon || ready === original) return;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    const previous = icon.href;
    icon.href = ready;
    return () => { icon.href = previous; };
  }, [favicon, ready]);
  return brand;
}

export function BrandImage({ className, preview, alt = '' }: {
  className?: string; preview?: string | null; alt?: string;
}) {
  const current = useContext(LogoSource);
  const source = preview === undefined ? current : preview ? `/images/festivals/${preview}.webp` : original;
  return <img className={className} src={source} alt={alt} width={1536} height={1024}
    onError={event => {
      if (event.currentTarget.getAttribute('src') !== original) event.currentTarget.src = original;
    }} />;
}
