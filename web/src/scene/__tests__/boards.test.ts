import { describe, expect, it } from 'vitest';
import { useBureau } from '../../store.ts';
import { boardLines } from '../world/screen.ts';

describe('Lecture du tableau mural', () => {
  const width = (s: string) => Array.from(s).reduce((w, c) => w + (c === 'W' ? 3 : 1), 0);
  it('mesure les caractères, coupe aux espaces et tient dans la largeur', () => {
    expect(boardLines('Un   projet pour www', 10, 3, width)).toEqual(['Un projet', 'pour www']);
    expect(boardLines('Un projet pour WWW', 10, 3, width)).toEqual(['Un projet', 'pour', 'WWW']);
  });
  it('borne la hauteur même pour une référence sans espaces', () => {
    expect(boardLines('123456789012345', 5, 2, width)).toEqual(['12345', '6789…']);
    expect(boardLines('1234567890', 5, 2, width)).toEqual(['12345', '67890']);
    expect(boardLines('WWWWWWWWWW', 10, 2, width)).toEqual(['WWW', 'WWW…']);
    expect(boardLines('Préparer la présentation', 11, 1, width)).toEqual(['Préparer l…']);
  });
});

it('redemande la vue 3D déjà active et quitte le réalisateur sans perdre la pièce', () => {
  const initial = useBureau.getState();
  try {
    initial.setRoom('reunion');
    initial.focusOn('agt_nora');
    initial.setDirector(true);
    initial.setView('3d');
    expect(useBureau.getState()).toMatchObject({ view: '3d', room: 'reunion', viewKey: initial.viewKey + 1, director: false, focus: null });
    initial.setView('3d');
    expect(useBureau.getState().viewKey).toBe(initial.viewKey + 2);
  } finally {
    useBureau.setState(initial);
  }
});
