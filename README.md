# 长条猫贪吃蛇 · CatSnake

用 WebGL2 三段式弯曲网格打造的「长条猫」贪吃蛇小游戏！哈基米会顺着轨迹丝滑拐弯、吃掉从天而降的逗猫棒大肥鱼不断变长。

## 在线试玩

直接打开 GitHub Pages 链接即可在电脑或手机浏览器游玩：<https://feicailowir.github.io/catsnake/>

## 本地运行

**方式一（最省心）**：直接双击目录里的 [play.bat](play.bat)，会自动启动本地服务器并打开浏览器；玩完关闭黑框窗口即可停止服务。

**方式二（手动命令）**：由于浏览器需要通过 HTTP 读取 `art.json` 和 WebP 美术资源，请不要直接双击打开 `index.html`，而是在本项目目录下运行任意静态服务器：

```powershell
python -m http.server 8765
```

然后在浏览器访问：<http://localhost:8765>

## 操作方式

- **键盘四向**：`WASD` 或 `方向键` 控制上下左右（带快速连按队列与防 180° 误掉头保护）
- **鼠标 / 触屏 360° 自由转向**：按住鼠标左键（或手指按住屏幕）拖出圆框，即可 360° 丝滑转向，松手保持当前方向滑行
- **加速冲刺**：按住 `空格` 或 `Shift`，吃鱼额外 +5 分
- **暂停 / 继续**：`P` 或 `Esc`
- **皮肤切换**：右上角一键切换 **原版 / 糖猫毛绒**
- **声音开关**：右上角喇叭按钮

## 运行单元测试

纯逻辑模块（`config.js`、`spine.js`、`fish.js`、`game.js`、`input.js`）均与 DOM/WebGL 解耦，可直接使用 Node.js 运行测试：

```powershell
node --test tests/core.test.mjs
```

## 目录结构

```text
catsnake/
├─ index.html        # 页面结构与叠加层（开始 / 暂停 / 结算）
├─ style.css         # 响应式薰衣草奶油风界面样式
├─ src/
│  ├─ config.js      # 物理参数、模式注册、绳子裁剪边界与常量
│  ├─ gl.js          # WebGL2 预乘 Alpha 三角网格渲染器（改编自 HachiPet）
│  ├─ assets.js      # 皮肤与纹理加载、大肥鱼绳子精准裁切
│  ├─ spine.js       # 路径脊柱采样与三段式可弯曲长条猫网格（纯逻辑）
│  ├─ fish.js        # 逗猫棒大肥鱼状态机：下落 → 绳子回升 → 悬浮（纯逻辑）
│  ├─ input.js       # 键盘四向 + 鼠标左键拖动圆框 360° 混合控制器
│  ├─ game.js        # 游戏主状态机、碰撞检测与表情联动（纯逻辑）
│  ├─ sound.js       # 纯 WebAudio 合成音效（得分提示音与分数里程碑庆祝音效，无语音）
│  ├─ render.js      # 分层画布渲染（背景 / WebGL2 主体 / 特效与摇杆圆框）
│  └─ main.js        # 浏览器入口与 HUD 绑定
├─ assets/           # 轻量化 WebP 双皮肤美术资源（anime / tang）
├─ tests/core.test.mjs
├─ NOTICE.md         # 许可与署名说明
├─ ARTWORK_LICENSE.md
└─ LICENSES/CC-BY-NC-SA-4.0.txt
```

## 许可与署名

请参阅 [NOTICE.md](NOTICE.md)。
