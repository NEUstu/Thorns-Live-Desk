# 截图识别与复验 · ver3.2.5

这里记录离线样图和窗口采集两组测试。遇到实战读数问题时，请先查看[窗口与识别排障](../注意事项.md)和[使用说明](../使用说明.md)。

## 复验离线图像识别

在 Windows x64 上用 PowerShell 打开**仓库根目录**，确认已安装 .NET Framework 4.x、系统简体中文 OCR、微软雅黑和 Windows 机器学习组件。保留 `src`、`tests`、`data` 和 `vision` 内的源文件、样本及权重。无需启动游戏。

```powershell
.\tests\RunVisionTests.ps1
```

[脚本](RunVisionTests.ps1)调用系统 x64 C# 编译器，将 `Vision.cs`、`FieldReader.cs`、`LayerReader.cs` 和 `MapReader.cs` 与各测试入口一起编译。它把样图和模型复制到 `cache\recognition-tests` 下，依次运行四个测试程序。编译失败或测试程序退出码非零时，脚本会停止。成功时会分别输出四条以 `passed` 结尾的消息。生产程序无需这些测试可执行文件。

### 本版样本与断言

基准原图共 **12 张**，含 `data/opening.png` 和 `tests/Vision-*.png` 的 11 张。各组复用部分原图。下表分别统计图像输入与断言，缩放图、合成图及同一画面的重复回放不计入独立实战样本。

| C# 测试入口 | 本版规模 | 具体核对项 |
| --- | --- | --- |
| [VisionTest.cs](VisionTest.cs) | 12 张原图、24 张缩放图、10 张合成图，共 46 个输入 | 开局与局内查看、禁用、商品与槽位、回合、资金、终端等级、升级价、策略图标与文字、已激活盟约、敌人及领袖 |
| [LiveVisionTest.cs](LiveVisionTest.cs) | 105 项断言 | 规程统计页与普通战斗排除、宽屏定位、黑边裁切、保留非黑色边缘、重复读帧、只变资金、售出后空槽、黑帧不残留旧商品和策略、重名干员、商店上方的敌情面板 |
| [LayerTest.cs](LayerTest.cs) | 11 张原图与 6 张缩放图，共 17 帧 | 顶栏盟约顺序、可读层数、没有数字的徽标，以及无顶栏样本的空结果 |
| [MapTest.cs](MapTest.cs) | 83 项核对 | 11 张原图各测原尺寸、4 种缩放和 2 种补黑边，共 77 项，另测空输入和 5 张纯色图 |

- **开局与禁用**。开局样图和 `info-420-85` 均检查 26 个盟约、10 个不完整标记、领袖「假想敌：鳍」和 3 个特训敌人条目。另一张开局图检查 18 个盟约、2 个不完整标记和领袖「假想敌：铳」。滚动名单图单独核对 18 名可见禁用干员。
- **商店与备战**。7 张带商店的原图共核对 32 张卡的名称、槽位和横向框范围，包含重复商品与前部空槽。另有 1 张收起商店的备战图。对这 8 张图分别生成 720p、900p 和 1440p 版本，重复核对界面读数。其中 5 张还核对已选策略图标。原尺寸与三种缩放合计核对 128 个卡位和 20 次策略图标。
- **文字与候选**。合成输入包括 1 张带文字标签的商店和 9 张文字图。检查单项候选、多项候选、已选策略、敌人列表、无关文字、局内详情、已激活盟约、单一领袖和多名领袖。检查点包括区分「当前策略」和「选择策略」，以及避免从「高能源石虫」多读出一只「源石虫」。
- **宽屏**。把商店和备战样图分别重排为 2558 × 1324 的合成画面，回合居中，商品和策略图标贴右。核对两帧的回合、资金、策略，以及五个商品名称和标记位置。原生宽屏使用独立的定位与商品文字放大，场上干员和整页文字仍从全画面识别。
- **局内查看**。连续识别测试在商店图上方绘制敌人列表，核对商店、资金、回合和已选策略仍可读取，确认两种敌人名称都能识别。关闭面板后，新帧应清掉已消失的敌人文字。该合成场景计入连续识别的 105 项断言。
- **棋盘与顶栏**。地图正样本覆盖 `m01`、`m05`、`m06`。回放分别核对两名蓝毒和两名云迹。两张顶栏图各有 7 个徽标，可读数字分别为 6 处和 5 处，包括坚守 10、灵巧 17。无数字的绝技、协防干员按图标处理。
- **耗时解释**。回放测试对商店和备战各输出一次首帧分析耗时，再取 7 次相同图像的中位数与范围。计时包含图像识别、地图、顶栏和场上成员分析。真实窗口取帧、等待采集间隔、数据确认和界面刷新均在计时之外。静止画面可以复用识别结果，刷新商店时耗时可能增加。

### 开局与换回合

装有 Node.js 的开发环境还可在仓库根目录执行以下命令，检查读数如何写入本局。

```powershell
node --test tests/game.test.cjs tests/live.test.cjs
```

本次两组测试共 29 项通过。重点覆盖开局两帧确认、首帧情报保留、局内查看、资金变为 0、换回合清除旧敌情和位置，以及暂停或读数过期后的状态提示。

助手启动时预加载文字识别、头像和小人模型。开局页逐帧读取。商店或战场的资金栏仍然可见时，自动采集每隔约 0.9 秒额外检查一次上层面板。快速关闭面板可能漏读。要立即核对，可点「单次读取」。

已有对局进度时，助手需要连续两帧读到「确认本局信息」及准备就绪或开局步骤标记，再结合盟约或领袖资料判断换局。开局名单中的完整盟约代表成员可用，激活情况看顶栏或游戏中明确标出的「已激活盟约」。局内查看详情会保留当前进度和手动编队。多名领袖同时出现时需要手动核对。

