import { useState, type ReactNode } from 'react';
import { useCursor } from '@react-three/drei';
import { useBureau, type WallBoard } from '../../store.ts';

/** Le glissement de la caméra peut aussi produire un clic au relâchement. */
export function BoardTarget({ board, children }: { board: WallBoard; children: ReactNode }) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered, 'zoom-in');
  return (
    <group
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        if (e.delta > 4 || e.button !== 0) return;
        e.stopPropagation();
        setHovered(false);
        useBureau.getState().readBoard(board);
      }}
    >
      {children}
    </group>
  );
}
