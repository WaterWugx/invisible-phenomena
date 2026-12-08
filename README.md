# 不可见之物 / Invisible Phenomena V02

光影交互字体实验原型。首页使用 Vite、TypeScript 和 Three.js 实时渲染四个可切换实验。

[在线体验](https://waterwugx.github.io/invisible-phenomena/)

## 运行

使用 Node.js 20.19+ 或 22.12+。在 PowerShell 中执行：

```powershell
npm.cmd ci
npm.cmd run dev
```

打开终端显示的本地地址，默认是 [127.0.0.1:5173](http://127.0.0.1:5173/)。端口占用时可运行 `npm.cmd run dev -- --port 5176`。`npm.cmd run build` 执行类型检查并生成 `dist/`，`npm.cmd run preview` 可检查构建产物。

| 字形 | 构字方式 | 操作 |
| --- | --- | --- |
| 风 | 两道实体薄片构成外框，实时投影补全内部交叉笔画 | 改变扫动的方向和速度，观察投影的延迟与余势 |
| 声 | 平面上的光斑勾出七笔，传播中的波前改变光斑 | 点击或连续点击，观察振动、扩散与衰减 |
| 力 | 折面笔画、投影与应力光 | 拖动其中一笔，观察另一笔的延迟形变与松手后的回弹 |
| 迹 | 错位的基础曝光叠成字形，局部曝光按时间衰退 | 掠过笔画或点击，停下后观察短暂保留的光痕 |

按 `1` 到 `4` 切换实验，按 `R` 重置。聚焦标签后可用左右方向键切换。聚焦「声」或「迹」的画布后可按空格在中央触发一次。画布下方可切换合成、实体和光影视图。

## 替换字形

将文件放到 `public/assets/`，用同源路径加载。示例：

```text
?glyph=force&svg=assets/force.svg
?glyph=wind&svg=assets/wind.svg&model=assets/wind.glb
?sound-svg=assets/sound.svg&trace-svg=assets/trace.svg
```

- `glyph` 指定初始实验，可取 `wind`、`sound`、`force` 或 `trace`。`svg` 和 `model` 作用于初始实验。也可以用 `wind-svg`、`force-model` 等参数绑定到指定实验。
- SVG 使用开放的笔画中心路径和可选的 `stroke-width`，按整体边界归一化。「风」使用前两笔作为可见外框，其余笔画作为阴影投射源。「力」的默认传力结构按两笔设计。替换程序字形时，可在 `src/v02/assets.ts` 中单独调整各笔的宽度和曲线。
- GLB/GLTF 会以灰色材质显示。「风」和「力」允许模型替换实体，模型沿输入方向轻微倾转。逐点形变由程序笔画执行。在「声」和「迹」中，模型可作为独立实体与光斑同场显示。GLTF 外部资源应按原有相对路径一同放入资产目录。
- 资产加载失败时，画布会提示并使用内置资产。渲染需要 WebGL 2。

## 源码

- `src/glyph.ts` 和 `src/v02/assets.ts` 管理骨架、取样和临时字形。 `src/assets/import.ts` 加载 SVG 和 GLB/GLTF。
- `src/v02/modeling.ts` 和 `src/ribbon.ts` 处理三维造型。 `src/v02/lighting.ts` 和 `src/v02/projection.ts` 管理照明、阴影和笔画光斑。
- `src/input.ts` 将指针映射到画布世界坐标。 `src/v02/rules.ts` 更新四个实验各自的现象状态。
- `src/v02/history.ts` 保存有时限的曝光样本。 `src/v02/feedback.ts` 将动态强度同步到读数。

---

# 上一轮 INVISIBLE FORM / VOL.01

以「风」为临时字形的三组实时三维光影实验。启动同一个开发服务器后打开 [VOL.01](http://127.0.0.1:5173/vol01.html)。

## 运行

使用 Node.js 20.19+ 或 22.12+。在 PowerShell 中执行：

```powershell
npm.cmd ci
npm.cmd run dev
```

打开 [本地实验](http://127.0.0.1:5173/vol01.html)。`npm.cmd run build` 执行 TypeScript 检查并生成 `dist/`，`npm.cmd run preview` 可预览构建结果。若要同时打开第一轮，从解压目录安装依赖后运行 `npm.cmd exec vite -- --host 127.0.0.1 --port 5174 --strictPort`。

## 交互

| 实验 | 操作 | 计算方式 |
| --- | --- | --- |
| A / SHADOW | 移动鼠标调灯位，滚轮调灯距。回到画布中央或双击可重新显出「风」。 | 沿基准聚光灯射线将笔画边缘展开为具有厚度的曲面。实体实时遮挡灯光，墙面接收 Three.js 阴影图。 |
| B / FORCE | 用不同速度和方向扫过笔画。局部扭转会沿带面传播，停止后回弹。 | 鼠标轨迹留下短时气流，带面取样点经过弹簧、阻尼及端点约束更新。阴影随变形网格重新计算。 |
| C / BEYOND | 靠近影子触发感应，按住并拖动。快速操作留下历史轮廓，松开后回归。 | 独立网格在墙面坐标系生成投影遮罩，局部拉伸、延迟回弹和逐渐扩散的残影通过 GPU 合成到墙面。 |

用 `1`、`2`、`3` 切换实验，`R` 重置当前实验，`D` 开关调试面板。三个实验分别保留调试数值。已启用系统「减少动态效果」时，静止状态下的自主微动会关闭。

## 换用正式资产

将资产放入 `public/assets/` 后，按需要用同源地址加载。源文件会随生产构建发布。

```text
http://127.0.0.1:5173/vol01.html?svg=/assets/strokes.svg
http://127.0.0.1:5173/vol01.html?model=/assets/sculpture.glb
http://127.0.0.1:5173/vol01.html?svg=/assets/strokes.svg&model=/assets/sculpture.glb
```

- SVG 使用开放的笔画中心路径，保留路径拓扑并按整体边界缩放。实际书写宽度可在 SVG 里用 `stroke-width` 指定。封闭填充轮廓需先整理为中心路径，字形也可以直接用 TypeScript 制作宽度变化。
- GLB 或 GLTF 用于替换 C 的实体雕塑。外部 `.bin` 和贴图按 GLTF 的相对路径一同放入资产目录。A 用 SVG 或程序笔画重新生成遮挡结构，B 用笔画网格做形变。任意 GLB 的光学反解、网格骨骼绑定和压缩模型解码尚未接入。
- 修改 `src/assets/wind.ts` 或创建自己的 `GlyphAsset` 可配置笔画相位、起笔和收笔的锚定范围、笔画柔度，以及三种实验各自的投影或形体落点。

## 源码

- `src/glyph.ts` 定义字形骨架与笔画取样。 `src/assets/` 提供临时字形和资产加载。
- `src/ribbon.ts` 生成闭合的薄带网格和哑光纸面。 `src/parameters.ts` 管理调试参数。
- `src/input.ts` 将指针动作映射到墙面空间，供三个实验独立消费。
- `src/light-rig.ts` 管理灯光、阴影图和光束。 `src/projection-receiver.ts` 管理墙面及投影合成。 `src/digital-projection.ts` 管理 C 的投影帧与历史轮廓。
- `src/shadow-form.ts`、`src/invisible-force.ts`、`src/beyond-shadow.ts` 分别保存各自的交互逻辑。 `src/stage.ts` 和 `src/main.ts` 负责公共场景、渲染和界面。

光束采用置于三维空间中的半透明光幕。A、B 的半影由阴影贴图过滤近似，B 的气流使用局部衰减模型。画布需要 WebGL 2。第一轮的参考录像与截图均只用于观察和设计，没有成为运行时资产。
