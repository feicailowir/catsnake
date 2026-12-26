# 许可与第三方署名声明

本项目在开发与展示时复用了 [HachiPet](https://github.com/Hajimi0721owo/HachiPet) 的部分代码思路、美术资源与语音素材，各部分适用以下许可条款：

| 内容 | 适用条款 | 来源与说明 |
| --- | --- | --- |
| `src/gl.js`、`src/spine.js`、`src/sound.js` 中参考自 HachiPet 的渲染/音效代码 | **MIT** | 原作者 Hajimi0721owo 及项目贡献者 |
| `assets/art/anime/`、`assets/art/tang/`（含裁剪后的 `toy_fish_clean` 运行时纹理） | **CC BY-NC-SA 4.0**（署名—非商业性使用—相同方式共享） | 角色原案 @ZipZipPipe，大肥鱼原角色 @上善无形；桌宠原版、糖猫玩偶与大肥鱼玩具由 Hajimi0721owo 和项目贡献者改编。详情见 [ARTWORK_LICENSE.md](ARTWORK_LICENSE.md) 与 [CC-BY-NC-SA-4.0.txt](LICENSES/CC-BY-NC-SA-4.0.txt) |
| 交互音效 | 运行时纯 WebAudio 合成 | 由 `src/sound.js` 实时生成，未随包携带语音或外部音频文件 |

## 美术署名

> 角色原案 @ZipZipPipe，大肥鱼原角色 @上善无形。桌宠原版、糖猫玩偶与大肥鱼玩具由 Hajimi0721owo 和项目贡献者改编，采用 CC BY-NC-SA 4.0。本项目（长条猫贪吃蛇）对美术素材做了轻量化 WebP 压缩与尺寸适配（`noodle_*` 等比缩小至 50%、`sit*` 限制最大边 512px、`toy_fish` 保持 512×768 像素），去除了 `noodle_panic.webp` 两侧拎猫的手与衣袖并保留惊恐表情与汗珠，并在运行时对 `toy_fish.webp` 上方垂直绳段做局部透明裁剪、沿脊柱曲线对长条猫贴图进行 WebGL2 网格弯曲变形以用于贪吃蛇玩法。

## 本项目新增代码

`catsnake` 其余自研游戏逻辑、混合输入控制器、逗猫棒大肥鱼动画与界面布局按个人学习与非商业交流用途编写，随包分发时请同时保留本声明、`ARTWORK_LICENSE.md` 及 `LICENSES/CC-BY-NC-SA-4.0.txt`。
