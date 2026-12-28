/**
 * Collectible Nebula Gel catalog, deterministic Daily Limited generator,
 * Hidden Easter Egg variant, achievements, rank titles, and share copy generator.
 */

export type GelRarity = 'common' | 'rare' | 'legendary' | 'daily' | 'hidden';

export interface GelPalette {
  core: string;
  mid: string;
  edge: string;
  subsurface: string;
  caustic: string;
  specular: string;
  fleck: string;
  accentText: string;
}

export interface GelVariant {
  id: string;
  name: string;
  subtitle: string;
  rarity: GelRarity;
  unlockScoreHint?: number;
  palette: GelPalette;
}

export const BASE_GEL_CATALOG: GelVariant[] = [
  {
    id: 'glacial-cobalt',
    name: '冰川蓝珀',
    subtitle: '清透冷蓝凝胶',
    rarity: 'common',
    palette: {
      core: '#78A6FF',
      mid: '#3B6EF6',
      edge: '#1B3A99',
      subsurface: '#C8DCFF',
      caustic: 'rgba(59, 110, 246, 0.24)',
      specular: 'rgba(255, 255, 255, 0.92)',
      fleck: '#E5F0FF',
      accentText: '#2653D4',
    },
  },
  {
    id: 'white-peach',
    name: '白桃凝露',
    subtitle: '柔雾水蜜桃冻',
    rarity: 'common',
    unlockScoreHint: 360,
    palette: {
      core: '#FFB8B0',
      mid: '#EE7E7C',
      edge: '#A94652',
      subsurface: '#FFE3DD',
      caustic: 'rgba(238, 126, 124, 0.24)',
      specular: 'rgba(255, 252, 250, 0.92)',
      fleck: '#FFF0EC',
      accentText: '#C2535A',
    },
  },
  {
    id: 'sea-salt-soda',
    name: '海盐苏打',
    subtitle: '微气泡冰透蓝绿',
    rarity: 'common',
    unlockScoreHint: 680,
    palette: {
      core: '#8BE1E5',
      mid: '#34A8B8',
      edge: '#186275',
      subsurface: '#D8F8FA',
      caustic: 'rgba(52, 168, 184, 0.24)',
      specular: 'rgba(255, 255, 255, 0.94)',
      fleck: '#ECFEFF',
      accentText: '#1F7D8C',
    },
  },
  {
    id: 'morning-sage',
    name: '晨雾鼠尾草',
    subtitle: '玉质柔光青翠',
    rarity: 'rare',
    unlockScoreHint: 1050,
    palette: {
      core: '#9BD9B9',
      mid: '#4C9E7D',
      edge: '#215B48',
      subsurface: '#DFF7EA',
      caustic: 'rgba(76, 158, 125, 0.23)',
      specular: 'rgba(255, 255, 255, 0.90)',
      fleck: '#EFFBF4',
      accentText: '#2F7D5F',
    },
  },
  {
    id: 'rose-nebula',
    name: '玫瑰星云',
    subtitle: '深空蔷薇星尘',
    rarity: 'rare',
    unlockScoreHint: 1450,
    palette: {
      core: '#D8A2F7',
      mid: '#9B5BD6',
      edge: '#4F2487',
      subsurface: '#F2E0FF',
      caustic: 'rgba(155, 91, 214, 0.24)',
      specular: 'rgba(255, 252, 255, 0.92)',
      fleck: '#F8ECFF',
      accentText: '#763AB0',
    },
  },
  {
    id: 'liquid-amber',
    name: '琥珀流金',
    subtitle: '金属质感液态香槟金',
    rarity: 'legendary',
    unlockScoreHint: 1950,
    palette: {
      core: '#F8E3A8',
      mid: '#CFA043',
      edge: '#7A5111',
      subsurface: '#FFF6D8',
      caustic: 'rgba(207, 160, 67, 0.28)',
      specular: 'rgba(255, 253, 240, 0.96)',
      fleck: '#FFF4C4',
      accentText: '#9C6D16',
    },
  },
  {
    id: 'moonlight-opal',
    name: '月光欧泊',
    subtitle: '虹彩冷银珍珠母',
    rarity: 'legendary',
    unlockScoreHint: 2500,
    palette: {
      core: '#E2E9F7',
      mid: '#8C9EBF',
      edge: '#455473',
      subsurface: '#FFFFFF',
      caustic: 'rgba(140, 158, 191, 0.26)',
      specular: 'rgba(255, 255, 255, 0.98)',
      fleck: '#DCEBFF',
      accentText: '#495D82',
    },
  },
];

