# 森空岛攻略导入

将公开攻略分享文本或详情页网址粘贴到导入框。支持的页面形如 [公开攻略示例](https://game.skland.com/arknights/stronghold-guide/detail?header=0&guideId=2120392178422509756)。客户端只使用详情链接中的数字编号，以匿名 GET 请求访问固定的森空岛公开接口。请求不会发送本局截图、编队、正文或登录信息。只解析一条链接，不跟随跳转。页面已下架、限制访问或网络不可用时，可以直接粘贴攻略 JSON 或文字。

结构化导入保留总阵容、阶段回合、推荐干员、精锐状态、可匹配的技能和模组、盟约与装备。攻略列出的全局装备作为推荐清单，不会猜测每件装备归属。推荐干员可能多于同时上场人数，实际部署前请复核。若攻略包含多个策略，取第一个可匹配的策略。旧版本攻略会产生提示。

文本支持以下格式。每行写一组信息，数字回合范围可改为「前期」「中期」「后期」。没有回合编号时，工具默认分为 1–4、5–9、10–15 回合，需与原文核对。单字干员名请用顿号或空格隔开。

    标题：精准过渡
    策略：正直教官
    盟约：精准、伊比利亚
    第1至4回合：蓝毒、空弦
    R5-R9：棘刺（精锐，维式重锤）、霍尔海雅
    成型：精锐棘刺、空弦、逻各斯
    整备区：蓝毒
    推荐装备：精准狙击镜、阿戈尔重刃

## 开发验证

在 Thorns 目录下运行以下命令。默认测试完全离线，仅最后一条会读取示例公开攻略。

    node --test tests/guide.test.cjs
    & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /r:System.Web.Extensions.dll /target:exe /codepage:65001 /out:tests\GuideProbe.exe src\Guide.cs tests\GuideProbe.cs
    & .\tests\GuideProbe.exe
    & .\tests\GuideProbe.exe --live

公开字段核对参考[攻略样本](https://github.com/bingyunhe/hongxue-stronghold-companion/blob/main/src/HongxueCompanion.Tests/TestData/skland-guide-import.json)。解析器和网络模块独立实现，交付测试使用自行构造的数据。
