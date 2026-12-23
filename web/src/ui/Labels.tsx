import { ADMIN_MEMBER, companyKind } from '@bureau/shared';
import { EFFORT_NAMES } from '@bureau/shared';
import { useJournal } from '../journal/store.ts';
import { openAgent, openFiche } from './Engine.tsx';
import { openBrowser } from './Browser.tsx';
import { useBrowser } from '../journal/browser.ts';
import { useCallback, useEffect, type CSSProperties } from 'react';
import { useBureau, type CastMember } from '../store.ts';
import { labelRegistry, roomLabelRegistry } from '../scene/labels.ts';
import { ROOMS } from '../scene/world/plan.ts';

function AvatarLabel({ member }: { member: CastMember }) {
  const { id, color, name, role, model, modelFull, provider, mission } = member;
  const agent = useJournal(s=>s.state?.agents[id]);
  const canTalk = useJournal(s=>s.mode==='live' && !s.state?.foundation && !!s.company && companyKind(s.company)==='reelle');
  const selected = useBureau((s) => s.selectedId === id);
  const select = useBureau((s) => s.select);
  // Le navigateur de la company se montre sur la fiche de celui qui s'en sert.
  const browserUser = useBrowser((s) => (s.info?.open ? s.info.user : null));
  // Conserver les mesures et la position des autres pastilles quand on en sélectionne une.
  const register = useCallback((root: HTMLDivElement | null) => {
    if (!root) {
      labelRegistry.delete(id);
      return;
    }
    labelRegistry.set(id, {
      root,
      badge: root.querySelector('.badge')!,
      bubble: root.querySelector('.bubble')!,
      text: root.querySelector('.bubble span')!,
      face: root.querySelector('.badge-face')!,
      why: root.querySelector('.badge-why')!,
      icon: root.querySelector('.head-icon')!,
      now: root.querySelector('.badge-now')!,
      iconState: '',
      nowText: '',
      last: -1,
      bubbleState: 'off',
      moodStamp: -1,
      lod: 'full',
      expanded: false,
      selected: false,
      crowdT: 0,
      freeT: 0,
      hover: false,
      focus: false,
      offX: 0,
      offY: 0,
    });
  }, [id]);

  function interact(key: 'focus' | 'hover', on: boolean) {
    const els = labelRegistry.get(id);
    if (els) els[key] = on;
  }
  return (
    <div
      ref={register}
      className={`avatar-label ${selected ? 'selected' : ''}`}
      style={{ opacity: 0, '--c': color } as CSSProperties}
      data-lod="full"
      data-expanded="0"
    >
      <div className="bubble" data-state="off" data-speaker={name}>
        <span />
      </div>
      <span className="head-icon" aria-hidden="true" />
      <button
        type="button"
        className="badge"
        onClick={() => select(selected ? null : id)}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') interact('hover', true); }}
        onPointerLeave={() => interact('hover', false)}
        onFocus={(e) => interact('focus', e.currentTarget.matches(':focus-visible'))}
        onBlur={() => interact('focus', false)}
        aria-label={modelFull ? `${name}, ${role}, modèle ${modelFull}` : `${name}, ${role}`}
        aria-expanded={selected}
        aria-describedby={selected ? `mission-${id}` : undefined}
      >
        <span className="badge-face" aria-hidden="true" />
        <span className="badge-text">
          <span className="badge-name">{name}</span>
          <span className="badge-sub">
            <span className="badge-role">{role}</span>
            {model && (
              <>
                <span className="badge-sep" aria-hidden="true">·</span>
                <span className="badge-model" data-provider={provider ?? undefined}>
                  <span className="model-short">{model}</span>
                  <span className="model-full">{modelFull}{agent?.effort?' · '+EFFORT_NAMES[agent.effort]:''}</span>
                </span>
              </>
            )}
          </span>
          <span className="badge-why" />
          <span className="badge-now" />
          {selected && <span id={`mission-${id}`} className="badge-mission">{mission}</span>}
        </span>
      </button>
      {selected && agent && <div className="agent-notes">
        {agent.folders.map(f=><div key={f.taskId}>{f.title}{f.decisionId?' · décision '+f.decisionId.slice(0,6):''}</div>)}
        {canTalk&&id!==ADMIN_MEMBER.id&&<button className="chip primary" onClick={()=>openAgent(id)}>Parler à {name}</button>}
        {canTalk&&id!==ADMIN_MEMBER.id&&<button className="chip" onClick={()=>openFiche(id)}>Modifier la fiche</button>}
        {canTalk&&browserUser===id&&<button className="chip" onClick={openBrowser}>Voir son navigateur</button>}
        {id===ADMIN_MEMBER.id&&<div className="hint">Rattaché à la structure, pas à l’équipe. Voir l’écran Structures.</div>}
      </div>}
    </div>
  );
}

/** La scène positionne les pastilles et met à jour leur humeur à chaque image. */
export function Labels() {
  const cast = useBureau((s) => s.cast);
  const select = useBureau((s) => s.select);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);
  return (
    <div className="labels">
      {ROOMS.map((r) => (
        <div
          key={r.id}
          className="room-label"
          style={{ opacity: 0 }}
          ref={(el) => {
            if (el) roomLabelRegistry.set(r.id, { el, x: r.label[0], z: r.label[1] });
            else roomLabelRegistry.delete(r.id);
          }}
        >
          {r.name}
        </div>
      ))}
      {cast.map((c) => <AvatarLabel key={c.id} member={c} />)}
    </div>
  );
}
