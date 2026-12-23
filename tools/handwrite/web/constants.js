// Shared constants & catalogs for BookStark Handwrite (ported from yuanshengbo8-sketch/handwrite-app, MIT)

export const DPI = 200;
export const MM = DPI / 25.4;
export const PAGE_W = Math.round(210 * MM); // 1654
export const PAGE_H = Math.round(297 * MM); // 2339
export const SS = 3; // 3x supersampling for glyphs and pen strokes

export const RULE_COLOR = [152, 186, 222];
export const MARGIN_RED = [226, 128, 128];

// Control tokens used inside normalized markup
export const SUP = '\x01';
export const SUB = '\x02';
export const HAT = '\x03';
export const BAR = '\x04';
export const SLIP = '\x05';
export const FRAC = '\x06';
export const SUM = '\x07';
export const SEP = '\x0e';
export const END = '\x0f';
export const INS = '\x10';
export const GLUE = '\x11';
export const MARKS = [SUP, SUB, HAT, BAR];
export const CONTROL_SET = new Set([SUP, SUB, HAT, BAR, SLIP, FRAC, SUM, SEP, END, INS, GLUE]);

export const SUB_SCALE = 0.72;
export const CJK_HEIGHT = 1.75;

export const CJK_PUNCT_CLOSE = new Set([...'，。、；：？！）》」』】〉”’…—～·']);
export const CJK_PUNCT_OPEN = new Set([...'（《「『【〈“‘']);
export const JOIN_FROM = new Set([...'adehiklmnut']);

export const CJK_CONFUSE = [
  '己已巳', '未末', '拨拔', '侯候', '戊戌戍', '即既', '在再', '的得地', '做作', '像象', '那哪',
  '他她它', '以已', '带戴', '克刻', '副幅', '制治', '历厉', '辨辩辫', '竟竞', '梁粱', '账帐',
  '园圆', '清请情晴', '测侧', '峰锋蜂', '坐座', '密蜜', '暴爆', '须需', '练炼', '接按', '复夏',
  '日曰', '人入八', '土士', '大太犬', '王玉主', '折拆', '外处', '问间', '买卖', '贝见',
  '到倒', '幸辛', '进近', '应因', '情倩', '提题', '具其', '该咳', '识织职', '观现', '经径',
];

export const CJK_COMMON =
  '的一是了不在有人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能' +
  '下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实' +
  '加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间' +
  '样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军' +
  '很情者最立代想已通并提直题程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流' +
  '路级少图山统接知较将组见计别手角期根论运农指几九区强放决西被干做必战先回则任取据处府';

export const CJK_COMMON_SET = new Set([...CJK_COMMON]);

export const LEVEL_MESS = {
  1: 1.3, 2: 2.0, 3: 2.5, 4: 3.0, 5: 3.5,
  6: 4.0, 7: 4.6, 8: 5.2, 9: 5.9, 10: 6.6,
};

export const PAPERS = [
  { id: 'lined', marginMm: 25, xhMm: 0.36 * 7.1, zh: '横线', en: 'Lined', zhFull: '标准横线', enFull: 'Standard Lined' },
  { id: 'narrow', marginMm: 22, xhMm: 0.36 * 6.0, zh: '窄行', en: 'Narrow', zhFull: '窄行横线', enFull: 'Narrow Ruled' },
  { id: 'looseleaf', marginMm: 32, xhMm: 0.36 * 7.1, zh: '活页', en: 'Loose', zhFull: '活页打孔纸', enFull: 'Loose-leaf' },
  { id: 'legal', marginMm: 32, xhMm: 0.36 * 7.1, zh: '法律纸', en: 'Legal', zhFull: '双红线法律纸', enFull: 'Legal Pad' },
  { id: 'grid', marginMm: 20, xhMm: 2.9, zh: '方格', en: 'Grid', zhFull: '5mm 方格纸', enFull: '5mm Grid' },
  { id: 'squared', marginMm: 20, xhMm: 3.6, zh: '大方格', en: 'Large', zhFull: '10mm 大方格', enFull: '10mm Squared' },
  { id: 'dotted', marginMm: 20, xhMm: 2.9, zh: '点阵', en: 'Dotted', zhFull: '点阵笔记纸', enFull: 'Dotted Grid' },
  { id: 'fourline', marginMm: 15, xhMm: 2.4, zh: '四线格', en: '4-Line', zhFull: '英语四线三格', enFull: 'Four-line' },
  { id: 'wide', marginMm: 25, xhMm: 0.36 * 8.7, zh: '宽行', en: 'Wide', zhFull: '宽行作业纸', enFull: 'Wide Ruled' },
  { id: 'plain', marginMm: 20, xhMm: 2.8, zh: '空白', en: 'Plain', zhFull: '纯空白纸', enFull: 'Plain Blank' },
];

