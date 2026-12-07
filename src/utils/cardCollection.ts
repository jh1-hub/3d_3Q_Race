import { quizCategories } from '../data/quizData';
import { SpeedClass, SubItemType } from '../game/types';
import { CardCollectionMap, FlatTerm, Rarity, TermData, TermStats } from '../types';

const COLLECTION_STORAGE_KEY = 'hyperion_gp_card_collection_v1';
const TERM_STATS_STORAGE_KEY = 'hyperion_gp_term_stats_v1';

let cachedFlatTerms: FlatTerm[] | null = null;

export function getAllFlatTerms(): FlatTerm[] {
  if (cachedFlatTerms) return cachedFlatTerms;
  const list: FlatTerm[] = [];
  for (const cat of quizCategories) {
    for (const sub of cat.subcategories) {
      for (const term of sub.terms) {
        list.push({
          categoryId: cat.id,
          categoryTitle: cat.title,
          subcategoryId: sub.id,
          subcategoryTitle: sub.title,
          term,
        });
      }
    }
  }
  cachedFlatTerms = list;
  return list;
}

export function loadCardCollection(): CardCollectionMap {
  try {
    const raw = localStorage.getItem(COLLECTION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as CardCollectionMap;
  } catch {
    return {};
  }
}

export function saveCardCollection(collection: CardCollectionMap): void {
  try {
    localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(collection));
  } catch {
    // Ignore storage errors
  }
}

