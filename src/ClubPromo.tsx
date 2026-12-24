import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate } from 'animejs';
import Tilt from 'react-parallax-tilt';

export function useClubMotion() {
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: no-preference)');
    const update = () => setMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return motion;
}

export function ClubArtTilt({ children, enabled = true, className }: {
  children?: ReactNode; enabled?: boolean; className: string;
}) {
  const [canTilt, setCanTilt] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const query = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    const update = () => setCanTilt(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [enabled]);
  return <Tilt className={className} tiltEnable={enabled && canTilt} tiltMaxAngleX={3}
    tiltMaxAngleY={4} perspective={1100} transitionSpeed={420} trackOnWindow={false}>{children}</Tilt>;
}

export default function ClubPromo({ className, children }: { className: string; children: ReactNode }) {
  const motion = useClubMotion();
  const copy = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!motion || !copy.current) return;
    const entry = animate(copy.current, { y: [10, 0], opacity: [.75, 1], duration: 480, ease: 'outCubic' });
    return () => { entry.revert(); };
  }, [motion]);
  return <div className={className}>
    <ClubArtTilt className="club-promo-photo"/>
    <div className="club-promo-copy" ref={copy}>{children}</div>
  </div>;
}