const DAILY_POOL: Array<{ name: string; subtitle: string; palette: GelPalette }> = [
  {
    name: '初雪霜蓝',
    subtitle: '冬日冰晶折射',
    palette: {
      core: '#C4E0FF',
      mid: '#6799DB',
      edge: '#2F5591',
      subsurface: '#EEF6FF',
      caustic: 'rgba(103, 153, 219, 0.25)',
      specular: 'rgba(255, 255, 255, 0.96)',
      fleck: '#F5FAFF',
      accentText: '#3A6BB0',
    },
  },
  {
    name: '暮光琥珀',
    subtitle: '晚霞熔金柔光',
    palette: {
      core: '#F7C89E',
      mid: '#D17A4B',
      edge: '#7B3C20',
      subsurface: '#FFEAD6',
      caustic: 'rgba(209, 122, 75, 0.26)',
      specular: 'rgba(255, 250, 242, 0.94)',
      fleck: '#FFF1E0',
      accentText: '#A8562C',
    },
  },
  {
    name: '极光松石',
    subtitle: '北境青蓝光晕',
    palette: {
      core: '#8EF0DA',
      mid: '#2E9E90',
      edge: '#135754',
      subsurface: '#DDFCF4',
      caustic: 'rgba(46, 158, 144, 0.25)',
      specular: 'rgba(255, 255, 255, 0.95)',
      fleck: '#E8FFF9',
      accentText: '#1F7A70',
    },
  },
  {
    name: '山茶绯露',
    subtitle: '冷调山茶胭脂',
    palette: {
      core: '#F5B5CA',
      mid: '#C96285',
      edge: '#732945',
      subsurface: '#FFE4EE',
      caustic: 'rgba(201, 98, 133, 0.25)',
      specular: 'rgba(255, 250, 252, 0.94)',
      fleck: '#FFF0F5',
      accentText: '#9E4062',
    },
  },
  {
    name: '曜石银潮',
    subtitle: '钛灰镜面星辉',
    palette: {
      core: '#CFD6E3',
      mid: '#6D778A',
      edge: '#29303D',
      subsurface: '#F0F3F8',
      caustic: 'rgba(109, 119, 138, 0.25)',
      specular: 'rgba(255, 255, 255, 0.97)',
      fleck: '#E6ECF5',
      accentText: '#444D5E',
    },
  },
];

export const HIDDEN_GEL: GelVariant = {
  id: 'hidden-absolute-zero',
  name: '绝对零度·镜面星髓',
  subtitle: '极稀隐藏彩蛋款',
  rarity: 'hidden',
  palette: {
    core: '#F4F8FF',
    mid: '#9FB8F5',
    edge: '#2C3D7A',
    subsurface: '#FFFFFF',
    caustic: 'rgba(147, 179, 255, 0.34)',
    specular: 'rgba(255, 255, 255, 1)',
    fleck: '#FFF2B8',
    accentText: '#2A4396',
  },
};

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyGel(dateKey: string = getTodayKey()): GelVariant {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const pick = DAILY_POOL[hash % DAILY_POOL.length];
  return {
    id: `daily-${dateKey}`,
    name: `${pick.name}`,
    subtitle: `${dateKey.slice(5)} 今日限定 · 错过不再有`,
    rarity: 'daily',
    palette: pick.palette,
  };
}

