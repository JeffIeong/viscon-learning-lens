export type FirstActionGroup = 'firstWrong' | 'helpFirst';
export type DataScope = 'demo' | 'full';
export type RawRow = [number, number, number, number, number, number, number, number, number[]];
export interface RawDataset {
  schema: number;
  scope: DataScope;
  columns: string[];
  skillNames: Record<string, string>;
  version: string;
  rows: RawRow[];
}
export interface DomainDefinition {
  id: string;
  label: string;
  description: string;
  skillIds: readonly number[];
  custom: boolean;
}
export interface Encounter {
  order: number;
  classId: number;
  studentId: number;
  problemId: number;
  correct: number;
  action: number;
  hints: number;
  attempts: number;
  skillIds: number[];
  domainIds: string[];
}
export interface ClassStats {
  classId: number;
  total: number;
  correct: number;
  wrong: number;
  wrongRate: number | null;
  studentIds: number[];
  errorStudentIds: number[];
  correctStudentIds: number[];
  firstWrongStudentIds: number[];
  helpFirstStudentIds: number[];
}
export interface QuestionStats {
  problemId: number;
  domainIds: string[];
  skillIds: number[];
  studentCount: number;
  correctCount: number;
  errorCount: number;
  accuracy: number;
  errorRate: number;
  firstWrongCount: number;
  helpFirstCount: number;
  studentIds: number[];
  errorStudentIds: number[];
  classes: ClassStats[];
}
export interface DomainRow extends DomainDefinition {
  questions: QuestionStats[];
  encounters: number;
  studentCount: number;
  accuracy: number | null;
}
export interface DomainScore {
  total: number;
  correct: number;
  accuracy: number | null;
}
export interface StudentProfile {
  studentId: number;
  classIds: number[];
  total: number;
  correct: number;
  accuracy: number | null;
  scores: Record<string, DomainScore>;
}
export interface AnalysisResult {
  encounters: Encounter[];
  questions: QuestionStats[];
  domains: DomainRow[];
  students: StudentProfile[];
  classIds: number[];
  totalStudents: number;
  totalCorrect: number;
  totalEncounters: number;
}
export type QuestionSort = 'error' | 'students' | 'id';
export type BrushRanges = Record<string, [number, number]>;

export type AttemptBand = '0-1' | '2' | '3+';
export type NextOutcome = 'correct' | 'firstWrong' | 'helpFirst' | 'missing';
export interface BehaviorPath {
  id: string;
  source: FirstActionGroup;
  attemptBand: AttemptBand;
  outcome: NextOutcome;
  studentIds: number[];
  count: number;
}
export interface BehaviorFlowResult {
  paths: BehaviorPath[];
  skillId: number | null;
  total: number;
  firstWrongStudentIds: number[];
  helpFirstStudentIds: number[];
  observedNextCount: number;
}

export interface StudentStage {
  index: number;
  startOrdinal: number;
  endOrdinal: number;
  firstOrder: number;
  lastOrder: number;
  problemIds: number[];
  scores: Record<string, DomainScore>;
}
export interface StudentStageResult {
  studentId: number | null;
  requestedStageCount: number;
  totalEncounters: number;
  stages: StudentStage[];
}

export type HorizonMetric = 'change' | 'accuracy';
export type HorizonStatus = 'observed' | 'baseline' | 'no-record' | 'no-previous';
export interface StudentHorizonCell {
  key: string;
  domainId: string;
  stage: StudentStage;
  score: DomainScore;
  previousScore: DomainScore | null;
  value: number | null;
  status: HorizonStatus;
}
export interface StudentHorizonRow {
  domain: DomainDefinition;
  cells: StudentHorizonCell[];
}
