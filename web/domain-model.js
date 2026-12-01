// Project-authored teaching domains, audited against skill-catalog.json.
// ASSISTments supplies skill IDs/names; it does not supply these broader domains.
// Membership is explicit by ID, never inferred from substrings in a skill name.
export const DOMAIN_VERSION = "teaching-domains-v1";

const taxonomy = [
  [
    "number",
    "数与运算",
    "数的表示、顺序、性质及整数、小数、实数运算。",
    [
      [5, "数轴", "Number Line"],
      [49, "正小数排序", "Ordering Positive Decimals"],
      [51, "整数排序", "Ordering Integers"],
      [53, "实数排序", "Ordering Real Numbers"],
      [54, "四舍五入", "Rounding"],
      [58, "自然数加法", "Addition Whole Numbers"],
      [63, "估算", "Estimation"],
      [65, "最小公倍数", "Least Common Multiple"],
      [69, "自然数乘法", "Multiplication Whole Numbers"],
      [74, "自然数减法", "Subtraction Whole Numbers"],
      [75, "平方根", "Square Root"],
      [82, "科学记数法", "Scientific Notation"],
      [83, "整除规则", "Divisibility Rules"],
      [84, "质数", "Prime Number"],
      [85, "绝对值", "Absolute Value"],
      [86, "指数", "Exponents"],
      [163, "绝对值", "Absolute Value"],
      [276, "正小数乘除", "Multiplication and Division Positive Decimals"],
      [277, "整数加减", "Addition and Subtraction Integers"],
      [278, "正小数加减", "Addition and Subtraction Positive Decimals"],
      [279, "整数乘除", "Multiplication and Division Integers"],
      [309, "正实数四则运算顺序", "Order of Operations +,-,/,* () positive reals"],
      [310, "运算顺序", "Order of Operations All"],
      [317, "最大公因数", "Greatest Common Factor"],
      [321, "实数运算", "Computation with Real Numbers"],
    ],
  ],
  [
    "fraction",
    "分数与比例",
    "分数、百分数、比、比例及变化率；比例尺归入本领域。",
    [
      [47, "分数、小数与百分数互换", "Conversion of Fraction Decimals Percents"],
      [48, "等值分数", "Equivalent Fractions"],
      [50, "分数排序", "Ordering Fractions"],
      [61, "分数除法", "Division Fractions"],
      [64, "求一个量的几分之几", "Fraction Of"],
      [67, "分数乘法", "Multiplication Fractions"],
      [70, "求一个量的百分之几", "Percent Of"],
      [77, "求百分比", "Finding Percents"],
      [79, "比例", "Proportion"],
      [80, "比例因子", "Scale Factor"],
      [81, "单位率", "Unit Rate"],
      [203, "百分比折扣", "Percent Discount"],
      [204, "百分数", "Percents"],
      [217, "率", "Rate"],
      [280, "分数加减", "Addition and Subtraction Fractions"],
    ],
  ],
  [
    "algebra",
    "代数与函数",
    "代数式、方程、不等式、函数与坐标图；斜率与截距归入本领域。",
    [
      [92, "发现规律", "Pattern Finding"],
      [165, "代数式化简", "Algebraic Simplification"],
      [166, "代数求解", "Algebraic Solving"],
      [173, "根据已知信息选择方程", "Choose an Equation from Given Information"],
      [190, "截距", "Intercept"],
      [193, "线性方程", "Linear Equations"],
      [221, "斜率", "Slope"],
      [311, "解至多两步的方程", "Equation Solving Two or Fewer Steps"],
      [312, "解两步以上的方程", "Equation Solving More Than Two Steps"],
      [322, "由有序数对写线性方程", "Write Linear Equation from Ordered Pairs"],
      [323, "由情境写线性方程", "Write Linear Equation from Situation"],
      [324, "识别线性规律", "Recognize Linear Pattern"],
      [325, "由图像写线性方程", "Write Linear Equation from Graph"],
      [331, "由情境求斜率", "Finding Slope From Situation"],
      [333, "由方程求斜率", "Finding Slope From Equation"],
      [334, "由有序数对求斜率", "Finding Slope from Ordered Pairs"],
      [340, "分配律", "Distributive Property"],
      [346, "多项式因式", "Polynomial Factors"],
      [348, "识别二次规律", "Recognize Quadratic Pattern"],
      [350, "解线性方程组", "Solving Systems of Linear Equations"],
      [356, "用求根公式解二次方程", "Quadratic Formula to Solve Quadratic Equation"],
      [
        362,
        "多项式的项、系数与变量",
        "Parts of a Polyomial, Terms, Coefficient, Monomial, Exponent, Variable",
      ],
      [365, "解释坐标图", "Interpreting Coordinate Graphs"],
      [368, "求解变量", "Solving for a variable"],
      [371, "化简含正指数的代数式", "Simplifying Expressions positive exponents"],
      [375, "解不等式", "Solving Inequalities"],
      [378, "图解线性方程组", "Solving Systems of Linear Equations by Graphing"],
    ],
  ],
  [
    "geometry",
    "几何",
    "图形关系、角、全等、相似、变换与中点；长度、面积及体积计算归入测量。",
    [
      [21, "多边形内角", "Interior Angles Figures with More than 3 Sides"],
      [22, "三角形内角", "Interior Angles Triangle"],
      [24, "全等", "Congruence"],
      [25, "余角与补角", "Complementary and Supplementary Angles"],
      [26, "平行线被截线所截的角", "Angles on Parallel Lines Cut by a Transversal"],
      [27, "勾股定理", "Pythagorean Theorem"],
      [32, "立体图形展开图", "Nets of 3D Figures"],
      [46, "相似图形计算", "Calculations with Similar Figures"],
      [290, "轴对称变换", "Reflection"],
      [292, "旋转", "Rotations"],
      [293, "平移", "Translations"],
      [314, "钝角、锐角与直角", "Angles - Obtuse, Acute, and Right"],
      [343, "中点", "Midpoint"],
    ],
  ],
  [
    "measurement",
    "测量",
    "单位、读尺、周长、面积、表面积、体积及图形尺寸变化的量化。",
    [
      [34, "同一单位制内换算", "Unit Conversion Within a System"],
      [35, "图形尺寸成比例变化的影响", "Effect of Changing Dimensions of a Shape Prportionally"],
      [39, "圆面积", "Area Circle"],
      [40, "圆周长", "Circumference"],
      [42, "多边形周长", "Perimeter of a Polygon"],
      [43, "读尺或刻度", "Reading a Ruler or Scale"],
      [294, "不规则图形面积", "Area Irregular Figure"],
      [295, "平行四边形面积", "Area Parallelogram"],
      [296, "矩形面积", "Area Rectangle"],
      [297, "梯形面积", "Area Trapezoid"],
      [298, "三角形面积", "Area Triangle"],
      [299, "圆柱表面积", "Surface Area Cylinder"],
      [301, "长方体表面积", "Surface Area Rectangular Prism"],
      [303, "圆柱体积", "Volume Cylinder"],
      [307, "长方体体积", "Volume Rectangular Prism"],
      [308, "球体积", "Volume Sphere"],
    ],
  ],
  [
    "statistics",
    "统计与概率",
    "数据图表、描述统计、计数方法与概率；统计图中的坐标解释归入本领域。",
    [
      [1, "箱线图", "Box and Whisker"],
      [2, "扇形统计图", "Circle Graph"],
      [4, "直方图与频数表", "Histogram as Table or Graph"],
      [8, "散点图", "Scatter Plot"],
      [9, "茎叶图", "Stem and Leaf Plot"],
      [10, "表格", "Table"],
      [11, "维恩图", "Venn Diagram"],
      [12, "平均数", "Mean"],
      [13, "中位数", "Median"],
      [14, "众数", "Mode"],
      [15, "极差", "Range"],
      [16, "计数方法", "Counting Methods"],
      [17, "两个不同事件的概率", "Probability of Two Distinct Events"],
      [18, "单一事件概率", "Probability of a Single Event"],
      [110, "理解概率概念", "D.4.8-understanding-concept-of-probabilities"],
    ],
  ],
  [
    "unclassified",
    "未分类知识点",
    "有知识点 ID，但缺少名称或尚未人工审核领域归属。新出现的 ID 也保留在这里。",
    [
      ...[37, 76, 91, 94, 96, 97, 99, 101, 102, 104, 105, 367].map((id) => [
        id,
        "知识点 " + id + "（缺少名称）",
        null,
      ]),
    ],
  ],
  ["missing", "未标注知识点", "练习记录没有知识点 ID，保留参与记录与行为统计。", []],
];

