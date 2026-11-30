import { groups, trace } from "./model.js";

// Bump when anchor selection, event pairing or cohort semantics change.
export const ANALYSIS_VERSION = "question-paths-v1";

const nextLabels = {
  success: "下一题首答正确",
  difficulty: "下一题未独立首答正确",
  missing: "未观测到合格下一题",
};
const patternLabels = {
  sustained: "后续三题均首答正确",
  recurring: "下一题成功后再次未成功",
  incomplete: "后续三题记录不完整",
};

/** Base cohort only. Later behavioral filters never change each student's anchor. */
export function tracePaths(index, state) {
  const skill = Number(state.traceSkill) || 0;
  const evidence = trace(index, Number(state.problem), skill, state.classes || index.classes);
  return evidence.map(({ a, group }) => {
    const events = [a];
    if (skill) {
      const history = index.histories.get(a.classId + "/" + a.student) || [];
      for (const event of history) {
        if (
          event.order > a.order &&
          event.tags.includes(skill) &&
          event.problem !== events[events.length - 1].problem
        ) {
          events.push(event);
          if (events.length === 4) break;
        }
      }
    }
    return {
      student: a.student,
      anchorClassId: a.classId,
      group,
      events,
      pattern: events
        .slice(1)
        .map((event) => (event.correct ? "1" : "0"))
        .join("")
        .padEnd(3, "?"),
      missingReason: !skill ? "missing-skill" : events.length < 4 ? "no-eligible-followup" : null,
    };
  });
}

function nextOutcome(path) {
  return !path.events[1] ? "missing" : path.events[1].correct ? "success" : "difficulty";
}

function matchesPattern(path, pattern) {
  if (pattern === "all") return true;
  if (pattern === "sustained") return path.pattern === "111";
  if (pattern === "recurring") return path.pattern[0] === "1" && path.pattern.slice(1).includes("0");
  if (pattern === "incomplete") return path.pattern.includes("?");
  return /^[01?]{3}$/.test(pattern) && path.pattern === pattern;
}

export function summarizeOutcomes(paths) {
  const counts = new Map();
  for (const path of paths) {
    if (!counts.has(path.pattern)) counts.set(path.pattern, []);
    counts.get(path.pattern).push(path.student);
  }
  return {
    n: paths.length,
    patterns: [...counts]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([pattern, studentIds]) => ({
        pattern,
        n: studentIds.length,
        studentIds,
      })),
    sustainedN: paths.filter((path) => matchesPattern(path, "sustained")).length,
    recurringN: paths.filter((path) => matchesPattern(path, "recurring")).length,
    incompleteN: paths.filter((path) => matchesPattern(path, "incomplete")).length,
    completeN: paths.filter((path) => !path.pattern.includes("?")).length,
  };
}

/** Real adjacent records only. Missing followups are reported by coverage, not synthetic nodes. */
export function aggregateTransitions(paths, horizon = 3) {
  const lastStep = Number(horizon) === 1 ? 1 : 3;
  const nodes = new Map();
  const links = new Map();
  for (const path of paths) {
    for (let step = 0; step <= lastStep && step < path.events.length; step++) {
      const event = path.events[step];
      const id = step + "/" + event.problem;
      if (!nodes.has(id)) {
        nodes.set(id, {
          id,
          step,
          problemId: event.problem,
          n: 0,
          firstCorrectN: 0,
          hintN: 0,
          multiAttemptN: 0,
          studentIds: [],
          orderIds: [],
        });
      }
      const node = nodes.get(id);
      node.n++;
      node.firstCorrectN += Number(event.correct === 1);
      node.hintN += Number(event.hints > 0);
      node.multiAttemptN += Number(event.attempts > 1);
      node.studentIds.push(path.student);
      node.orderIds.push(event.order);
      if (!step) continue;
      const previous = path.events[step - 1];
      const source = step - 1 + "/" + previous.problem;
      const key = source + ">" + id;
      if (!links.has(key)) {
        links.set(key, {
          source,
          target: id,
          n: 0,
          relation: "next-distinct-problem",
          members: [],
        });
      }
      const link = links.get(key);
      link.n++;
      link.members.push({
        studentId: path.student,
        sourceOrderId: previous.order,
        targetOrderId: event.order,
      });
    }
  }
  return {
    nodes: [...nodes.values()].sort((a, b) => a.step - b.step || a.problemId - b.problemId),
    links: [...links.values()],
  };
}

/** Filter once, then feed the same cohort to the graph, student rows and story evidence. */
export function buildAnalysis(index, state) {
  const group = state.group || "all";
  const target = String(state.target ?? "all");
  const outcome = state.outcome || "all";
  const pattern = state.pattern || "all";
  const basePaths = tracePaths(index, state);
  const groupPaths = group === "all" ? basePaths : basePaths.filter((path) => path.group === group);
  const targetPaths =
    target === "all"
      ? groupPaths
      : groupPaths.filter((path) => (path.events[1] ? String(path.events[1].problem) : "none") === target);
  const outcomePaths =
    outcome === "all" ? targetPaths : targetPaths.filter((path) => nextOutcome(path) === outcome);
  const paths = outcomePaths.filter((path) => matchesPattern(path, pattern));
  const observedByStep = [0, 1, 2, 3].map((step) => paths.filter((path) => path.events[step]).length);
  const coverage = {
    baseAnchorN: basePaths.length,
    selectedAnchorN: paths.length,
    observedByStep,
    unobservedByStep: observedByStep.map((n) => paths.length - n),
  };
  const stages = [
    {
      key: "base",
      label: "全部起点学生",
      n: basePaths.length,
      reset: { group: "all", target: "all", outcome: "all", pattern: "all" },
    },
  ];
  if (group !== "all")
    stages.push({
      key: "group",
      label: groups[group] || group,
      n: groupPaths.length,
      reset: { target: "all", outcome: "all", pattern: "all" },
    });
  if (target !== "all")
    stages.push({
      key: "target",
      label: target === "none" ? "未观测到合格下一题" : "下一题 " + target,
      n: targetPaths.length,
      reset: { outcome: "all", pattern: "all" },
    });
  if (outcome !== "all")
    stages.push({
      key: "outcome",
      label: nextLabels[outcome] || outcome,
      n: outcomePaths.length,
      reset: { pattern: "all" },
    });
  if (pattern !== "all")
    stages.push({
      key: "pattern",
      label: patternLabels[pattern] || "三题模式 " + pattern,
      n: paths.length,
      reset: {},
    });
  return {
    basePaths,
    groupPaths,
    paths,
    graph: aggregateTransitions(paths, state.horizon),
    // These summaries deliberately use the cohort BEFORE the pattern filter.
    // Three-bit pattern bars are disjoint; recurring and incomplete labels may overlap.
    outcomes: summarizeOutcomes(outcomePaths),
    coverage,
    stages,
  };
}