export const PAPER_MAP = Object.fromEntries(PAPERS.map((p) => [p.id, p]));

export const TEXTURES = [
  { id: 'white', bg: [254, 254, 253], mottle: 0.0, specks: 0, zh: '纯白打印纸', en: 'Bright White', noteZh: '平整洁白', noteEn: 'Crisp & clean' },
  { id: 'cream', bg: [251, 250, 244], mottle: 0.012, specks: 0, zh: '米白道林纸', en: 'Cream Paper', noteZh: '柔和护眼', noteEn: 'Soft warm tone' },
  { id: 'ivory', bg: [248, 243, 226], mottle: 0.018, specks: 0, zh: '象牙手账纸', en: 'Ivory Stock', noteZh: '微黄细腻', noteEn: 'Warm ivory' },
  { id: 'yellow', bg: [250, 240, 190], mottle: 0.012, specks: 0, zh: '鹅黄便签纸', en: 'Legal Yellow', noteZh: '经典黄纸', noteEn: 'Classic pad' },
  { id: 'aged', bg: [238, 226, 196], mottle: 0.02, specks: 40, zh: '泛黄旧纸', en: 'Aged Paper', noteZh: '微斑复古', noteEn: 'Vintage tint' },
  { id: 'parchment', bg: [232, 214, 176], mottle: 0.035, specks: 25, zh: '羊皮质感纸', en: 'Parchment', noteZh: '斑驳肌理', noteEn: 'Mottled grain' },
  { id: 'recycled', bg: [233, 230, 220], mottle: 0.015, specks: 350, zh: '再生练习纸', en: 'Recycled', noteZh: '带纤维麻点', noteEn: 'Fiber specks' },
  { id: 'kraft', bg: [214, 186, 142], mottle: 0.025, specks: 500, zh: '牛皮纸', en: 'Kraft Paper', noteZh: '粗糙质感', noteEn: 'Rough kraft' },
  { id: 'gray', bg: [226, 226, 224], mottle: 0.012, specks: 120, zh: '灰白草稿纸', en: 'Draft Gray', noteZh: '朴素草纸', noteEn: 'Draft tone' },
  { id: 'bluish', bg: [238, 243, 250], mottle: 0.01, specks: 0, zh: '冷白作业纸', en: 'Cool White', noteZh: '微蓝荧光', noteEn: 'Cool bright' },
];

export const TEXTURE_MAP = Object.fromEntries(TEXTURES.map((t) => [t.id, t]));

export const INKS = [
  { id: 'blue', rgb: [30, 52, 135], hex: '#1e3487', zh: '圆珠笔蓝', en: 'Ballpoint Blue' },
  { id: 'blueblack', rgb: [28, 38, 72], hex: '#1c2648', zh: '经典蓝黑', en: 'Blue-Black' },
  { id: 'darkblue', rgb: [22, 32, 85], hex: '#162055', zh: '深海蓝', en: 'Dark Blue' },
  { id: 'black', rgb: [34, 34, 40], hex: '#222228', zh: '中性黑', en: 'Pen Black' },
  { id: 'gel', rgb: [18, 18, 22], hex: '#121216', zh: '碳素浓黑', en: 'Gel Black' },
  { id: 'pencil', rgb: [92, 92, 98], hex: '#5c5c62', zh: '铅笔灰', en: 'Graphite Pencil' },
  { id: 'red', rgb: [186, 42, 42], hex: '#ba2a2a', zh: '批注红', en: 'Marking Red' },
  { id: 'green', rgb: [28, 96, 60], hex: '#1c603c', zh: '墨绿笔', en: 'Forest Green' },
  { id: 'purple', rgb: [88, 44, 130], hex: '#582c82', zh: '紫墨水', en: 'Violet Ink' },
  { id: 'brown', rgb: [96, 62, 38], hex: '#603e26', zh: '棕褐墨', en: 'Sepia Brown' },
];

export const INK_MAP = Object.fromEntries(INKS.map((i) => [i.id, i]));

