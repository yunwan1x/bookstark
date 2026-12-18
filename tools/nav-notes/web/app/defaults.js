import { genId } from '../ui/dom.js';

const examples = [
  ['GitHub', 'github.com', '开发'],
  ['Figma', 'figma.com', '设计'],
  ['Docker', 'www.docker.com', '开发'],
  ['Notion', 'www.notion.so', '常用'],
  ['Linear', 'linear.app', '开发'],
  ['YouTube', 'www.youtube.com', '常用'],
  ['Slack', 'slack.com', '常用'],
  ['Vercel', 'vercel.com', '开发'],
  ['Chrome', 'www.google.com/chrome/', '常用'],
];

export function defaultData() {
  const now = Date.now();
  return {
    schema: 1,
    envs: [
      { id: 'public', name: '公网', color: 'blue' },
      { id: 'lan', name: '内网', color: 'green' },
      { id: 'test', name: '测试', color: 'amber' },
    ],
    defaultEnv: 'public',
    links: examples.map(([title, host, group]) => ({
      id: genId(),
      title,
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
        id: genId(),
        content,
        pinned: false,
        archived: false,
        createdAt: now - i,
        updatedAt: now - i,
      }),
    ),
  };
}
