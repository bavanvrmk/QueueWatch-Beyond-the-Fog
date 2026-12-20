// Shared display boundary for the parked relay and browser. No live inputs.
export function validFrame(data, now) {
  if (
    data?.simulated !== true ||
    !Number.isSafeInteger(data.timestamp) ||
    data.timestamp < 0 ||
    data.timestamp > now ||
    !Number.isSafeInteger(data.expiresAt) ||
    data.expiresAt !== data.timestamp + 2000 ||
    now >= data.expiresAt ||
    !Array.isArray(data.results) ||
    data.results.length < 1 ||
    data.results.length > 5
  )
    return false;
  const seen = new Set();
  return data.results.every((row) => {
    const id = row?.vehicleId;
    if (typeof id !== 'string' || !/^sim-00[2-6]$/.test(id) || seen.has(id)) return false;
    seen.add(id);
    const { relation, distanceMeters, closingSpeedKmh, expiresAt } = row;
    if (relation === 'unknown')
      return distanceMeters === null && closingSpeedKmh === null && expiresAt === null;
    return (
      ['ahead', 'behind', 'oncoming'].includes(relation) &&
      expiresAt === data.expiresAt &&
      Number.isInteger(distanceMeters) &&
      distanceMeters >= 0 &&
      distanceMeters <= 20000 &&
      Number.isFinite(closingSpeedKmh) &&
      Math.abs(closingSpeedKmh) <= 320
    );
  });
}
