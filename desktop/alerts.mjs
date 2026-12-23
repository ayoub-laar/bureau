// Ne conserve aucun texte du journal. Les identifiants suffisent pour dédupliquer au réveil.
export function notices(queue, sent, time, quietFrom = 22, quietTo = 8) {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(time));
  const day = local.slice(0, 10),
    hour = Number(local.slice(-2));
  if (quietFrom > quietTo ? hour >= quietFrom || hour < quietTo : hour >= quietFrom && hour < quietTo) return [];
  const alerts = [];
  if (hour >= 8 && sent.morning !== day) {
    if (sent.morning || hour === 8) alerts.push({ morning: true, sound: queue.length > 0 });
    sent.morning = day;
  }
  for (const id of Object.keys(sent.requests)) if (!queue.some((q) => q.id === id)) delete sent.requests[id];
  let pending = false,
    reminder = false;
  for (const { id } of queue) {
    if (!sent.requests[id]) {
      pending = true;
      sent.requests[id] = { at: time, reminded: false };
    } else if (!sent.requests[id].reminded && time - sent.requests[id].at >= 1800000) {
      sent.requests[id].reminded = true;
      reminder = true;
    }
  }
  if (!alerts.length && (pending || reminder)) alerts.push({ sound: true, reminder: !pending });
  return alerts;
}
