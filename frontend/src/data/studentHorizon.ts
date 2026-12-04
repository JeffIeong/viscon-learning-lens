import type {
  DomainDefinition,
  DomainScore,
  HorizonMetric,
  HorizonStatus,
  StudentHorizonRow,
  StudentStageResult,
} from '../types/analytics';

// Fixed scales make the folded areas comparable across domains and students.
export const HORIZON_BAND_COUNT = 4;
export const HORIZON_BAND_WIDTH = 25;
const missingScore = (): DomainScore => ({ correct: 0, total: 0, accuracy: null });

export function buildStudentHorizon(
  result: StudentStageResult,
  domains: readonly DomainDefinition[],
  metric: HorizonMetric,
): StudentHorizonRow[] {
  return domains.map((domain) => ({
    domain,
    cells: result.stages.map((stage, index) => {
      const score = stage.scores[domain.id] ?? missingScore();
      const previousScore = index
        ? (result.stages[index - 1]!.scores[domain.id] ?? missingScore())
        : null;
      let value: number | null = null;
      let status: HorizonStatus;
      if (score.accuracy === null) status = 'no-record';
      else if (metric === 'accuracy') {
        status = 'observed';
        value = score.accuracy * 100;
      } else if (index === 0) status = 'baseline';
      else if (previousScore?.accuracy == null) status = 'no-previous';
      else {
        status = 'observed';
        const delta = (score.accuracy - previousScore.accuracy) * 100;
        value = Math.abs(delta) < 1e-9 ? 0 : delta;
      }
      return {
        key: `${domain.id}:${stage.index}`,
        domainId: domain.id,
        stage,
        score,
        previousScore,
        value,
        status,
      };
    }),
  }));
}

/** Visible fraction of one folded band; the same geometry serves either sign. */
export function horizonBandHeight(value: number, bandIndex: number): number {
  return Math.max(
    0,
    Math.min(1, (Math.abs(value) - bandIndex * HORIZON_BAND_WIDTH) / HORIZON_BAND_WIDTH),
  );
}
