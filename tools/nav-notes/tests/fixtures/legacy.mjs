import { randomUUID as genId } from 'node:crypto';

export function defaultData() {
  const now = Date.now();
  return {
    schema: 1,
    envs: [
      { id: 'public', name: '公网', color: 'blue' },
      { id: 'lan', name: '内网', color: 'green' },
      { id: 'test', name: '测试', color: 'amber' }
    ],
    defaultEnv: 'public',
    links: [
      {
        id: genId(),
        title: 'BookStark 云市场',
        group: '自托管',
        icon: 'book-open',
        iconMode: 'auto',
        faviconUrl: '',
        color: 'blue',
        defaultUrl: 'https://cloud.vs2010wy.top',
        envUrls: { public: 'https://cloud.vs2010wy.top', lan: 'http://192.168.10.10:8089' }
      },
      {
        id: genId(),
        title: 'ComfyUI 出图台',
        group: 'AI / 模型',
        icon: 'wand-magic-sparkles',
        iconMode: 'auto',
        faviconUrl: '',
        color: 'purple',
        defaultUrl: 'http://192.168.10.25:8188',
        envUrls: { public: 'https://comfy.example.com', lan: 'http://192.168.10.25:8188', test: 'http://100.64.0.25:8188' }
      },
      {
        id: genId(),
        title: 'OpenWebUI',
        group: 'AI / 模型',
        icon: 'robot',
        iconMode: 'auto',
        faviconUrl: '',
        color: 'green',
        defaultUrl: 'http://192.168.10.25:3000',
        envUrls: { lan: 'http://192.168.10.25:3000', public: 'https://ai.example.com' }
      },
      {
        id: genId(),
        title: 'GitHub',
        group: '常用',
        icon: '',
        iconMode: 'auto',
        faviconUrl: '',
        color: 'cyan',
        defaultUrl: 'https://github.com',
        envUrls: {}
      },
      {
        id: genId(),
        title: 'HF-Mirror 模型站',
        group: 'AI / 模型',
        icon: '',
        iconMode: 'auto',
        faviconUrl: '',
        color: 'pink',
        defaultUrl: 'https://hf-mirror.com',
        envUrls: {}
      }
    ],
    notes: [
      {
        id: genId(),
        content: '#服务器 #VPS 香港主站（示例，可直接编辑或删除）\n4C/8G/120G，跑 BookStark 与代理服务，数据目录在 /root/bookstark\nssh root@cloud.vs2010wy.top',
        pinned: true,
        archived: false,
        createdAt: now - 3600000 * 6,
        updatedAt: now - 3600000 * 6
      },
      {
        id: genId(),
        content: '#模型 #4090主机 本地大模型与 ComfyUI 权重目录（示例）\nQwen2.5-Coder-32B (19.8G)、Flux.1-Dev 均存放在 NVMe 数据盘：\n/data/models/llm/qwen2.5-coder-32b/',
        pinned: true,
        archived: false,
        createdAt: now - 3600000 * 4,
        updatedAt: now - 3600000 * 4
      },
      {
        id: genId(),
        content: '#定时任务 #备份 每日凌晨 3 点自动备份数据库到 NAS\n0 3 * * * /root/scripts/backup_bookstark.sh',
        pinned: false,
        archived: false,
        createdAt: now - 3600000 * 2,
        updatedAt: now - 3600000 * 2
      },
      {
        id: genId(),
        content: '#下载 #临时 常用系统镜像与离线包归档位置\n\\\\192.168.10.10\\downloads\\iso-and-tools',
        pinned: false,
        archived: false,
        createdAt: now - 600000,
        updatedAt: now - 600000
      }
    ]
  };
}
