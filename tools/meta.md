# 从夯到拉

**查DPS → 从夯到拉**，点阵容看关键牌、补位和开局策略。**追关键牌** 把缺的牌加入购买追踪，保留本局编队。点 **刷新** 按最近一帧重排。

## 三个榜怎么看

- **这把**　先看有没有禁牌、模式有没有开放相关盟约、分队能不能开。再算场上已经有几张、已选或候选策略合不合适。三张关键牌有一张被禁，牌组移到「这把受限」。不完整盟约仍可能凑得齐。
- **攻略榜**　看 22 篇玩家攻略里哪些打法重复出现、哪些策略能搭多套。只统计下表收录的搭配，未提及的策略不评级。每篇对同一策略最多计一次。
- **本机战绩**　同难度通关数和已结算局数。按战绩时间去重，跳过未结算。策略看结算记录的策略 ID，阵容看结算编队是否同时上了三张关键牌，整备区不算。一局可能匹配多套。至少 3 局才入档，少于 3 局只展示原始战绩。实况下结算取本回合最近一次识别到的上场成员。漏读会影响归类。切到「本局编队」后按手动阵容结算。

## 资料与适用范围

- 版本对应国服规程·序列Ⅰ。按[鹰角公告](https://ak.hypergryph.com/news/6239)核对 12 月 2 日版本，模式、干员和盟约沿用本项目的 `act3autochess/V3_1_1` 快照。详见 [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData/blob/master/zh_CN/gamedata/excel/activity_table.json)、PRTS [策略报告](https://prts.wiki/w/卫戍协议·规程/PRTS盟约记录/策略报告)与[盟约报告](https://prts.wiki/w/卫戍协议·规程/PRTS盟约记录/盟约报告)、[伤害数据说明](damage.md)。
- [SquadPool 阵容攻略](https://squad-pool.com/arknights-pacts?v=l)收录了本版 22 篇攻略。下表列出原作者和出处。取各篇的关键牌与正向推荐的开局策略，剔除劝退选项、转入另一流派的对照策略和决赛轮临时换入的策略。共 26 项策略，51 处搭配。三张关键牌用于快速认阵容，成型阵容还要补人、转职或更换打工牌。
- 没有可核验的官方全服选取率或通关率。攻略数量受作者和选题影响，较少被写到的套路也能打。各档只表示本榜推荐顺序。榜单随包提供，不联网收集战绩。

## 怎么分档

| 榜单 | 分档依据 |
| --- | --- |
| 攻略榜 · 阵容 | 同一主盟约收录篇数 × 10，加上三张关键牌在所有样本中的合计出现次数相对最高组的比例 × 10。每套只归一个主盟约。 |
| 攻略榜 · 策略 | 搭配篇数 × 5，加上在表内排第一推荐的次数。 |
| 这把 · 阵容 | 从攻略分起算，每张已上场关键牌加 15，补位加 3，已选策略对口加 18，否则候选对口加 9。尚未确认有自选核心时减 16。 |
| 这把 · 策略 | 只统计能配的套路。取其中已上场关键牌最多的一套，每张加 10，每张补位加 2。画面候选加 12。只能搭未确认的自选套路时减 8。 |
| 本机战绩 | 以（通关数 + 1）÷（已结算局数 + 2）排序，缓和小样本波动。夯、顶级、人上人、NPC 下限依次为 0.75、0.60、0.45、0.30，低于 0.30 为拉完了。展示的是未修正的通关数和局数。 |

「这把」两榜在同难度已有 3 局记录后，再加（本机战绩排序值 − 0.5）× 20。「攻略榜」和「这把」按名次从高到低均匀映射到五个档位并就近取整。同分使用并列项的平均名次，并列第一都算夯。样本少或同分多时可能出现空档。

## 样本清单

| 玩法与攻略链接 | 视频作者 | 三张关键牌 | 开局策略 |
| --- | --- | --- | --- |
| [二本谢叙](https://squad-pool.com/arknights-pacts?lu=siracusa-2ben&v=l) | 春分只想说乐 | 复奏、忍冬、铃兰 | 团伙行动、御守之力 |
| [角峰永续二本](https://squad-pool.com/arknights-pacts?lu=kjerag-2ben&v=l) | 扬汤yangtang | 角峰、雪猎、承曦格雷伊 | 全场聚焦、精巧设计、私募基金、最佳品味、人才锁定、集结指示、正直教官、重点监护 |
| [大变伊](https://squad-pool.com/arknights-pacts?lu=iberia-bianxing&v=l) | 断沨 | 海沫、旅骨、棘刺 | 变形同构 |
| [叙拉古走地](https://squad-pool.com/arknights-pacts?lu=siracusa-fenjue&v=l) | YaCkylove | 贝洛内、斥罪、忍冬 | 团伙行动 |
| [坚雷转维](https://squad-pool.com/arknights-pacts?lu=jianlei-fenjue&v=l) | bili_在雨中奔跑的帅哥 | 空弦、华法琳、烛煌 | 正直教官 |
| [灵迅炎维](https://squad-pool.com/arknights-pacts?lu=yan-lingxun&v=l) | 丨双生花丨15000杯卫王 | 仇白、烛煌、魔王 | 二重奏、打包速递、御守之力、变形同构 |
| [大变莫菲丝](https://squad-pool.com/arknights-pacts?lu=victoria-morphis&v=l) | Cold凉I霜 | 莫菲丝、涤火杰西卡、塞雷娅 | 变形同构、精巧设计、集结指示、人才盲盒 |
| [大丑速本](https://squad-pool.com/arknights-pacts?lu=tiepi-1202&v=l) | 泡芙猎杀者 | 暴躁铁皮、镜匠、拉普兰德 | 暴躁铁皮 |
| [洛洛维](https://squad-pool.com/arknights-pacts?lu=victoria-luoluo&v=l) | 樱烛花火_Official | 莫菲丝、涤火杰西卡、白铁 | 自发制造 |
| [灵巧棘刺](https://squad-pool.com/arknights-pacts?lu=iberia-thorns&v=l) | 清风常入梦 | 棘刺、海沫、流明 | 人才锁定、二重奏、强制休整 |
| [佩佩四合院](https://squad-pool.com/arknights-pacts?lu=sihe-1202&v=l) | 深糖幻梦QAQ | 佩佩、凛御银灰、阿米娅 | 二重奏 |
| [罗素精灵](https://squad-pool.com/arknights-pacts?lu=preci-russo-1202&v=l) | 爱吃芒果的硫酸铜 | 渡桥、空弦、华法琳 | 统御号令 |
| [玛恩纳六卡](https://squad-pool.com/arknights-pacts?lu=kazimierz-fenjue&v=l) | YaCkylove | 玛恩纳、砾、瑕光 | 意志鼓舞、二重奏、不稳定要素 |
| [锏丑](https://squad-pool.com/arknights-pacts?lu=tiepi-jian&v=l) | Mortalvl | 暴躁铁皮、云迹、锏 | 暴躁铁皮 |
| [六维 6222](https://squad-pool.com/arknights-pacts?lu=victoria-6222&v=l) | 阿巴阿ba阿baa | 涤火杰西卡、塞雷娅、烛煌 | 二重奏、替身娃娃、集结指示、好多委托！、不稳定要素、变形同构 |
| [二本练功](https://squad-pool.com/arknights-pacts?lu=kazimierz-simple&v=l) | 猫鱼喵喵喵喵喵喵喵喵 | 砾、玛恩纳、风丸 | 食腐之蝶、全场聚焦、加急调派、意志鼓舞 |
| [迅捷大姨](https://squad-pool.com/arknights-pacts?lu=sargon-swift&v=l) | 纯这昵称不够长呢 | 佩佩、鸿雪、卡涅利安 | 沙洲梦魇 |
| [小羊精奥](https://squad-pool.com/arknights-pacts?lu=leithanien-1202&v=l) | 小章鱼君z | 艾雅法拉、空弦、霍尔海雅 | 正直教官、集结指示 |
| [铃兰走地炎](https://squad-pool.com/arknights-pacts?lu=yan-suzuran&v=l) | 黑脸儿DarkFace | 仇白、华法琳、赤刃明霄陈 | 御守之力 |
| [奶羊六莱](https://squad-pool.com/arknights-pacts?lu=leithanien-logos&v=l) | 柠檬味の小小猪 | 纯烬艾雅法拉、霍尔海雅、逻各斯 | 不稳定要素、人才锁定 |
| [精灵谢](https://squad-pool.com/arknights-pacts?lu=kjerag-preci&v=l) | 猫鱼喵喵喵喵喵喵喵喵 | 凛御银灰、耶拉、雪猎 | 以己之长、正直教官 |
| [萨谢](https://squad-pool.com/arknights-pacts?lu=sargon-saxie&v=l) | 纯这昵称不够长呢 | 鸿雪、佩佩、凛御银灰 | 集结指示 |
