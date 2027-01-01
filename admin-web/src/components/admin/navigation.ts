import { Activity, BookOpenText, LayoutDashboard, Megaphone, ScrollText, Settings, ShieldCheck, Users } from '@lucide/vue';

export const groups = [
  { title: '教学管理', items: [
    { path: '/dashboard', label: '仪表盘', short: '概览', icon: LayoutDashboard, keywords: '数据概览 统计 题型分布' },
    { path: '/workspace', label: '题库工作台', short: '题库', icon: BookOpenText, keywords: '导入 科目 题目 Markdown' },
    { path: '/announcements', label: '公告管理', short: '公告', icon: Megaphone, keywords: '发布 通知 置顶' }
  ] },
  { title: '用户与数据', items: [
    { path: '/activity', label: '活跃度监控', short: '活跃度', icon: Activity, keywords: '在线 排名 趋势 答题数据' },
    { path: '/users', label: '答题用户', short: '用户', icon: Users, keywords: '学生 学员 账号' }
  ] },
  { title: '系统管理', items: [
    { path: '/admins', label: '管理员账号', short: '管理员', icon: ShieldCheck, keywords: '管理人员' },
    { path: '/audit-logs', label: '操作日志', short: '日志', icon: ScrollText, keywords: '审计 记录' },
    { path: '/settings', label: '安全设置', short: '设置', icon: Settings, keywords: '系统状态 服务 密码 队列' }
  ] }
];
export const links = groups.flatMap(group => group.items);