export const DOMAIN_DEFINITIONS = Object.freeze(
  taxonomy.map(([id, label, description, skills]) =>
    Object.freeze({
      id,
      label,
      description,
      custom: true,
      skillIds: Object.freeze(skills.map(([skill]) => skill)),
    }),
  ),
);
const definitions = new Map(DOMAIN_DEFINITIONS.map((domain) => [domain.id, domain]));
const skillMetadata = new Map();
for (const [domainId, , , skills] of taxonomy) {
  for (const [id, label, name] of skills) {
    if (skillMetadata.has(id)) throw Error("知识点被重复归类：" + id);
    skillMetadata.set(id, Object.freeze({ id, label, name, domainId }));
  }
}
export const SKILL_LABELS = Object.freeze(
  Object.fromEntries([...skillMetadata].map(([id, skill]) => [id, skill.label])),
);
export const SKILL_DEFINITIONS = Object.freeze([...skillMetadata.values()]);

export function skillInfo(index, id) {
  if (id == null) return { id: null, label: "未标注知识点", name: null, domainId: "missing" };
  const known = skillMetadata.get(Number(id));
  const name = index.names?.[id]?.trim() || known?.name || null;
  return {
    id: Number(id),
    label: known?.label || name || "知识点 " + id,
    name,
    domainId: known?.domainId || "unclassified",
  };
}

