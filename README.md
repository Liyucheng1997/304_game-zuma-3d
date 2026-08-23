# 祖玛 3D（Three.js）

用 Three.js 实现的经典祖玛消除游戏：青蛙发射彩球，三颗同色相连即消除，别让球链滚进骷髅洞。

## 运行

项目是纯静态页面，Three.js 通过 CDN 的 import map 加载，不需要安装依赖或构建，但 ES Module 需要通过 HTTP 访问，直接双击 `index.html` 不行。任选一种方式启动本地服务器：

```bash
python -m http.server 8765
```

或

```bash
npx serve .
```

然后打开 http://localhost:8765 。

## 操作

| 操作 | 说明 |
| --- | --- |
| 移动鼠标 | 瞄准 |
| 左键 | 发射 |
| 右键 / 空格 | 交换当前球与下一颗球 |

## 规则

- 发射的球会插入到击中位置，三颗及以上同色相连时消除。
- 消除后若缺口两侧颜色相同，前段会被吸回，闭合后再次消除形成连锁，连锁有分数倍率。
- 链头到达终点的骷髅洞即失去一条生命，共 3 条。
- 共 5 关，颜色数、球数和速度逐关递增。

## 结构

```
index.html        页面与 HUD
css/style.css     样式
js/main.js        场景、输入、关卡流程与主循环
js/levels.js      关卡配置与颜色
js/track.js       螺旋轨道、终点骷髅洞、入口隧道
js/chain.js       球链逻辑：喂球、推进、插入、消除、回吸
js/shooter.js     青蛙发射器与飞行球碰撞
js/effects.js     粒子与加分飘字
js/audio.js       WebAudio 合成音效
```

调试：控制台可通过 `window.__zuma`（含 `game`、`shooter`、`tick(dt)`）手动推进或查看状态。
