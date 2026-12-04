import { POSE_SRC, POSE_RATIO, type Pose } from './poses';

/** Decorative character image (the artist's art). Static: the screen owns any motion. */
export function Sondos({ pose = 'idle', width = 160, className = '' }: { pose?: Pose; width?: number; className?: string }) {
  return (
    <img src={POSE_SRC[pose]} alt="" width={width} height={Math.round(width * POSE_RATIO)} draggable={false} decoding="async"
      className={`select-none ${className}`} />
  );
}