export const LATIN_FONTS = [
  { file: 'ReenieBeanie.ttf', name: 'Reenie Beanie', noteZh: '随手快写', noteEn: 'Casual quick' },
  { file: 'Kalam.ttf', name: 'Kalam', noteZh: '工整略斜', noteEn: 'Neat slight slant' },
  { file: 'EduSABeginner.ttf', name: 'Edu SA', noteZh: '标准手写体', noteEn: 'School cursive' },
  { file: 'PatrickHand.ttf', name: 'Patrick Hand', noteZh: '圆润清楚', noteEn: 'Round & clear' },
  { file: 'NanumPenScript.ttf', name: 'Nanum Pen', noteZh: '细笔尖', noteEn: 'Fine nib' },
  { file: 'Caveat.ttf', name: 'Caveat', noteZh: '带点连笔', noteEn: 'Light cursive' },
  { file: 'IndieFlower.ttf', name: 'Indie Flower', noteZh: '圆圆的大字', noteEn: 'Bubbly print' },
  { file: 'GochiHand.ttf', name: 'Gochi Hand', noteZh: '粗马克笔', noteEn: 'Bold marker' },
  { file: 'ShadowsIntoLight.ttf', name: 'Shadows', noteZh: '瘦长快写', noteEn: 'Tall & slim' },
  { file: 'CoveredByYourGrace.ttf', name: 'Grace', noteZh: '潦草小字', noteEn: 'Compact scrawl' },
];

export const ZH_FONTS = [
  { file: 'LongCang.ttf', nameZh: '龙藏体', nameEn: 'LongCang', noteZh: '行楷钢笔', noteEn: 'Running Kai' },
  { file: 'ZhiMangXing.ttf', nameZh: '智莽行', nameEn: 'ZhiMangXing', noteZh: '快写行书', noteEn: 'Fast Cursive' },
  { file: 'ZCOOLKuaiLe.ttf', nameZh: '站酷快乐', nameEn: 'ZCOOL KuaiLe', noteZh: '圆润大字', noteEn: 'Rounded' },
];

export const FALLBACK_LATIN_FONTS = ['PatrickHand.ttf', 'Kalam.ttf'];
export const CJK_CURSIVE_MAP = { 'LongCang.ttf': 'ZhiMangXing.ttf' };
export const CJK_SKIP_MAP = { 'LongCang.ttf': new Set(['时', '将']) };

export const LEVEL_LABELS = {
  zh: {
    1: '工整 · 像认真誊写',
    2: '自然 · 平时写作业的样子',
    3: '略放松 · 字距开始微动',
    4: '随意放松 · 行微飘、偶有涂改',
    5: '赶时间 · 划掉重写与 ^ 补字',
    6: '匆忙 · 笔势变急、涂改增多',
    7: '很潦草 · 中文混入行书连笔',
    8: '飞快草写 · 行弧加大',
    9: '龙飞凤舞 · 极限快写',
    10: '鬼画符 · 只有自己看得懂',
  },
  en: {
    1: 'Neat · Careful copying',
    2: 'Natural · Everyday homework',
    3: 'Relaxed · Slight drift',
    4: 'Casual · Loose lines & slips',
    5: 'Hurried · Cross-outs & carets',
    6: 'Rushed · Tighter & messier',
    7: 'Scrawly · Mixing cursive strokes',
    8: 'Wild fast · Heavy drift',
    9: 'Frantic · Extreme speed',
    10: 'Chicken scratch · Barely legible',
  },
};

export const DEFAULT_OPTIONS = {
  paper: 'lined',
  texture: 'cream',
  font: 'ReenieBeanie.ttf',
  zhFont: 'LongCang.ttf',
  ink: 'blue',
  level: 2,
  size: 1.0,
  slant: 0.0,
  pressure: 0,
  letterGap: 1.0,
  wordGap: 1.0,
  slips: 1.5,
  scan: 1.0,
};

export const PRIMARY_PAPERS = new Set(['lined', 'narrow', 'grid', 'dotted', 'plain']);
export const PRIMARY_INKS = new Set(['blue', 'blueblack', 'black', 'red', 'pencil', 'green']);