## 窗口与后台取帧的独立测试

以下入口独立于 `RunVisionTests.ps1`，分别验证判断逻辑和系统窗口采集。测试代码使用 .NET Framework x64 C# 编译器，引用 `System.Drawing` 和 `System.Windows.Forms`。

- [ScreenTest.cs](ScreenTest.cs) 与 [Screen.cs](../src/Screen.cs)、[WindowCapture.cs](../src/WindowCapture.cs) 一起编译。44 项检查覆盖主窗口筛选、前后台与遮挡条件、坐标、裁切、黑帧和 11 张本地样图。默认不截取桌面。可选参数 `--timing` 另测窗口查找耗时。
- [WindowCaptureTest.cs](WindowCaptureTest.cs) 与 [WindowCapture.cs](../src/WindowCapture.cs) 一起编译。需要支持 Windows Graphics Capture 和 Direct3D 11 的桌面环境。测试创建两个位于屏幕外、相互覆盖的 1920 × 1080 窗口，改变底层窗口颜色，核对 6 帧的尺寸、中心色、定位色块及重建会话后的新帧。测试只绑定自己创建的目标窗口。
- [CaptureProbe.cs](CaptureProbe.cs) 是另外的实机诊断入口，和 `ScreenTest` 使用相同的依赖。无参数时只报告游戏窗口状态。传入新的本地 PNG 路径才会尝试保存一帧真实游戏画面。自动回归脚本不会调用它，请勿将带个人信息的诊断截图提交到仓库。

## 识别路径与边界

`src/Vision.cs` 在本地处理传入的图片，使用 Windows 简体中文 OCR 和系统字体字形。商店根据资金徽标估计缩放，用价格徽标定位卡片，将名称栏拼成内存位图识别。卡位或名称图像变化时重新核对，价格不清时可能采用资料表参考价。升级数字需通过轮廓与双裁剪核对，满级或不确定时可为空。禁用名单只检查已经滚入画面的完整头像。

窗口取帧与图像识别分开处理。桌面端优先按游戏窗口句柄取帧，失败时仅在符合可见性条件时尝试截取客户区。识别前会尝试去除居中的黑边。宽屏、裁切、遮挡、游戏时装、界面缩放和动画仍可能导致漏读。以上样本用于校准和回归，无法推算全赛季准确率、连续实战延迟或所有地图与装扮的覆盖率。

## 数据来源

- [VisionAssets.py](VisionAssets.py) 从本项目静态图鉴、干员、时装和领袖头像生成 `vision/names.json` 与 `vision/portraits.json`。头像特征取自 16 × 16 采样，匹配时忽略角标区域并减去行均值。
- [IntelAssets.py](IntelAssets.py) 从 61 枚策略图标和敌人词表生成 `vision/intel.json`。[LayerAssets.py](LayerAssets.py) 使用上游盟约徽标和字形模板生成 `vision/layers.json`。开发时重新生成这些特征需要相应原始素材、Python 和 Pillow。运行回归只读现成的特征文件。
- 地图特征、场上小人分类权重和上游素材说明见[来源与验证](../来源与验证.md)及[素材归属](../credits/assets.md)。测试样图来自 [StrongholdAssistant v1.4.1](https://github.com/LBEILC/StrongholdAssistant/releases/tag/v1.4.1)。游戏画面和原始美术归上海鹰角网络科技有限公司及相应权利人所有。

下表保留上游文件名与 Git 文件对象标识。第一张在本项目中保存为 `data/opening.png`，用于「试读样图」和离线自检。其余文件保存在 `tests`，文件名前加 `Vision-`。正常自动识别不读取这些测试图。

| 测试图 | Git 对象 |
| --- | --- |
| [ban-sample-1920x1080.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/ban-sample-1920x1080.png) | `7c0b009a324bf7dbd00e01a808c833b5432e3615` |
| [field-411-m06-duplicates.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/field-411-m06-duplicates.png) | `eb73c4821800037d981cb1e4bffc786625271348` |
| [info-420-85.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/info-420-85.png) | `7d6424c7c8399dbb150e3752130357b4556b691a` |
| [prep-ready-1920x1080.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/prep-ready-1920x1080.png) | `4e4e24e04afefecd822a1d44c41ac907d6383016` |
| [shop-frontier-tier4-gray-glow.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-frontier-tier4-gray-glow.png) | `8e548b5b6e48daf56bb6d77a4b8d247904cf81c5` |
| [shop-terminal-tier2-duplicates.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-terminal-tier2-duplicates.png) | `afffbd982d797f28fbb1bf2ca60b8500bc1b09cf` |
| [shop-terminal-ui100-2000x1125.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-terminal-ui100-2000x1125.png) | `0ec628a06ab96468bf40b8d92673c1df4726daa8` |
| [shop-tier6-frozen.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-tier6-frozen.png) | `67e77898fbb3f6d3515af06f47ab9af8d1e84318` |
| [shop-ui100-2000x1125.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-ui100-2000x1125.png) | `7bb8654dbb4c2c9a5cb45dae02c1dcd746a4f834` |
| [shop-ursus-ui100-2000x1125.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/shop-ursus-ui100-2000x1125.png) | `21525f8d191f6414941d3dd7d0584b4ea6b5dd04` |
| [user-ban-1-1920x1080.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/user-ban-1-1920x1080.png) | `b985c52bd83bc80f8dcc2a5b3cfe5aaabf9d45ff` |
| [user-ban-4-1920x1080.png](https://github.com/LBEILC/StrongholdAssistant/blob/v1.4.1/src/StrongholdAssistant.Tests/TestData/user-ban-4-1920x1080.png) | `577a2087294b4aeca48d9b2bc2ddd2a593721e70` |
