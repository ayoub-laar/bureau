/** Durée gardée après le dernier signe de travail : elle couvre les pauses entre deux tours et un redémarrage du moteur. */
export const GRACE = 10 * 60000;

/**
 * Empêche la mise en veille automatique tant que l'équipe travaille, sur secteur seulement.
 * L'écran peut s'éteindre. Fermer le capot endort quand même le Mac : aucune app ne peut l'éviter ainsi.
 */
export function keepAwake({ blocker, monitor, enabled, now = Date.now }) {
  let until = 0,
    id = null;
  const apply = () => {
    const wanted = enabled() && !monitor.onBatteryPower && now() < until;
    if (wanted && id === null) id = blocker.start('prevent-app-suspension');
    else if (!wanted && id !== null) {
      blocker.stop(id);
      id = null;
    }
  };
  monitor.on('on-ac', apply);
  monitor.on('on-battery', apply);
  return {
    apply,
    /** Ce que dit le moteur : une company est dans ses horaires, ou un tour est en cours. */
    team(working) {
      if (working) until = now() + GRACE;
      apply();
    },
  };
}
