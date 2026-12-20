// Screenplay cues for the fixed six-vehicle replay, never road safety thresholds.
export const cues = [
  {
    id: 'sim-004',
    relation: 'oncoming',
    title: 'Oncoming vehicle',
    gap: 220,
    closing: 80,
    color: '#ffb568',
  },
  {
    id: 'sim-003',
    relation: 'behind',
    title: 'Closing from behind',
    gap: 60,
    closing: 20,
    color: '#b9acff',
  },
  {
    id: 'sim-002',
    relation: 'ahead',
    title: 'Slower vehicle ahead',
    gap: 100,
    closing: 15,
    color: '#54e9d0',
  },
];

// Record the first crossing once per run. A cleared cue remains only as history.
export function alertTrack() {
  const events = new Map();
  return (frame, offset, now) =>
    cues.map((cue) => {
      const peer =
        frame?.timestamp <= now && now < frame.expiresAt
          ? frame.results.find((p) => p.vehicleId === cue.id)
          : null;
      const active =
        !!peer &&
        peer.relation === cue.relation &&
        peer.expiresAt === frame.expiresAt &&
        Number.isFinite(peer.distanceMeters) &&
        peer.distanceMeters >= 0 &&
        peer.distanceMeters <= cue.gap &&
        Number.isFinite(peer.closingSpeedKmh) &&
        peer.closingSpeedKmh >= cue.closing;
      const fired = active && !events.has(cue.id);
      if (fired)
        events.set(cue.id, { offset, gap: peer.distanceMeters, closing: peer.closingSpeedKmh });
      return { cue, active, fired, event: events.get(cue.id) };
    });
}
