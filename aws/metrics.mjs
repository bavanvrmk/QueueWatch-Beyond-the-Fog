// Plain JSON by default. Enable custom metric billing only by explicit opt-in.
export function metrics(now, snapshot, pairs = 0, outcome = 'success', emf = false) {
  const dirs = snapshot?.evidence?.directions ?? [];
  const values = {
    PollFailures: Number(outcome === 'failed'),
    MissedSlots: Number(outcome === 'missed'),
  };
  if (snapshot)
    Object.assign(values, {
      SourceAge: now - snapshot.sourceAt,
      FreshFixes: snapshot.fixCount,
      UsablePairs: pairs,
      RapidDrops: snapshot.evidence?.rapid ?? 0,
      SuppressedGroups: dirs.filter((d) =>
        ['near-control', 'unmapped', 'shared-drop'].includes(d.screen),
      ).length,
      PossibleQueues: dirs.filter((d) => d.screen === 'possible-queue').length,
    });
  if (!Object.values(values).every((n) => Number.isSafeInteger(n) && n >= 0))
    throw Error('Invalid counter');
  return {
    at: now,
    ...values,
    ...(emf
      ? {
          _aws: {
            Timestamp: now * 1000,
            CloudWatchMetrics: [
              {
                Namespace: 'QueueWatch/Pilot',
                Dimensions: [[]],
                Metrics: Object.keys(values).map((Name) => ({
                  Name,
                  Unit: Name === 'SourceAge' ? 'Seconds' : 'Count',
                })),
              },
            ],
          },
        }
      : {}),
  };
}
export function monitoring(region = 'ap-south-1') {
  const Namespace = 'QueueWatch/Pilot';
  const widget = (title, names, stat, y) => ({
    type: 'metric',
    x: 0,
    y,
    width: 18,
    height: 6,
    properties: {
      title,
      region,
      stat,
      period: 60,
      metrics: names.map((n) => [Namespace, n]),
    },
  });
  const alarm = (MetricName, Threshold, TreatMissingData, Statistic) => ({
    Type: 'AWS::CloudWatch::Alarm',
    Properties: {
      Namespace,
      MetricName,
      Threshold,
      TreatMissingData,
      Statistic,
      Period: 60,
      EvaluationPeriods: 2,
      DatapointsToAlarm: 1,
      ComparisonOperator: 'GreaterThanThreshold',
    },
  });
  return {
    Resources: {
      Dashboard: {
        Type: 'AWS::CloudWatch::Dashboard',
        Properties: {
          DashboardBody: JSON.stringify({
            widgets: [
              widget('Source age in seconds', ['SourceAge'], 'Maximum', 0),
              widget('Fresh fixes per poll', ['FreshFixes'], 'Minimum', 6),
              widget(
                'Counts per minute',
                [
                  'UsablePairs',
                  'RapidDrops',
                  'SuppressedGroups',
                  'PossibleQueues',
                  'PollFailures',
                  'MissedSlots',
                ],
                'Sum',
                12,
              ),
            ],
          }),
        },
      },
      Stale: alarm('SourceAge', 120, 'breaching', 'Maximum'),
      Failures: alarm('PollFailures', 0, 'notBreaching', 'Sum'),
      Missed: alarm('MissedSlots', 0, 'notBreaching', 'Sum'),
    },
  };
}