export const DOMAIN_METRICS = Object.freeze(["affected", "firstIncorrect", "hintFirst", "stepsFirst"]);
function emptyCounts() {
  return { affected: 0, firstIncorrect: 0, hintFirst: 0, stepsFirst: 0 };
}
function accumulator() {
  return {
    n: 0,
    counts: emptyCounts(),
    students: new Set(),
    problems: new Set(),
    skills: new Set(),
    classes: new Set(),
  };
}
function include(total, event, skillIds = event.tags) {
  total.n++;
  total.counts.affected += Number(event.correct === 0);
  total.counts.firstIncorrect += Number(event.correct === 0 && event.action === 0);
  total.counts.hintFirst += Number(event.action === 1);
  total.counts.stepsFirst += Number(event.action === 2);
  total.students.add(event.student);
  total.problems.add(event.problem);
  total.classes.add(event.classId);
  skillIds.forEach((id) => total.skills.add(id));
}
function finish(total) {
  return {
    n: total.n,
    counts: total.counts,
    studentN: total.students.size,
    problemN: total.problems.size,
    skillN: total.skills.size,
    classN: total.classes.size,
  };
}
function bucket(classes, dense = true) {
  return { total: accumulator(), cells: new Map(dense ? classes.map((id) => [id, accumulator()]) : []) };
}
function add(bucket, event, skillIds = event.tags) {
  include(bucket.total, event, skillIds);
  if (!bucket.cells.has(event.classId)) bucket.cells.set(event.classId, accumulator());
  include(bucket.cells.get(event.classId), event, skillIds);
}
function finishBucket(bucket) {
  return {
    ...finish(bucket.total),
    cells: new Map([...bucket.cells].map(([id, cell]) => [id, finish(cell)])),
  };
}