export function loadTermStats(): TermStats {
  try {
    const raw = localStorage.getItem(TERM_STATS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as TermStats;
  } catch {
    return {};
  }
}

export function saveTermStats(stats: TermStats): void {
  try {
    localStorage.setItem(TERM_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}

export function recordTermAnswer(termId: number, isCorrect: boolean): TermStats {
  const stats = loadTermStats();
  const prev = stats[termId] ?? { correct: 0, attempts: 0 };
  stats[termId] = {
    attempts: prev.attempts + 1,
    correct: prev.correct + (isCorrect ? 1 : 0),
  };
  saveTermStats(stats);
  return stats;
}

export function recordCollectedCard(termId: number): {
  collection: CardCollectionMap;
  isNew: boolean;
  count: number;
} {
  const collection = loadCardCollection();
  const now = Date.now();
  const existing = collection[termId];
  if (existing) {
    const nextCount = existing.count + 1;
    collection[termId] = {
      ...existing,
      count: nextCount,
      lastCollectedAt: now,
    };
    saveCardCollection(collection);
    return { collection, isNew: false, count: nextCount };
  }
  collection[termId] = {
    termId,
    count: 1,
    firstCollectedAt: now,
    lastCollectedAt: now,
  };
  saveCardCollection(collection);
  return { collection, isNew: true, count: 1 };
}

export function getUnlockedLoreCount(count: number, maxItems = 3): number {
  if (count <= 0) return 0;
  return Math.min(maxItems, count);
}

export interface CollectionProgressSummary {
  collectedTerms: number;
  totalTerms: number;
  unlockedStages: number;
  totalStages: number;
  progressPercent: number;
}

export function getCollectionProgress(collection: CardCollectionMap): CollectionProgressSummary {
  const allTerms = getAllFlatTerms();
  const totalTerms = allTerms.length;
  let collectedTerms = 0;
  let unlockedStages = 0;
  let totalStages = 0;

  for (const item of allTerms) {
    const maxStages = Math.max(1, item.term.descriptions.length || 3);
    totalStages += maxStages;
    const entry = collection[item.term.id];
    if (entry && entry.count > 0) {
      collectedTerms += 1;
      unlockedStages += getUnlockedLoreCount(entry.count, maxStages);
    }
  }

  const rawPercent = totalStages > 0 ? (unlockedStages / totalStages) * 100 : 0;
  const progressPercent = Math.min(100, Math.round(rawPercent * 10) / 10);

  return {
    collectedTerms,
    totalTerms,
    unlockedStages,
    totalStages,
    progressPercent,
  };
}

export interface GeneratedLaneChoice {
  term: TermData;
  itemKind: SubItemType;
  isCorrect: boolean;
}

export interface GeneratedQuiz {
  targetTerm: FlatTerm;
  questionText: string;
  choices: [GeneratedLaneChoice, GeneratedLaneChoice, GeneratedLaneChoice, GeneratedLaneChoice];
  correctLaneIndex: number;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pairs/groups of terms that are synonymous, parent/child overlapping, or easily both valid
 * for each other's descriptions, so they must NOT appear together as distractors.
 */
const EXCLUDED_DISTRACTOR_GROUPS: number[][] = [
  [139, 140], // LAN <-> 無線 LAN
  [139, 141], // LAN <-> 有線 LAN
  [139, 144], // LAN <-> Wi-Fi
  [140, 144], // 無線 LAN <-> Wi-Fi
  [183, 184], // 迷惑メール <-> スパムメール
  [75, 91], // 主記憶装置 <-> RAM
  [76, 77], // 補助記憶装置 <-> HDD
  [76, 78], // 補助記憶装置 <-> SSD
  [76, 80], // 補助記憶装置 <-> USB メモリ
  [76, 81], // 補助記憶装置 <-> SD メモリカード
  [76, 95], // 補助記憶装置 <-> フラッシュメモリ
  [78, 95], // SSD <-> フラッシュメモリ
  [127, 198], // パッチ <-> セキュリティパッチ
  [197, 198], // アップデート <-> セキュリティパッチ
  [179, 180], // マルウェア <-> コンピュータウイルス
  [18, 20], // オンラインショッピング <-> 電子商取引（EC）
  [11, 12], // 機械学習 <-> 人工知能（AI）
  [43, 44], // ドット <-> 画素
  [135, 146], // 情報通信ネットワーク <-> インターネット
  [199, 200], // 認証 <-> ログイン
];

/**
 * Tight semantic sub-clusters within each lesson/unit (or natural domain family) so wrong choices
 * stay closely related to the question topic (especially units, scales, models, graphs, etc.).
 */
const TERM_AFFINITY_CLUSTERS: number[][] = [
  // Strict unit & scale clusters
  [102, 103, 104, 105, 106], // Time units: ms, μs, ns, ps, fs
  [107, 108, 109, 110, 111], // Storage units: KB, MB, GB, TB, PB
  [98, 99, 107, 108, 109, 110, 111], // Data size / info units: ビット, バイト, KB..PB
  [35, 36, 43, 44, 45, 46], // 1-b typography & density units: フォント, ポイント, ドット, 画素, dpi, ppi
  [45, 46], // Print/display density units: dpi, ppi
  [208, 209, 210, 218, 221], // Data types & measurement scales

  // 1-a: 情報処理の重要性
  [1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12, 13],
  [14, 15, 16, 24],
  [17, 18, 19, 20],
  [21, 22, 23], // VR, AR, MR

  // 1-b: コミュニケーションと情報デザイン
  [26, 27, 28, 29, 30, 31],
  [32, 33, 34, 35, 36], // 可読性, 視認性, 判読性, フォント, ポイント
  [37, 38, 39, 40, 41, 42, 47, 48], // Color & three primary colors
  [37, 38, 39], // 色相, 明度, 彩度
  [47, 48], // 光の三原色, 色の三原色

  // 1-c: 情報モラル
  [49, 50, 51, 52, 55, 56],
  [53, 54, 55],
  [57, 58, 59, 60, 61, 62],
  [61, 62], // オプトイン, オプトアウト
  [63, 64, 65, 66],

  // 2-a: コンピュータシステムの概要
  [67, 68, 69, 70, 71, 72, 73, 74],
  [69, 70, 71, 72, 73], // 五大装置
  [75, 76, 77, 78, 79, 80, 81, 91, 92, 95],
  [77, 78, 79, 80, 81], // Storage devices
  [91, 92, 94, 95], // Semiconductor memories: RAM, ROM, VRAM, フラッシュメモリ
  [85, 86, 87, 88, 89], // Interfaces: RFID, Bluetooth, HDMI, USB
  [82, 83, 84, 93, 94],
  [96, 97, 98, 99, 100, 101],
  [112, 113, 114], // A/D conversion: 標本化, 量子化, 符号化
  [115, 116, 117, 118, 125],
  [119, 120, 126, 127],
  [121, 122, 123, 124], // Software distribution/licensing
  [128, 129, 130, 131, 132, 133, 134], // Files & disk operations

  // 2-b: 情報通信ネットワークの仕組みと構成
  [135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146],
  [137, 138, 143], // Lines/media
  [139, 140, 141, 142, 144, 145], // LAN/WAN/Wi-Fi/AP
  [148, 149, 150, 151, 152, 155, 164], // Addressing & DNS
  [147, 153, 154, 155, 156, 157, 158], // Web & HTML
  [159, 160, 161, 162, 163], // Email architecture

  // 2-c: 情報通信ネットワークの活用
  [165, 166, 175, 176, 177],
  [167, 168, 169, 170],
  [169, 170], // ブラックリスト方式, ホワイトリスト方式
  [171, 172, 173, 174], // Mailing list, TO, CC, BCC

  // 2-d: 情報セキュリティの確保と法規
  [178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189],
  [180, 185, 186, 187, 188, 189], // Specific malware types
  [190, 191, 192, 193], // CIA triad
  [194, 195, 196, 197, 198],
  [199, 200, 201, 202, 203],
  [204, 205, 206], // 暗号化, 復号, 暗号文

  // 3-a: ビジネスと統計
  [207, 208, 209, 210],
  [211, 212, 213, 214, 215, 216, 217],
  [218, 219, 220, 221], // 代表値, 偏差, 分散, 標準偏差
  [222, 223, 224, 225, 226, 227, 228, 229],

  // 3-b: 表・グラフの作成と情報の分析
  [230, 231, 232, 233, 234, 235],

  // 3-c: 問題の発見と解決の方法
  [236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246],
  [247, 248, 249, 250, 251, 252, 253], // Modeling & simulation
  [249, 250, 251, 252], // Model types
  [254, 255, 256, 257, 258, 259, 260, 261, 262],
  [258, 259, 260], // Control structures
];

const TIME_UNIT_NAMES = new Set(['ms', 'μs', 'ns', 'ps', 'fs']);
const STORAGE_UNIT_NAMES = new Set(['KB', 'MB', 'GB', 'TB', 'PB']);
const DENSITY_UNIT_NAMES = new Set(['dpi', 'ppi']);
const STRICT_FAMILY_TAGS = new Set(['unit_time', 'unit_storage', 'unit_density', 'scale_measure']);

const LEXICAL_SUFFIX_FAMILIES = [
  '尺度',
  'グラフ',
  'チャート',
  'モデル',
  '構造',
  '方式',
  '詐欺',
  '調査',
  'ファイル',
  'メール',
  'ウェア',
  '分析',
  '装置',
  'メモリ',
  'ネットワーク',
  'プロトコル',
  '三原色',
  '誤差',
  '性',
  '法',
];

const EXCLUSION_MAP: Map<number, Set<number>> = (() => {
  const map = new Map<number, Set<number>>();
  const addPair = (a: number, b: number) => {
    if (!map.has(a)) map.set(a, new Set());
    if (!map.has(b)) map.set(b, new Set());
    map.get(a)!.add(b);
    map.get(b)!.add(a);
  };
  for (const group of EXCLUDED_DISTRACTOR_GROUPS) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        addPair(group[i], group[j]);
      }
    }
  }
  return map;
})();

const CLUSTER_INDEX_MAP: Map<number, number[]> = (() => {
  const map = new Map<number, number[]>();
  TERM_AFFINITY_CLUSTERS.forEach((cluster, idx) => {
    for (const id of cluster) {
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(idx);
    }
  });
  return map;
})();

function getSemanticFamilyTag(name: string): string | null {
  if (TIME_UNIT_NAMES.has(name) || /^[munpfμ]?s$/i.test(name)) return 'unit_time';
  if (STORAGE_UNIT_NAMES.has(name) || /^[KMGTP]B$/i.test(name)) return 'unit_storage';
  if (DENSITY_UNIT_NAMES.has(name) || /^(dpi|ppi)$/i.test(name)) return 'unit_density';
  if (name.includes('尺度')) return 'scale_measure';
  for (const suffix of LEXICAL_SUFFIX_FAMILIES) {
    if (name.endsWith(suffix)) return `suffix_${suffix}`;
  }
  return null;
}

function isMeasurementAdjacent(name: string): boolean {
  return (
    name.includes('尺度') ||
    name === '量的データ' ||
    name === '質的データ' ||
    name === '代表値' ||
    name === '標準偏差' ||
    name === '分散' ||
    name === '偏差'
  );
}

function scoreDistractorCandidate(target: FlatTerm, cand: FlatTerm): number {
  let score = 0;

  // 1. Strict same-lesson/subcategory guarantee, then same broad category
  const sameSub = cand.subcategoryId === target.subcategoryId;
  const sameCat = cand.categoryId === target.categoryId;
  if (sameSub) {
    score += 1000;
  } else if (sameCat) {
    score += 300;
  }

  const targetTag = getSemanticFamilyTag(target.term.name);
  const candTag = getSemanticFamilyTag(cand.term.name);

  // 2. Exact unit or ○○尺度 family match (highest domain bonus, even across lessons if needed)
  //    Generic lexical suffixes (e.g., メール, 性, 分析, 法) act strictly as intra-unit tie-breakers.
  if (targetTag && candTag && targetTag === candTag) {
    score += STRICT_FAMILY_TAGS.has(targetTag) ? 1200 : 140;
  } else if (target.term.name.includes('尺度') && isMeasurementAdjacent(cand.term.name)) {
    score += 240;
  }

  // 3. Tight semantic cluster affinity (favor smaller, more specific clusters)
  const targetClusters = CLUSTER_INDEX_MAP.get(target.term.id);
  const candClusters = CLUSTER_INDEX_MAP.get(cand.term.id);
  if (targetClusters && candClusters) {
    let bestClusterBonus = 0;
    for (const ci of targetClusters) {
      if (candClusters.includes(ci)) {
        const size = TERM_AFFINITY_CLUSTERS[ci].length;
        const bonus = size <= 4 ? 280 : size <= 7 ? 230 : 165;
        if (bonus > bestClusterBonus) bestClusterBonus = bonus;
      }
    }
    score += bestClusterBonus;
  }

  // 4. Controlled random jitter within the same tier for fresh question variety
  return score + Math.random() * 18;
}

function pickQualityDistractors(target: FlatTerm, allFlat: FlatTerm[]): TermData[] {
  const excludedForTarget = EXCLUSION_MAP.get(target.term.id);

  const validCandidates = allFlat.filter(
    (ft) => ft.term.id !== target.term.id && !excludedForTarget?.has(ft.term.id)
  );

  const ranked = validCandidates
    .map((cand) => ({ cand, score: scoreDistractorCandidate(target, cand) }))
    .sort((a, b) => b.score - a.score);

  const dummies: TermData[] = [];
  const pickedIds = new Set<number>([target.term.id]);

  // Pass 1: pick top-ranked candidates while avoiding mutually excluded synonyms among distractors
  for (const { cand } of ranked) {
    if (pickedIds.has(cand.term.id)) continue;
    const conflictsWithPicked = dummies.some((d) => EXCLUSION_MAP.get(d.id)?.has(cand.term.id));
    if (conflictsWithPicked) continue;
    pickedIds.add(cand.term.id);
    dummies.push(cand.term);
    if (dummies.length === 3) break;
  }

  // Pass 2: if a tiny cluster needed a 3rd candidate, allow non-target-excluded candidates
  if (dummies.length < 3) {
    for (const { cand } of ranked) {
      if (pickedIds.has(cand.term.id)) continue;
      pickedIds.add(cand.term.id);
      dummies.push(cand.term);
      if (dummies.length === 3) break;
    }
  }

  // Defensive fallback in case fewer than 3 non-excluded terms ever existed
  if (dummies.length < 3) {
    for (const cand of shuffleArray(allFlat)) {
      if (pickedIds.has(cand.term.id)) continue;
      pickedIds.add(cand.term.id);
      dummies.push(cand.term);
      if (dummies.length === 3) break;
    }
  }

  return dummies;
}

export function formatQuizQuestion(description: string): string {
  const trimmed = description.trim().replace(/。+$/, '');
  return `「${trimmed}」は、何を説明したもの？`;
}

export function generateQuizChallenge(
  usedTermIds: Set<number>,
  categoryId?: string | null,
  difficulty: SpeedClass = 'normal',
  subcategoryId?: string | null
): GeneratedQuiz {
  const allFlat = getAllFlatTerms();
  const collection = loadCardCollection();
  const termStats = loadTermStats();

  const categoryPool = subcategoryId
    ? allFlat.filter((ft) => ft.subcategoryId === subcategoryId)
    : categoryId
      ? allFlat.filter((ft) => ft.categoryId === categoryId)
      : allFlat;
  const scopedTerms = categoryPool.length >= 4 ? categoryPool : allFlat;

  let pool = scopedTerms.filter((ft) => !usedTermIds.has(ft.term.id));
  if (pool.length === 0) {
    pool = scopedTerms;
  }

  let target: FlatTerm;

  if (difficulty === 'hard') {
    // Hard mode: drill missed/low-accuracy terms across the course pool (stronger priority on full-category),
    // mixed with unanswered terms so both weak spots and fresh terms are covered.
    const weakPool = shuffleArray(
      pool.filter((ft) => {
        const s = termStats[ft.term.id];
        return s && s.attempts > 0 && s.correct / s.attempts < 0.8;
      })
    ).sort((a, b) => {
      const sa = termStats[a.term.id]!;
      const sb = termStats[b.term.id]!;
      const rateA = sa.correct / sa.attempts;
      const rateB = sb.correct / sb.attempts;
      if (Math.abs(rateA - rateB) > 0.001) return rateA - rateB;
      return sb.attempts - sa.attempts;
    });
    const unanswered = pool.filter((ft) => (termStats[ft.term.id]?.attempts ?? 0) === 0);
    const isFullCourse = !categoryId && !subcategoryId;
    const weakPickProb = isFullCourse ? 0.82 : 0.7;

    if (weakPool.length > 0 && (unanswered.length === 0 || Math.random() < weakPickProb)) {
      const weakSlice = weakPool.slice(0, Math.min(6, weakPool.length));
      target = weakSlice[Math.floor(Math.random() * weakSlice.length)];
    } else if (unanswered.length > 0) {
      target = unanswered[Math.floor(Math.random() * unanswered.length)];
    } else {
      const scored = shuffleArray(pool).sort((a, b) => {
        const sa = termStats[a.term.id] ?? { correct: 0, attempts: 1 };
        const sb = termStats[b.term.id] ?? { correct: 0, attempts: 1 };
        const rateA = sa.attempts > 0 ? sa.correct / sa.attempts : 0;
        const rateB = sb.attempts > 0 ? sb.correct / sb.attempts : 0;
        if (Math.abs(rateA - rateB) > 0.001) return rateA - rateB;
        return sa.attempts - sb.attempts;
      });
      const weakSlice = scored.slice(0, Math.min(5, scored.length));
      target = weakSlice[Math.floor(Math.random() * weakSlice.length)];
    }
  } else {
    // Normal mode: prioritize uncollected (~65%) or partially unlocked < 3 clears (~25%)
    const uncollectedPool = pool.filter((ft) => !collection[ft.term.id]);
    const partialPool = pool.filter((ft) => {
      const entry = collection[ft.term.id];
      return entry && entry.count < 3;
    });

    const roll = Math.random();
    let pickPool = pool;
    if (uncollectedPool.length > 0 && roll < 0.65) {
      pickPool = uncollectedPool;
    } else if (partialPool.length > 0 && roll < 0.9) {
      pickPool = partialPool;
    } else if (uncollectedPool.length > 0) {
      pickPool = uncollectedPool;
    }
    target = pickPool[Math.floor(Math.random() * pickPool.length)];
  }

  const descList = target.term.descriptions;
  const rawDesc = descList[Math.floor(Math.random() * descList.length)] ?? target.term.name;

  const dummies = pickQualityDistractors(target, allFlat);

  // Assign 4 items across the 4 lanes from our 9 flashy items
  const specialPool: SubItemType[] = shuffleArray([
    'laser',
    'spread_missile',
    'leader_bomb',
    'mine',
    'glow_boost',
    'hover_glide',
    'shield',
    'emp',
  ]);
  const laneItemsPool: SubItemType[] = shuffleArray([
    Math.random() < 0.55 ? 'boost' : specialPool[3],
    specialPool[0],
    specialPool[1],
    specialPool[2],
  ]);

  const termsShuffled = shuffleArray([
    { term: target.term, isCorrect: true },
    { term: dummies[0], isCorrect: false },
    { term: dummies[1], isCorrect: false },
    { term: dummies[2], isCorrect: false },
  ]);

  const choices = termsShuffled.map((entry, idx) => ({
    term: entry.term,
    itemKind: laneItemsPool[idx],
    isCorrect: entry.isCorrect,
  })) as [GeneratedLaneChoice, GeneratedLaneChoice, GeneratedLaneChoice, GeneratedLaneChoice];

  const correctLaneIndex = choices.findIndex((c) => c.isCorrect);

  return {
    targetTerm: target,
    questionText: formatQuizQuestion(rawDesc),
    choices,
    correctLaneIndex,
  };
}

export const RARITY_META: Record<
  Rarity,
  { label: string; colorClass: string; borderClass: string; bgClass: string; hex: string }
> = {
  C: {
    label: 'COMMON',
    colorClass: 'text-slate-300',
    borderClass: 'border-slate-500/40',
    bgClass: 'bg-slate-800/70',
    hex: '#94A3B8',
  },
  R: {
    label: 'RARE',
    colorClass: 'text-cyan-300',
    borderClass: 'border-cyan-400/50',
    bgClass: 'bg-cyan-950/50',
    hex: '#22D3EE',
  },
  SR: {
    label: 'SUPER RARE',
    colorClass: 'text-purple-300',
    borderClass: 'border-purple-400/55',
    bgClass: 'bg-purple-950/45',
    hex: '#C084FC',
  },
  UR: {
    label: 'ULTRA RARE',
    colorClass: 'text-amber-300',
    borderClass: 'border-amber-400/65',
    bgClass: 'bg-amber-950/40',
    hex: '#FBBF24',
  },
};
