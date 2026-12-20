import { Metrics, MetricUnit } from '@aws-lambda-powertools/metrics';
import { observeMany } from '../src/observe.mjs';
import { estimate, compare } from '../src/engine.mjs';

// Private, synchronous Lambda invocation. No HTTP endpoint or location logs.
export async function handler(event) {
  const metrics = new Metrics({ namespace: 'QueueWatch', serviceName: 'queue-monitor' });
  try {
    if (event?.corridor !== undefined || Array.isArray(event?.corridors)) {
      const results = await observeMany(event.corridors ?? [event.corridor]);
      for (const data of results) {
        if (data.fixCount !== null) metrics.addMetric('FreshFixes', MetricUnit.Count, data.fixCount);
        if (data.updates.speeds)
          metrics.addMetric('MatchedLinks', MetricUnit.Count, data.links.length);
        metrics.addMetric(
          'MissingFeeds',
          MetricUnit.Count,
          Object.values(data.updates).filter((t) => !t).length,
        );
      }
      return event.corridors ? results : results[0];
    }
    const result = estimate(event?.current);
    const movement = compare(event.previous, event.current);
    metrics.addMetric('Batches', MetricUnit.Count, 1);
    metrics.addMetric('UnknownBoundary', MetricUnit.Count, Number(result.tail === null));
    metrics.addMetric('StaleReadings', MetricUnit.Count, result.counts.stale);
    if (result.extent !== null) metrics.addMetric('QueueExtentMetres', 'None', result.extent);
    return { result, movement };
  } catch (error) {
    metrics.addMetric('InvalidBatch', MetricUnit.Count, 1);
    throw error;
  } finally {
    metrics.publishStoredMetrics();
  }
}