// indexData is immutable after load. Cache a bounded number of class selections per dataset index.
const cache = new WeakMap();
function grouped(index, selectedClasses) {
  const classes = [...new Set((selectedClasses ?? index.classes).map(Number))].sort((a, b) => a - b);
  if (classes.some((id) => !Number.isSafeInteger(id) || id <= 0)) throw Error("班级 ID 不合法。");
  const key = classes.join(",");
  if (!cache.has(index)) cache.set(index, new Map());
  const entries = cache.get(index);
  if (entries.has(key)) return entries.get(key);
  const allowed = new Set(classes),
    first = new Map();
  let sourceRecordN = 0;
  for (const event of index.events) {
    if (!allowed.has(event.classId)) continue;
    sourceRecordN++;
    const eventKey = event.classId + "/" + event.student + "/" + event.problem;
    const previous = first.get(eventKey);
    if (!previous || event.order < previous.order) first.set(eventKey, event);
  }
  const totals = accumulator();
  const byDomain = new Map(
    DOMAIN_DEFINITIONS.map((domain) => [
      domain.id,
      {
        bucket: bucket(classes),
        skills: new Map(),
        questions: new Map(),
      },
    ]),
  );
  let multiSkillRecordN = 0,
    crossDomainRecordN = 0,
    missingSkillN = 0,
    unclassifiedSkillN = 0;
  for (const event of first.values()) {
    include(totals, event);
    const skillIds = [...new Set(event.tags)];
    const skills = skillIds.length ? skillIds.map((id) => skillInfo(index, id)) : [skillInfo(index, null)];
    const domainIds = new Set(skills.map((skill) => skill.domainId));
    multiSkillRecordN += Number(skillIds.length > 1);
    crossDomainRecordN += Number(domainIds.size > 1);
    missingSkillN += Number(skillIds.length === 0);
    unclassifiedSkillN += Number(domainIds.has("unclassified"));
    for (const domainId of domainIds) {
      const domain = byDomain.get(domainId);
      const domainSkills = skills.filter((item) => item.domainId === domainId);
      add(
        domain.bucket,
        event,
        domainSkills.map((skill) => skill.id).filter((id) => id != null),
      );
      if (!domain.questions.has(event.problem)) domain.questions.set(event.problem, bucket(classes, false));
      add(domain.questions.get(event.problem), event);
      for (const skill of domainSkills) {
        if (!domain.skills.has(skill.id)) domain.skills.set(skill.id, bucket(classes));
        add(domain.skills.get(skill.id), event, skill.id == null ? [] : [skill.id]);
      }
    }
  }
  const domains = DOMAIN_DEFINITIONS.map((definition) => {
    const source = byDomain.get(definition.id);
    return {
      ...definition,
      ...finishBucket(source.bucket),
      skillN: [...source.skills.keys()].filter((id) => id != null).length,
    };
  });
  // Retain counts and skill labels only. Per-question student Sets are useful while
  // aggregating but would make cached full-dataset selections unnecessarily large.
  const details = new Map(
    [...byDomain].map(([domainId, source]) => [
      domainId,
      {
        skills: [...source.skills].map(([id, entry]) => ({
          ...skillInfo(index, id),
          ...finishBucket(entry),
        })),
        questions: [...source.questions].map(([problemId, entry]) => {
          const skillIds = [...entry.total.skills].sort((a, b) => a - b);
          return {
            id: problemId,
            problemId,
            ...finishBucket(entry),
            skillIds,
            domainSkillIds: skillIds.filter((id) => skillInfo(index, id).domainId === domainId),
            skills: skillIds.map((id) => skillInfo(index, id)),
          };
        }),
      },
    ]),
  );
  const result = {
    byDomain: details,
    overview: {
      version: DOMAIN_VERSION,
      dataVersion: index.version,
      classes,
      totals: {
        ...finish(totals),
        sourceRecordN,
        multiSkillRecordN,
        crossDomainRecordN,
        missingSkillN,
        unclassifiedSkillN,
        domainMembershipN: domains.reduce((sum, domain) => sum + domain.n, 0),
      },
      domains,
      domainById: new Map(domains.map((domain) => [domain.id, domain])),
    },
  };
  if (entries.size >= 4) entries.delete(entries.keys().next().value);
  entries.set(key, result);
  return result;
}

/** n counts class × student × problem first encounters, not unique people. */
export function aggregateDomains(index, classes) {
  return grouped(index, classes).overview;
}

/** Domain questions retain all their observed skill labels, including other domains. */
export function getDomainDetail(index, classes, domainId, { metric = "affected", sort = "rate" } = {}) {
  if (!definitions.has(domainId)) throw Error("未知领域：" + domainId);
  if (!DOMAIN_METRICS.includes(metric)) throw Error("未知行为指标：" + metric);
  const group = grouped(index, classes),
    source = group.byDomain.get(domainId);
  const score = (row) => ({
    ...row,
    k: row.counts[metric],
    rate: row.n ? row.counts[metric] / row.n : null,
  });
  const skills = source.skills.map(score);
  const questions = source.questions.map(score);
  const order = (a, b) =>
    (sort === "count"
      ? b.k - a.k || b.n - a.n
      : sort === "students"
        ? b.studentN - a.studentN || b.k - a.k
        : sort === "problem"
          ? Number(a.id) - Number(b.id)
          : (b.rate ?? -1) - (a.rate ?? -1) || b.k - a.k || b.n - a.n) || Number(a.id) - Number(b.id);
  skills.sort(order);
  questions.sort(order);
  return {
    version: DOMAIN_VERSION,
    dataVersion: index.version,
    domain: group.overview.domainById.get(domainId),
    metric,
    sort,
    skills,
    questions,
  };
}
