import { genId } from '../ui/dom.js';

const networks = [
  { id: 'public', name: '公网', color: 'blue' },
  { id: 'lan', name: '内网', color: 'green' },
];

// A previous version allowed deleting and recreating a network under a new ID.
// Keep those IDs and any other records so old addresses survive exports and edits.
export function ensureNetworks(record) {
  const fixed = networks.map((network) => {
    const existing = record.envs.find((env) => env.name === network.name);
    if (existing) return { ...network, id: existing.id };
    const taken = record.envs.some((env) => env.id === network.id);
    const added = { ...network, id: taken ? genId() : network.id };
    record.envs.push(added);
    return added;
  });
  return [...fixed,...record.envs.filter(env => !fixed.some(f => f.id === env.id))];
}

const examples = [
  ['GitHub', 'github.com', '开发', '查看项目代码、合并请求和版本记录'],
  ['Figma', 'figma.com', '设计', '整理手机和桌面端的设计稿，跟进评审反馈'],
  ['Docker Hub', 'hub.docker.com', '开发', '查找镜像和版本标签，核对服务器架构'],
  ['Notion 笔记', 'www.notion.so', '常用', '随手记下灵感，周日整理成下周计划'],
  ['YouTube', 'www.youtube.com', '常用', '收藏前端开发和 3D 渲染教程'],
  ['Vercel', 'vercel.com', '开发', '上线前预览网站在不同设备上的效果'],
  ['Stack Overflow', 'stackoverflow.com', '开发', '按报错信息查找解决办法，注意依赖版本'],
  ['Slack', 'slack.com', '常用', '查看团队消息和项目进展'],
  ['Cloudflare 控制台', 'dash.cloudflare.com', '开发', '管理域名、解析记录和站点缓存'],
  ['CodePen 创意实验室', 'codepen.io', '开发', '收藏有趣的网页交互和动画效果'],
  ['Linear', 'linear.app', '常用', '安排本周任务和发布计划'],
  ['Chrome', 'www.google.com/chrome/', '常用', '下载浏览器，测试网页兼容性'],
];

export function defaultData() {
  const now = Date.now();
  return {
    schema: 1,
    envs: networks.map((env) => ({ ...env })),
    defaultEnv: 'public',
    links: examples.map(([title, host, group, description]) => ({
      id: genId(),
      title,
      description,
      group,
      defaultUrl: 'https://' + host,
      iconMode: 'auto',
      icon: '',
      faviconUrl: '',
      color: 'blue',
      envUrls: {},
    })),
    notes: ['#服务器 查看日志\ndocker logs -f web', '#今天\n- [ ] 整理书签\n- [ ] 同步笔记'].map(
      (content, i) => ({
        // Sample notes can be edited before the first data save. Keep draft keys stable.
        id: 'sample-note-' + i,
        content,
        pinned: false,
        archived: false,
        createdAt: now - i,
        updatedAt: now - i,
      }),
    ),
  };
}
