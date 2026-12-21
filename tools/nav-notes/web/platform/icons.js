import { families } from './fa-index.js';
import { safeUrl } from '../features/navigation/links.js';

export const TONES = ['blue', 'green', 'purple', 'amber', 'pink', 'cyan'];
export const SWATCH_HEX = {
  blue: '#2563eb',
  green: '#059669',
  purple: '#7c3aed',
  amber: '#d97706',
  pink: '#db2777',
  cyan: '#0891b2',
};
const frequent = [
  { id: 'globe', kw: 'globe web 网站 网页 公网' },
  { id: 'server', kw: 'server 主机 服务器 vps' },
  { id: 'cloud', kw: 'cloud 云 网盘 服务' },
  { id: 'database', kw: 'database db 数据库 sql redis' },
  { id: 'terminal', kw: 'terminal ssh 终端 命令行' },
  { id: 'code', kw: 'code 代码 开发 git github' },
  { id: 'microchip', kw: 'microchip gpu 芯片 硬件 显卡' },
  { id: 'brain', kw: 'brain ai 模型 llm 人工智能' },
  { id: 'robot', kw: 'robot bot 机器人 ai 对话' },
  { id: 'rocket', kw: 'rocket 火箭 启动 加速 部署' },
  { id: 'bolt', kw: 'bolt 闪电 效率 快捷' },
  { id: 'compass', kw: 'compass 指南针 导航 星图' },
  { id: 'layer-group', kw: 'layer 架构 平台 容器' },
  { id: 'cube', kw: 'cube docker 容器 工具' },
  { id: 'cubes', kw: 'cubes 集群 微服务' },
  { id: 'boxes-stacked', kw: 'boxes 资源 仓库 归档' },
  { id: 'hard-drive', kw: 'drive nas 硬盘 存储 磁盘' },
  { id: 'network-wired', kw: 'network lan 内网 路由 拓扑' },
  { id: 'wifi', kw: 'wifi 无线 网络 路由' },
  { id: 'satellite-dish', kw: 'satellite 信号 雷达 代理' },
  { id: 'shield-halved', kw: 'shield 安全 密码 防火墙' },
  { id: 'key', kw: 'key 密钥 token 凭据' },
  { id: 'lock', kw: 'lock 加密 隐私 锁' },
  { id: 'download', kw: 'download 下载 bt pt' },
  { id: 'upload', kw: 'upload 上传 同步 备份' },
  { id: 'folder-open', kw: 'folder 目录 文件 归档' },
  { id: 'file-code', kw: 'file 脚本 配置 文档' },
  { id: 'book', kw: 'book 书 文档 笔记 wiki' },
  { id: 'bookmark', kw: 'bookmark 书签 收藏' },
  { id: 'star', kw: 'star 收藏 常用 星标' },
  { id: 'fire', kw: 'fire 热门 常用 主力' },
  { id: 'wand-magic-sparkles', kw: 'magic comfyui 绘画 生成 ai' },
  { id: 'chart-line', kw: 'chart 股票 行情 监控 指标' },
  { id: 'chart-pie', kw: 'pie 报表 资产 财务' },
  { id: 'coins', kw: 'coins 金融 基金 理财' },
  { id: 'wallet', kw: 'wallet 钱包 账单 续费' },
  { id: 'film', kw: 'film 视频 影视 影音' },
  { id: 'music', kw: 'music 音乐 音频 播客' },
  { id: 'image', kw: 'image 图片 相册 图像' },
  { id: 'camera', kw: 'camera 摄影 截图 监控' },
  { id: 'gamepad', kw: 'gamepad 游戏 娱乐 掌机' },
  { id: 'house', kw: 'house 家庭 内网 homelab' },
  { id: 'building', kw: 'building 公司 办公 生产' },
  { id: 'wrench', kw: 'wrench 运维 调试 工具' },
  { id: 'gear', kw: 'gear 设置 后台 管理 控制台' },
  { id: 'sliders', kw: 'sliders 参数 面板 控制' },
  { id: 'paper-plane', kw: 'plane 传输 邮件 消息 推送' },
  { id: 'link', kw: 'link 链接 入口 跳转' },
];
// Preserve the original solid IDs and stable automatic choices across upgrades.
const keywords = new Map(frequent.map(({id,kw}) => [id,kw]));
export const FA_ICONS = Object.entries(families).flatMap(([family,entries]) =>
  entries.map(entry => {
    const name = entry.split(' ')[0];
    const id = family === 'solid' ? name : family + ':' + name;
    return {id,name,family,kw:entry + ' ' + (keywords.get(name) || '')};
  }));
const byId = new Map(FA_ICONS.map(icon => [icon.id,icon]));
export const FA_ICON_SET = new Set(byId.keys());
export function faMarkup(id) {
  const {family,name} = byId.get(id) || byId.get('globe');
  return `<i class="fa-${family} fa-${name}" aria-hidden="true"></i>`;
}
export const frequentIcons = frequent.map(icon => byId.get(icon.id)).filter(Boolean);

function hashSeed(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function hashFaIcon(seed) {
  return frequent[hashSeed(seed) % frequent.length].id;
}

export function resolveIconMeta(link, resolvedUrl) {
  let hostSeed = '';
  try {
    hostSeed = new URL(resolvedUrl || link.defaultUrl || '').hostname;
  } catch (_) {}
  const seed = hostSeed || link.title || link.id || 'site';
  const faIcon = link.icon && FA_ICON_SET.has(link.icon) ? link.icon : hashFaIcon(seed);
  const mode = link.iconMode === 'icon' ? 'icon' : 'auto';
  const favicons = [];
  if (mode === 'auto' && navigator.onLine !== false) {
    const seen = new Set();
    const push = (u) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        favicons.push(u);
      }
    };
    push(safeUrl(link.faviconUrl));
    for (const candidate of [resolvedUrl, link.defaultUrl]) {
      const clean = safeUrl(candidate);
      if (!clean) continue;
      try {
        push(new URL('/favicon.ico', clean).href);
      } catch (_) {}
    }
  }
  return { mode, faIcon, favicons };
}

export function hydrateFavicons(root) {
  if (!root) return;
  root.querySelectorAll('.u-ico[data-favicons]').forEach((box) => {
    let list = [];
    try {
      list = JSON.parse(box.dataset.favicons || '[]');
    } catch (_) {}
    if (!list.length) return;
    let idx = 0;
    const tryNext = () => {
      if (idx >= list.length || !box.isConnected) return;
      const src = list[idx++];
      const img = document.createElement('img');
      img.className = 'u-favicon';
      img.alt = '';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (!box.isConnected) return;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          box.querySelectorAll('.u-favicon').forEach((n) => n.remove());
          box.appendChild(img);
          box.classList.add('has-favicon');
        } else {
          tryNext();
        }
      };
      img.onerror = tryNext;
      img.src = src;
    };
    tryNext();
  });
}
