<div align="center">
  <img src="assets/thorns.png" width="158" alt="棘刺 · 锋潮">
  <h1>棘刺是一直在C的</h1>
  <p><b>ver3.2.5</b>　|　Windows x64　|　明日方舟 · 卫戍协议·规程</p>
  <p>休整时看买谁，开战前算叠层，对上领袖看谁在 C。</p>
  <p><a href="https://github.com/NEUstu/Thorns-Live-Desk/archive/refs/heads/windows-x64.zip"><b>下载 Windows 便携包</b></a>　·　<a href="https://github.com/NEUstu/Thorns-Live-Desk/archive/refs/heads/main.zip">下载源码</a></p>
</div>

[使用说明](使用说明.md)　·　[注意事项与排障](注意事项.md)　·　[来源与验证](来源与验证.md)　·　[致谢与许可](致谢.md)

![本局看板示例，使用演示阵容和矩兽进行试算](docs/images/home.png)

## 第一次使用

1. 下载 [windows-x64 分支](https://github.com/NEUstu/Thorns-Live-Desk/tree/windows-x64) 的便携包。完整解压到可写目录，双击 **棘刺是一直在C的.exe**。请保留全部 DLL 和资源目录。[main 分支](https://github.com/NEUstu/Thorns-Live-Desk) 用于开发。
2. 推荐 Windows 11 x64、WebView2 运行时、简体中文 OCR 与 Windows 机器学习组件。使用国服 PC 端，建议窗口化或无边框、16∶9、1920 × 1080、标准镜头。随包数据适配「规程」序列Ⅰ `act3autochess/V3_1_1`。
3. 新的一局先点 **开新局**。在游戏中打开「确认本局信息」，让助手读到领袖、特训敌人、不完整盟约和禁用干员。名单超长时分段滚动。第一次解压图鉴、载入识别模型可能需要一点时间。
4. 进入休整，展开商店。看 **本局** 左上状态，确认出现「同步中 · 商店」，再刷新一次商品，核对资金和商品是否变化。点状态查看帧号、耗时、采集方式和失败原因。
5. 点击 **侧栏** 缩窄窗口。正常窗口和侧栏共用采集流程。没有启动游戏时也能用 **试读样图** 或 **导入截图**，也可直接载入 **叠层示例** 试算。

## 对局时先看这几处

| 想知道什么 | 在哪里看 |
| --- | --- |
| 买谁更容易叠层 | **选购清单** 区分眼前能买的商品与下次刷新可留意的干员，显示资金、补位和激活条件。 |
| 策略选哪张 | **本局策略 → 对比建议**。已选和候选分开显示，保留手动校正入口。 |
| 这轮能加几层 | **叠层方法** 分列战斗、休整和站位建议。**叠层计算器** 可设置精锐、配件、开技次数、华法琳对位及逐轮账本。 |
| 能不能打掉领袖 | **Boss 伤害 → 伤害明细** 显示默认 30 秒估算、DPS、主力占比与血量缺口，可调整时长和隐秘核心。未选领袖时使用标准单体靶。 |
| 这波是什么怪 | **本轮敌情 → 怪物特性** 区分画面识别与地图、模式、回合推演。多个候选怪组可手动选择。 |
| 商店、场上、整备区 | **商店与场上** 核对名称和置信度，按需同步购买进度、阵容和层数。 |
| 截图发给朋友 | **截图分享** 或 **Ctrl + Shift + S**，预览后复制原图或保存 PNG。**Ctrl + Alt + B** 单次识别，**Alt + S** 收起或恢复助手。 |

**实况的边界**　助手在本机读取游戏窗口画面，不访问游戏内存，不代为操作。优先使用 Windows 窗口采集。游戏最小化时会暂停，降级为屏幕采集时请移开遮挡。看到「等待首帧」「上次读数」时请先点状态排查。画面从未展示的策略、敌情或领袖可能需要手动补充。

**试算的边界**　回合、资金、终端等级和升级价逐项核对两帧。首帧数字旁的小点表示待确认。识别到的部分阵容也会参与试算，可随时切换到本局编队。伤害来自技能参数、装备、层数及目标属性等假设，不能当作游戏结算值。详见[伤害模型](tools/damage.md)和[识别样本](tests/Vision.md)。

<details>
<summary>展开查看侧栏、逐回合叠层和站位棋盘</summary>

<img src="docs/images/mini.png" width="310" alt="窄屏布局">

![叠层计算器](docs/images/tide.png)

![站位棋盘](docs/images/board.png)

</details>

阵容规划、站位投影、图鉴、练度、购买追踪、升本提醒和战绩可单独使用。支持 SA 阵容码、鸿雪阵容 JSON 和本助手 JSON，交换前请查看[字段与备份说明](使用说明.md)。

## 五套主题与作者留言

点头像或 **换主题**，从棘刺、荒芜拉普兰德、缄默德克萨斯、麒麟R夜刀和鸿雪中选择。头像、配色、边框和窗口图标一起更换。点 **恢复棘刺** 回到默认黑金「锋潮」。

![直接切换角色与界面风格](docs/images/themes.png)

点 **谁在 C** 触发棘刺弹幕。根据本次试算换台词，梗来自[逗比寒MillerRHan 的棘刺相关视频](https://www.bilibili.com/video/BV1xe411w7Hw/)，文案为本项目另写。

在 **作者留言 → 编辑** 填写碎碎念和可选推广位。**本机保存** 仅影响当前设备。要随下个版本分发，选择 **导出配置**，核对并替换 [web/author.json](web/author.json)。推广文字留空会隐藏该区域。

## 从源码构建

在 Windows 的 PowerShell 7 中进入源码根目录。编译脚本使用 .NET Framework 4.x 自带的 x64 C# 编译器。Node.js 仅用于逻辑测试，Python 仅用于开发脚本和打包。

```powershell
& ./build.ps1
$files = (Get-ChildItem tests -Filter '*.test.cjs').FullName
node --test $files
& ./tests/RunVisionTests.ps1
$p = Start-Process -FilePath (Resolve-Path '棘刺是一直在C的.exe') -ArgumentList '--verify' -WindowStyle Hidden -PassThru -Wait
$p.ExitCode
Get-Content cache/report.json -Encoding UTF8
```

桌面自检使用独立的本机测试目录和公开样图。开发者在 Git 工作区核对并暂存待发布文件，重新编译后运行 `python -B -X utf8 tools/release.py --stage`。脚本按暂存区内容生成源码包和带 `SHA256SUMS.txt` 的 Windows 包，并将两份副本解压到 `cache` 供复测。

## 致谢

感谢 [soillayer 的叠层计算器](https://soillayer.github.io/garrison-stack-calculator/muguizifenxiao/#sources)、[StrongholdAssistant](https://github.com/LBEILC/StrongholdAssistant)、[Arknights-Covenant-Calculator](https://github.com/han-homo/Arknights-Covenant-Calculator)、[鸿雪](https://github.com/bingyunhe/hongxue-stronghold-companion)、[PRTS](https://prts.wiki/w/卫戍协议·规程)、[ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData) 和 [路标档案馆](https://www.lubiao.wiki/)。本项目为非官方同人助手，游戏内容及第三方素材、模型和数据归各自权利人所有。具体使用范围见[致谢](致谢.md)、[来源与验证](来源与验证.md)及 [credits](credits/)。
