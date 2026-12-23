import { useEffect, useRef } from 'react';
import { useJournal } from '../journal/store.ts';
import { CharterSheet } from './Foundation.tsx';
import { useBureau, type WallBoard } from '../store.ts';
import { Results } from './Results.tsx';

function Methods() {
  const skills = useJournal((s) => s.state?.skills);
  const cast = useBureau((s) => s.cast);
  if (!skills?.length) return <p>Aucune méthode affichée pour le moment.</p>;
  return (
    <div className="method-sheets">
      {skills.map((skill) => (
        <article key={skill.id}>
          <h3>{skill.title}</h3>
          <p className="board-hint">{skill.description}</p>
          <p>{skill.content}</p>
          <footer>{skill.members.map((id) => cast.find((m) => m.id === id)?.name ?? id).join(' · ')}</footer>
        </article>
      ))}
    </div>
  );
}

function Meeting() {
  const board = useJournal((s) => s.state?.board);
  if (!board) return <p>Le prochain ordre du jour apparaîtra ici.</p>;
  return (
    <>
      <h3>Ordre du jour</h3>
      <ol>
        {board.agenda.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ol>
      <h3>Décisions</h3>
      {board.decisions.length ? (
        <ul>
          {board.decisions.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="board-hint">Aucune décision inscrite pour le moment.</p>
      )}
    </>
  );
}

const PLACE: Record<WallBoard, string> = { methods: 'Open space', meeting: 'Salle de réunion', goal: 'Bureau de la direction' };
const HEADING: Partial<Record<WallBoard, string>> = { methods: 'Nos façons de faire', goal: 'Résultats' };

/** Même instant et même source que la scène. Aucun mouvement de caméra ni commande du moteur. */
export function BoardReader() {
  const reading = useBureau((s) => s.reading);
  const readBoard = useBureau((s) => s.readBoard);
  const title = useJournal((s) => s.state?.board?.title);
  const demo = useJournal((s) => s.company?.demo);
  const replay = useJournal((s) => s.mode === 'replay');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (reading) dialog.current?.showModal();
    else dialog.current?.close();
  }, [reading]);

  const charter = useJournal(s => s.state?.board?.version ? s.state.charter : null);
  const heading = useJournal(s => s.state?.board?.heading);
  const company = useJournal(s => s.company);
  return (
    <dialog
      className="board-reader"
      aria-labelledby="board-title"
      ref={dialog}
      onClose={() => readBoard(null)}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      {reading === 'meeting' && charter && company ? (
        <CharterSheet key={company.id + charter.version + replay + heading} charter={charter} company={company} />
      ) : reading && (
        <div className="board-sheet">
          <header>
            <div>
              <div className="board-source">
                {PLACE[reading]} · {replay ? 'Replay' : 'Direct'}
                {demo && <span className="demo-badge small">Démo</span>}
              </div>
              <h2 id="board-title">{HEADING[reading] ?? (title || 'Tableau de réunion')}</h2>
            </div>
            <button type="button" aria-label="Fermer le tableau" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </header>
          <div className="board-body" tabIndex={0}>
            {reading === 'methods' ? <Methods /> : reading === 'goal' ? <Results /> : <Meeting />}
          </div>
        </div>
      )}
    </dialog>
  );
}
