const en = {
  'app.name': 'LangGraph View',
  'app.tagline': 'Visual runtime debugger',
  'connection.connected': 'Connected',
  'connection.environment': 'Local development',
  'connection.latency': '12 ms',
  'inspector.empty.description':
    'Select a node to inspect its schema, state, and execution details.',
  'inspector.empty.title': 'Nothing selected',
  'inspector.title': 'Inspector',
  'locale.change': 'Switch language',
  'run.start': 'Start run',
  'theme.change': 'Toggle color theme',
  'timeline.empty': 'Run events will appear here.',
  'timeline.title': 'Timeline',
  'toolbar.fit': 'Fit graph to view',
  'toolbar.search': 'Search graph',
  'workspace.checkpoints': 'Checkpoints',
  'workspace.graphs': 'Graphs',
  'workspace.overview': 'Workspace',
  'workspace.runs': 'Runs',
  'workspace.threads': 'Threads',
} as const;

export type MessageKey = keyof typeof en;

const zhCN = {
  'app.name': 'LangGraph View',
  'app.tagline': '可视化运行时调试器',
  'connection.connected': '已连接',
  'connection.environment': '本地开发环境',
  'connection.latency': '12 毫秒',
  'inspector.empty.description': '选择节点以检查其架构、状态和执行详情。',
  'inspector.empty.title': '尚未选择',
  'inspector.title': '检查器',
  'locale.change': '切换语言',
  'run.start': '开始运行',
  'theme.change': '切换颜色主题',
  'timeline.empty': '运行事件将在这里显示。',
  'timeline.title': '时间线',
  'toolbar.fit': '缩放图谱以适应视图',
  'toolbar.search': '搜索图谱',
  'workspace.checkpoints': '检查点',
  'workspace.graphs': '图谱',
  'workspace.overview': '工作区',
  'workspace.runs': '运行',
  'workspace.threads': '线程',
} as const satisfies Record<MessageKey, string>;

export type SupportedLocale = 'en' | 'zh-CN';

export const defaultLocale: SupportedLocale = 'en';

export const catalogs = {
  en,
  'zh-CN': zhCN,
} as const satisfies Record<SupportedLocale, Record<MessageKey, string>>;

export function getMessage(locale: SupportedLocale, key: MessageKey): string {
  return catalogs[locale][key];
}