export function getAllVisibleCatalog(dateKey: string = getTodayKey()): GelVariant[] {
  return [...BASE_GEL_CATALOG, getDailyGel(dateKey)];
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-stretch', name: '初试拉丝', desc: '首次拉开星云凝胶' },
  { id: 'combo-10', name: '手感滚烫', desc: '单局达成 10 连击进入狂热' },
  { id: 'combo-20', name: '不断丝大师', desc: '单局达成 20 连击' },
  { id: 'chain-burst', name: '星核连锁', desc: '触发一次星核连锁爆破' },
  { id: 'greed-win', name: '稳赚翻倍', desc: '贪心翻倍并成功守住连击' },
  { id: 'score-1500', name: '解压达人', desc: '单局得分突破 1,500' },
  { id: 'full-release', name: '满格释放', desc: '单局压力释放度达到 100%' },
  { id: 'collector-5', name: '图鉴猎手', desc: '累计收集 5 款星云凝胶' },
];

export interface RankTier {
  minScore: number;
  title: string;
  quips: string;
}

const RANK_TIERS: RankTier[] = [
  { minScore: 3600, title: '星云流体力学之神', quips: '这手速物理引擎都快拉不住了' },
  { minScore: 2600, title: '指尖引力掌控者', quips: '顺滑到像把烦恼整块撕碎' },
  { minScore: 1800, title: '丝滑首席解压官', quips: '手稳心狠，连击丝滑不断' },
  { minScore: 1100, title: '柔韧星云捏捏师', quips: '手感已热，离封神只差一点火候' },
  { minScore: 550, title: '慢热摸鱼艺术家', quips: '主打一个优雅慢拉，不急不躁' },
  { minScore: 0, title: '佛系轻触体验家', quips: '轻轻揉了一把，下次大力拽开试试' },
];

export function getRankTitle(score: number): RankTier {
  for (const tier of RANK_TIERS) {
    if (score >= tier.minScore) return tier;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

export interface ShareCopyInput {
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  maxCombo: number;
  releasePercent: number;
  title: string;
  collectedCount: number;
  totalCount: number;
  foundHidden: boolean;
  dailyGelName: string;
  unlockedDaily: boolean;
  challengeTarget?: number | null;
}

export function buildShareCopy(input: ShareCopyInput): string {
  const scoreStr = input.score.toLocaleString('zh-CN');
  let hook = '';

  if (input.foundHidden) {
    hook = `竟然拽出了 0.5% 隐藏彩蛋「绝对零度·镜面星髓」，30秒拉出 ${scoreStr} 分！`;
  } else if (input.challengeTarget && input.score > input.challengeTarget) {
    const diff = input.score - input.challengeTarget;
    hook = `30秒拉出 ${scoreStr} 分，直接反超你 ${diff} 分！最高 ${input.maxCombo} 连击，服不服？`;
  } else if (input.releasePercent >= 90 && input.releasePercent < 100) {
    const remain = 100 - input.releasePercent;
    hook = `就差 ${remain}% 满格解压！我单手拉出 ${scoreStr} 分（${input.maxCombo} 连击），你手比我稳？`;
  } else if (!input.isNewRecord && input.bestScore > input.score) {
    const gap = input.bestScore - input.score;
    hook = `差 ${gap} 分破自己纪录！刚在 30 秒拉出 ${scoreStr} 分（解压度 ${input.releasePercent}%），敢接招吗？`;
  } else if (input.unlockedDaily) {
    hook = `拿下今日限定「${input.dailyGelName}」！30秒拉出 ${scoreStr} 分、${input.maxCombo} 连击，图鉴 ${input.collectedCount}/${input.totalCount}！`;
  } else {
    hook = `30秒单手拉出 ${scoreStr} 分，拿下「${input.title}」称号（解压度 ${input.releasePercent}%，最高 ${input.maxCombo} 连击），不服来破我的纪录！`;
  }

  // Zero dead links: clean Douyin XiaoZhan entry guide
  return `${hook} 在抖音小站打开「星云捏捏」，直接对着 ${scoreStr} 分打！`;
}
