const en = {
  'app.name': 'LangGraph View',
  'app.tagline': 'Visual runtime debugger',
  'connection.add': 'Add connection',
  'connection.apiKey': 'API key (optional)',
  'connection.cancel': 'Cancel',
  'connection.connected': 'Connected',
  'connection.connecting': 'Connecting…',
  'connection.description': 'Connect through the secure local gateway.',
  'connection.environment': 'Local development',
  'connection.error.CONNECTION_INPUT_INVALID': 'Check the connection details.',
  'connection.error.CONNECTION_TARGET_REJECTED': 'This target is blocked by security policy.',
  'connection.error.UPSTREAM_CONTRACT_INVALID': 'The server returned an incompatible response.',
  'connection.error.UPSTREAM_UNREACHABLE': 'The server could not be reached.',
  'connection.kind': 'Environment',
  'connection.kind.docker': 'Docker',
  'connection.kind.local': 'Local',
  'connection.kind.remote': 'Remote',
  'connection.latency': '12 ms',
  'connection.name': 'Name',
  'connection.save': 'Connect',
  'connection.success': 'Connection verified',
  'connection.title': 'New LangGraph connection',
  'connection.url': 'Server URL',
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
  'connection.add': '添加连接',
  'connection.apiKey': 'API 密钥（可选）',
  'connection.cancel': '取消',
  'connection.connected': '已连接',
  'connection.connecting': '正在连接…',
  'connection.description': '通过安全的本地网关连接。',
  'connection.environment': '本地开发环境',
  'connection.error.CONNECTION_INPUT_INVALID': '请检查连接信息。',
  'connection.error.CONNECTION_TARGET_REJECTED': '安全策略已阻止此目标。',
  'connection.error.UPSTREAM_CONTRACT_INVALID': '服务器返回了不兼容的响应。',
  'connection.error.UPSTREAM_UNREACHABLE': '无法连接到服务器。',
  'connection.kind': '环境',
  'connection.kind.docker': 'Docker',
  'connection.kind.local': '本地',
  'connection.kind.remote': '远程',
  'connection.latency': '12 毫秒',
  'connection.name': '名称',
  'connection.save': '连接',
  'connection.success': '连接验证成功',
  'connection.title': '新建 LangGraph 连接',
  'connection.url': '服务器地址',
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
