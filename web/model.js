// The CSV builder emits records in numeric order_id order.
export const groups = {
  incorrectThenHint: "先答错，随后求提示",
  hintFirst: "先请求提示",
  stepsFirst: "先请求分步",
  multipleAttemptsNoHint: "多次提交，未用提示",
  otherFirstIncorrect: "其他首答未成功",
  firstCorrect: "起点首答正确",
};

export function actionGroup(e) {
  if (e.correct) return "firstCorrect";
  if (e.action === 1) return "hintFirst";
  if (e.action === 2) return "stepsFirst";
  if (e.hints) return "incorrectThenHint";
  return e.attempts >= 2 ? "multipleAttemptsNoHint" : "otherFirstIncorrect";
}

export function indexData(data) {
  if (data.schema !== 1) throw Error("数据版本不兼容，请重新生成数据。");
  const classes = new Set(),
    skills = new Set(),
    histories = new Map();
  const events = data.rows.map(
    ([order, classId, student, problem, correct, action, hints, attempts, tags]) => {
      const event = { order, classId, student, problem, correct, action, hints, attempts, tags };
      classes.add(classId);
      tags.forEach((s) => skills.add(s));
      const key = classId + "/" + student;
      if (!histories.has(key)) histories.set(key, []);
      histories.get(key).push(event);
      return event;
    },
  );
  return {
    events,
    histories,
    classes: [...classes].sort((a, b) => a - b),
    skills: [...skills].sort((a, b) => a - b),
    names: data.skillNames,
    version: data.version,
  };
}

export function overview(index, selected, skill) {
  const allowed = new Set(selected),
    problems = new Map(),
    students = new Set();
  let count = 0;
  for (const e of index.events) {
    if (!allowed.has(e.classId) || (skill && !e.tags.includes(skill))) continue;
    count++;
    students.add(e.student);
    if (!problems.has(e.problem))
      problems.set(e.problem, { id: e.problem, cells: new Map(), tags: new Set() });
    const p = problems.get(e.problem);
    e.tags.forEach((s) => p.tags.add(s));
    if (!p.cells.has(e.classId))
      p.cells.set(e.classId, {
        classId: e.classId,
        students: new Set(),
        affected: new Set(),
        firstIncorrect: new Set(),
        hintFirst: new Set(),
        stepsFirst: new Set(),
      });
    const cell = p.cells.get(e.classId);
    if (cell.students.has(e.student)) continue;
    cell.students.add(e.student);
    if (!e.correct) cell.affected.add(e.student);
    if (!e.correct && e.action === 0) cell.firstIncorrect.add(e.student);
    if (e.action === 1) cell.hintFirst.add(e.student);
    if (e.action === 2) cell.stepsFirst.add(e.student);
  }
  return { problems, studentCount: students.size, count };
}

export function rankProblems(view, selectedCount, minStudents, minShare) {
  const ranked = [];
  for (const p of view.problems.values()) {
    const affected = new Set(),
      classes = [];
    let eligible = 0;
    for (const cell of p.cells.values()) {
      if (cell.students.size < minStudents) continue;
      eligible++;
      if (cell.affected.size / cell.students.size < minShare) continue;
      classes.push(cell.classId);
      cell.affected.forEach((id) => affected.add(id));
    }
    if (classes.length >= Math.min(2, selectedCount)) {
      ranked.push({ p, classes, eligible, affected: affected.size });
    }
  }
  return ranked.sort(
    (a, b) => b.classes.length - a.classes.length || b.affected - a.affected || a.p.id - b.p.id,
  );
}

export function trace(index, problem, skill, selected) {
  const allowed = new Set(selected),
    anchors = new Map(),
    evidence = [];
  for (const e of index.events) {
    if (e.problem !== problem || !allowed.has(e.classId) || (skill && !e.tags.includes(skill))) continue;
    if (!anchors.has(e.student)) anchors.set(e.student, e);
  }
  for (const a of anchors.values()) {
    const history = index.histories.get(a.classId + "/" + a.student);
    const next = skill
      ? history.find((e) => e.order > a.order && e.problem !== a.problem && e.tags.includes(skill))
      : null;
    evidence.push({ a, next: next || null, group: actionGroup(a) });
  }
  return evidence;
}