export const STYLE_PRESETS = [
  {
    id: 'homework',
    zh: '工整作业',
    en: 'Homework',
    subZh: '横线 · 自然蓝',
    subEn: 'Lined · Natural',
    options: {
      paper: 'lined',
      texture: 'cream',
      zhFont: 'LongCang.ttf',
      font: 'ReenieBeanie.ttf',
      ink: 'blue',
      level: 2,
      size: 1.0,
      slant: 0.0,
      pressure: 0,
      letterGap: 1.0,
      wordGap: 1.0,
      slips: 1.5,
      scan: 1.0,
    },
  },
  {
    id: 'notes',
    zh: '随手笔记',
    en: 'Quick Notes',
    subZh: '点阵 · 随拍感',
    subEn: 'Dotted · Snap',
    options: {
      paper: 'dotted',
      texture: 'ivory',
      zhFont: 'ZhiMangXing.ttf',
      font: 'Caveat.ttf',
      ink: 'blueblack',
      level: 4,
      size: 1.0,
      slant: 0.05,
      pressure: 0,
      letterGap: 1.0,
      wordGap: 1.0,
      slips: 1.5,
      scan: 2.0,
    },
  },
  {
    id: 'print',
    zh: '极简打印',
    en: 'Clean Print',
    subZh: '白纸 · 无扫描',
    subEn: 'Plain · Crisp',
    options: {
      paper: 'plain',
      texture: 'white',
      zhFont: 'LongCang.ttf',
      font: 'Kalam.ttf',
      ink: 'black',
      level: 1,
      size: 1.0,
      slant: 0.0,
      pressure: 0,
      letterGap: 1.0,
      wordGap: 1.0,
      slips: 0,
      scan: 0,
    },
  },
];

export const SAMPLE_TEXT_ZH = `# 第三单元 概率论与数理统计作业
姓名：林晨   学号：20260418

# 一、独立事件与条件概率
  (1) 已知 P(A) = 0.4，P(B) = 0.3，且 A 与 B 相互独立，则两事件同时发生的概率为：
  P(AB) = P(A)P(B) = 0.4 x 0.3 = 0.12。
  (2) 至少发生其一的概率为：
  P(A or B) = P(A) + P(B) - P(AB) = 0.4 + 0.3 - 0.12 = 0.58。

# 二、样本均值与置信区间
  设总体方差已知，样本容量 n = 36，样本均值 \\bar{x} = 52.4，样本标准差 s = 6.1。
  检验统计量 t = \\frac{52.4 - 50}{6.1 / 6} = 2.36，对应的双侧 p 值小于 0.05，因此在显著性水平 0.05 下拒绝原假设 H_{0}。

  95% 置信区间为 (50.3, 54.5)，由于 50 不在区间内，结论与假设检验一致。
  当样本量增大到原来的 4 倍时，标准误 \\frac{s}{n} 随之减小，估计精度显著提高。

# 三、线性回归结论
  回归方程为 \\hat{y} = 3.2 + 0.85x，决定系数 R^2 = 0.61。
  每多学习 1 小时，预测分数平均提高约 0.85 分；当 x = 10 时，\\hat{y} = 11.7。
  总和表达式：E[X] = \\sum_{i=1}^{n} x_{i} p_{i} = 1(0.2) + 2(0.5) + 3(0.3) = 2.1。`;

export const SAMPLE_TEXT_EN = `# Problem Set 3: Probability & Statistics
Name: Alex Lin   ID: 20260418

# Question 1
  (a) Given P(A) = 0.4, P(B) = 0.3, and A, B are independent:
  P(AB) = P(A)P(B) = 0.12.
  (b) P(A or B) = 0.4 + 0.3 - 0.12 = 0.58.

# Question 2
  Test H_{0}: mu = 50 vs. H_{1}: mu != 50. Sample: \\bar{x} = 52.4, s = 6.1, n = 36.
  t = \\frac{52.4 - 50}{6.1 / 6} = 2.36, p < 0.05, so we reject H_{0}.
  95% CI: 52.4 +/- 2.03 x 1.02 = (50.3, 54.5). Since 50 is outside the interval, the conclusion matches.

# Question 3
  Regression line: \\hat{y} = 3.2 + 0.85x, R^2 = 0.61.
  Expected value: E[X] = \\sum_{i=1}^{n} x_{i} p_{i} = 1(0.2) + 2(0.5) + 3(0.3) = 2.1.`;

export function inkColorRgb(ink) {
  if (typeof ink === 'string' && /^#[0-9a-fA-F]{6}$/.test(ink)) {
    return [
      parseInt(ink.slice(1, 3), 16),
      parseInt(ink.slice(3, 5), 16),
      parseInt(ink.slice(5, 7), 16),
    ];
  }
  return (INK_MAP[ink] || INK_MAP.blue).rgb;
}
