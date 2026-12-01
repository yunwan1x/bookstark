"use strict";

const builtInSounds = {
  rain: { name: "雨声", category: "雨和水", file: "rain", scale: 0.82 },
  roof: { name: "屋顶雨", category: "雨和水", file: "rain", filter: 1750, scale: 0.9 },
  thunder: { name: "远雷", category: "雨和水", file: "thunder", scale: 0.58 },
  waves: { name: "海浪", category: "雨和水", file: "waves", scale: 0.71 },
  stream: { name: "溪流", category: "雨和水", file: "stream", scale: 0.68 },
  wind: { name: "夜风", category: "户外", file: "wind", scale: 0.8 },
  fire: { name: "篝火", category: "户外", file: "fire", scale: 0.75 },
  crickets: { name: "夏夜虫鸣", category: "户外", file: "crickets", scale: 0.52 },
  birds: { name: "林间鸟鸣", category: "户外", file: "birds", scale: 0.5 },
  fan: { name: "风扇", category: "室内和旅途", scale: 0.48 },
  train: { name: "夜班火车", category: "室内和旅途", file: "train", scale: 1, prelooped: true },
  white: { name: "白噪声", category: "噪声与乐音", scale: 0.35 },
  pink: { name: "粉噪声", category: "噪声与乐音", scale: 0.46 },
  brown: { name: "棕噪声", category: "噪声与乐音", scale: 0.53 },
  piano: { name: "轻钢琴", category: "噪声与乐音", scale: 0.7 },
  ear: { name: "轻刷采耳", category: "ASMR", file: "ear", scale: 0.8, equalPowerLoop: true }
};

const scenePresets = [
  { name: "窗边小雨", art: "rain", description: "细雨落在窗外，叠一层轻柔的底声。", sounds: { rain: 60, brown: 15, piano: 10 } },
  { name: "雷雨夜", art: "rain", description: "屋顶上一直有雨，远处偶尔传来低低的雷声。", sounds: { roof: 55, thunder: 8, brown: 12 } },
  { name: "夜海", art: "waves", description: "浪声平缓起落，夹着一点海风。", sounds: { waves: 55, wind: 14 } },
  { name: "林间溪流", art: "stream", description: "水流绕过石头，远处有细碎的鸟鸣。", sounds: { stream: 48, birds: 13 } },
  { name: "炉边", art: "fire", description: "木柴轻响，屋外的风渐渐远去。", sounds: { fire: 48, wind: 11 } },
  { name: "轻柔采耳", art: "asmr", description: "细细的刷声，从一侧缓缓移到另一侧。", sounds: { ear: 48 } },
  { name: "夜班火车", art: "noise", description: "轮轨咔嗒作响，车厢低低地滚动。", sounds: { train: 70 } },
  { name: "棕噪声", art: "noise", description: "均匀、低沉的背景声。", sounds: { brown: 55 } }
];

const soundCredits = [
  ["雨声／屋顶雨（同一录音的滤波变体）", "rain ambience", "alex36917", "https://freesound.org/s/524605/", "CC BY 4.0"],
  ["远雷", "Infinite Storm.wav", "digifishmusic（改编自 Freesound #16707）", "https://freesound.org/s/41739/", "CC BY 4.0"],
  ["海浪", "oceanwavescrushing.wav", "Luftrum", "https://freesound.org/s/48412/", "CC BY 4.0"],
  ["溪流", "Stream", "gluckose", "https://freesound.org/s/333987/", "CC0 1.0"],
  ["夜风", "Wind", "felix.blume", "https://freesound.org/s/217506/", "CC0 1.0"],
  ["篝火", "Fireplace", "ezwa", "https://soundbible.com/1543-Fireplace.html", "公有领域"],
  ["夏夜虫鸣", "Crickets Chirping At Night", "Lisa Redfern", "https://soundbible.com/2083-Crickets-Chirping-At-Night.html", "公有领域"],
  ["林间鸟鸣", "Birds", "kvgarlic", "https://freesound.org/s/156826/", "CC0 1.0"],
  ["夜班火车 · 车厢声（截取、滤波和混音）", "Train interior ambiance", "Vlatko Blažek（Varaždin, Croatia，vlatkoblazek@gmail.com）", "https://freesound.org/s/322883/", "CC BY 4.0"],
  ["夜班火车 · 轮轨声", "Train Track Joints Slow (Loop)", "KayleRustone", "https://freesound.org/s/474977/", "CC0 1.0"],
  ["轻刷采耳", "ASMR cleaning ear.mp3", "Elias79", "https://freesound.org/s/690078/", "CC0 1.0"]
];

const motionCredits = [
  ["雨夜动图", "Raindrops Flowing on Glass", "Phil Desforges", "https://www.pexels.com/video/15161525/", "Pexels 许可"],
  ["夜海动图", "Waves During Daytime", "Pexels", "https://www.pexels.com/video/854841/", "CC0 1.0"],
  ["溪流动图", "Forest Creek Flowing over Rocks", "Victor Rogov", "https://www.pexels.com/video/6754975/", "Pexels 许可"],
  ["篝火动图", "Close Up of Burning Firewood", "Paul Antonescu", "https://www.pexels.com/video/6755352/", "Pexels 许可"],
  ["采耳动效", "Close-up of Feathers", "Artem Podrez", "https://www.pexels.com/video/7234910/", "Pexels 许可"]
];
