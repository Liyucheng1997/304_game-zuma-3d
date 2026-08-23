// 关卡配置：颜色数、球总数、前进速度（单位/秒）、螺旋圈数
export const LEVELS = [
  { name: '翠绿神庙', colors: 4, total: 45, speed: 1.1, turns: 2.3 },
  { name: '蛇之回廊', colors: 4, total: 60, speed: 1.3, turns: 2.5 },
  { name: '黄金祭坛', colors: 5, total: 70, speed: 1.5, turns: 2.6 },
  { name: '太阳之眼', colors: 5, total: 85, speed: 1.7, turns: 2.8 },
  { name: '骷髅深渊', colors: 6, total: 100, speed: 1.9, turns: 3.0 },
];

export const BALL_COLORS = [
  0xe53935, // 红
  0xfdd835, // 黄
  0x1e88e5, // 蓝
  0x43a047, // 绿
  0x8e24aa, // 紫
  0xf5f5f5, // 白
];

export const BALL_RADIUS = 0.5;
export const BALL_DIAMETER = BALL_RADIUS * 2;
