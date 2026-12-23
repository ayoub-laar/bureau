import type { Actor } from './actor.ts';
import { useBureau } from '../../store.ts';

/** Figurine cliquable (la pastille et la bulle sont dans le calque HTML). */
export function AvatarView({ actor }: { actor: Actor }) {
  const select = useBureau((s) => s.select);
  return (
    <primitive
      object={actor.rig.root}
      onClick={(e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        select(actor.id);
      }}
    />
  );
}
