import type { DomainDefinition } from '../types/analytics';

// Project-authored teaching domains, audited against data/skill-catalog.json.
// ASSISTments supplies skill IDs/names; it does not supply these broader domains.
// Membership is explicit by ID, never inferred from substrings in a skill name.
export const DOMAIN_VERSION = 'teaching-domains-v1';

const taxonomy: [string, string, string, [number, string, string | null][]][] = [
  [
    'number',
    '数与运算',
    '数的表示、顺序、性质及整数、小数、实数运算。',
    [
      [5, '数轴', 'Number Line'],
      [49, '正小数排序', 'Ordering Positive Decimals'],
      [51, '整数排序', 'Ordering Integers'],
      [53, '实数排序', 'Ordering Real Numbers'],
      [54, '四舍五入', 'Rounding'],
      [58, '自然数加法', 'Addition Whole Numbers'],
      [63, '估算', 'Estimation'],
      [65, '最小公倍数', 'Least Common Multiple'],
      [69, '自然数乘法', 'Multiplication Whole Numbers'],
      [74, '自然数减法', 'Subtraction Whole Numbers'],
      [75, '平方根', 'Square Root'],
      [82, '科学记数法', 'Scientific Notation'],
      [83, '整除规则', 'Divisibility Rules'],
      [84, '质数', 'Prime Number'],
      [85, '绝对值', 'Absolute Value'],
      [86, '指数', 'Exponents'],
      [163, '绝对值', 'Absolute Value'],
      [276, '正小数乘除', 'Multiplication and Division Positive Decimals'],
      [277, '整数加减', 'Addition and Subtraction Integers'],
      [278, '正小数加减', 'Addition and Subtraction Positive Decimals'],
      [279, '整数乘除', 'Multiplication and Division Integers'],
      [309, '正实数四则运算顺序', 'Order of Operations +,-,/,* () positive reals'],
      [310, '运算顺序', 'Order of Operations All'],
      [317, '最大公因数', 'Greatest Common Factor'],
      [321, '实数运算', 'Computation with Real Numbers'],
    ],
  ],
  [
    'fraction',
    '分数与比例',
    '分数、百分数、比、比例及变化率；比例尺归入本领域。',
    [
      [47, '分数、小数与百分数互换', 'Conversion of Fraction Decimals Percents'],
      [48, '等值分数', 'Equivalent Fractions'],
      [50, '分数排序', 'Ordering Fractions'],
      [61, '分数除法', 'Division Fractions'],
      [64, '求一个量的几分之几', 'Fraction Of'],
      [67, '分数乘法', 'Multiplication Fractions'],
      [70, '求一个量的百分之几', 'Percent Of'],
      [77, '求百分比', 'Finding Percents'],
      [79, '比例', 'Proportion'],
      [80, '比例因子', 'Scale Factor'],
      [81, '单位率', 'Unit Rate'],
      [203, '百分比折扣', 'Percent Discount'],
      [204, '百分数', 'Percents'],
      [217, '率', 'Rate'],
      [280, '分数加减', 'Addition and Subtraction Fractions'],
    ],
  ],
  [
    'algebra',
    '代数与函数',
    '代数式、方程、不等式、函数与坐标图；斜率与截距归入本领域。',
    [
      [92, '发现规律', 'Pattern Finding'],
      [165, '代数式化简', 'Algebraic Simplification'],
      [166, '代数求解', 'Algebraic Solving'],
      [173, '根据已知信息选择方程', 'Choose an Equation from Given Information'],
      [190, '截距', 'Intercept'],
      [193, '线性方程', 'Linear Equations'],
      [221, '斜率', 'Slope'],
      [311, '解至多两步的方程', 'Equation Solving Two or Fewer Steps'],
      [312, '解两步以上的方程', 'Equation Solving More Than Two Steps'],
      [322, '由有序数对写线性方程', 'Write Linear Equation from Ordered Pairs'],
      [323, '由情境写线性方程', 'Write Linear Equation from Situation'],
      [324, '识别线性规律', 'Recognize Linear Pattern'],
      [325, '由图像写线性方程', 'Write Linear Equation from Graph'],
      [331, '由情境求斜率', 'Finding Slope From Situation'],
      [333, '由方程求斜率', 'Finding Slope From Equation'],
      [334, '由有序数对求斜率', 'Finding Slope from Ordered Pairs'],
      [340, '分配律', 'Distributive Property'],
      [346, '多项式因式', 'Polynomial Factors'],
      [348, '识别二次规律', 'Recognize Quadratic Pattern'],
      [350, '解线性方程组', 'Solving Systems of Linear Equations'],
      [356, '用求根公式解二次方程', 'Quadratic Formula to Solve Quadratic Equation'],
      [
        362,
        '多项式的项、系数与变量',
        'Parts of a Polyomial, Terms, Coefficient, Monomial, Exponent, Variable',
      ],
      [365, '解释坐标图', 'Interpreting Coordinate Graphs'],
      [368, '求解变量', 'Solving for a variable'],
      [371, '化简含正指数的代数式', 'Simplifying Expressions positive exponents'],
      [375, '解不等式', 'Solving Inequalities'],
      [378, '图解线性方程组', 'Solving Systems of Linear Equations by Graphing'],
    ],
  ],
  [
    'geometry',
    '几何',
    '图形关系、角、全等、相似、变换与中点；长度、面积及体积计算归入测量。',
    [
      [21, '多边形内角', 'Interior Angles Figures with More than 3 Sides'],
      [22, '三角形内角', 'Interior Angles Triangle'],
      [24, '全等', 'Congruence'],
      [25, '余角与补角', 'Complementary and Supplementary Angles'],
      [26, '平行线被截线所截的角', 'Angles on Parallel Lines Cut by a Transversal'],
      [27, '勾股定理', 'Pythagorean Theorem'],
      [32, '立体图形展开图', 'Nets of 3D Figures'],
      [46, '相似图形计算', 'Calculations with Similar Figures'],
      [290, '轴对称变换', 'Reflection'],
      [292, '旋转', 'Rotations'],
      [293, '平移', 'Translations'],
      [314, '钝角、锐角与直角', 'Angles - Obtuse, Acute, and Right'],
      [343, '中点', 'Midpoint'],
    ],
  ],
  [
    'measurement',
    '测量',
    '单位、读尺、周长、面积、表面积、体积及图形尺寸变化的量化。',
    [
      [34, '同一单位制内换算', 'Unit Conversion Within a System'],
      [35, '图形尺寸成比例变化的影响', 'Effect of Changing Dimensions of a Shape Prportionally'],
      [39, '圆面积', 'Area Circle'],
      [40, '圆周长', 'Circumference'],
      [42, '多边形周长', 'Perimeter of a Polygon'],
      [43, '读尺或刻度', 'Reading a Ruler or Scale'],
      [294, '不规则图形面积', 'Area Irregular Figure'],
      [295, '平行四边形面积', 'Area Parallelogram'],
      [296, '矩形面积', 'Area Rectangle'],
      [297, '梯形面积', 'Area Trapezoid'],
      [298, '三角形面积', 'Area Triangle'],
      [299, '圆柱表面积', 'Surface Area Cylinder'],
      [301, '长方体表面积', 'Surface Area Rectangular Prism'],
      [303, '圆柱体积', 'Volume Cylinder'],
      [307, '长方体体积', 'Volume Rectangular Prism'],
      [308, '球体积', 'Volume Sphere'],
    ],
  ],
  [
    'statistics',
    '统计与概率',
    '数据图表、描述统计、计数方法与概率；统计图中的坐标解释归入本领域。',
    [
      [1, '箱线图', 'Box and Whisker'],
      [2, '扇形统计图', 'Circle Graph'],
      [4, '直方图与频数表', 'Histogram as Table or Graph'],
      [8, '散点图', 'Scatter Plot'],
      [9, '茎叶图', 'Stem and Leaf Plot'],
      [10, '表格', 'Table'],
      [11, '维恩图', 'Venn Diagram'],
      [12, '平均数', 'Mean'],
      [13, '中位数', 'Median'],
      [14, '众数', 'Mode'],
      [15, '极差', 'Range'],
      [16, '计数方法', 'Counting Methods'],
      [17, '两个不同事件的概率', 'Probability of Two Distinct Events'],
      [18, '单一事件概率', 'Probability of a Single Event'],
      [110, '理解概率概念', 'D.4.8-understanding-concept-of-probabilities'],
    ],
  ],
  [
    'unclassified',
    '未分类知识点',
    '有知识点 ID，但缺少名称或尚未人工审核领域归属。新出现的 ID 也保留在这里。',
    [
      ...[37, 76, 91, 94, 96, 97, 99, 101, 102, 104, 105, 367].map((id): [number, string, null] => [
        id,
        '知识点 ' + id + '（缺少名称）',
        null,
      ]),
    ],
  ],
  ['missing', '未标注知识点', '练习记录没有知识点 ID，保留参与记录与行为统计。', []],
];

export const DOMAIN_DEFINITIONS: readonly DomainDefinition[] = Object.freeze(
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

const skillDomains = new Map<number, string>();
for (const domain of DOMAIN_DEFINITIONS) {
  for (const skillId of domain.skillIds) {
    if (skillDomains.has(skillId)) throw new Error(`重复的知识点领域映射：${skillId}`);
    skillDomains.set(skillId, domain.id);
  }
}

/** Return unique domains in the authored order, retaining missing/unknown tags. */
export function domainIdsForSkills(skillIds: readonly number[]): string[] {
  if (skillIds.length === 0) return ['missing'];
  const domains = new Set(skillIds.map((skillId) => skillDomains.get(skillId) ?? 'unclassified'));
  return DOMAIN_DEFINITIONS.filter((domain) => domains.has(domain.id)).map((domain) => domain.id);
}
