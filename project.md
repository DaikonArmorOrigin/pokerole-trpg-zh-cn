# 宝可梦 TRPG 3.0 翻译优先级与资料索引

翻译、润色和校对新章节时，先用英文原书确定对象，再查[译名例外表](_dev/译名例外表.md)。**只采用与当前对象、语境都相符的已确认裁定。** 没有适用裁定时，按下表选择依据。

## 译名优先级

| 所译内容 | 核对顺序（从左到右） | 例子 |
|---|---|---|
| TRPG 机制、数值、技能、判定 | 00–04 章同义定稿 → [项目术语表](_dev/术语表.md) → 相关游戏官译 | 基础能力 Strength 译「力量」，Round 译「轮」，Turn 译「回合」 |
| 游戏专名，包括物种、形态、招式、特性、道具、地区、人物和组织 | 查[游戏专名库](_dev/official/README.md)确认对象 → 采用可核实的官方简中名 → 回查旧稿是否一致 | 招式 Strength 译「怪力」，Full Heal 译「万灵药」，Held Item 译「持有物」 |
| 原书原创设定、合并道具、示例角色及昵称 | 原书上下文 → 项目已有定名及用法 → 未定项列候选 | 示例中的 Sparky 沿用「火花」。Power Increasers 用「力量负重」作代表，保留整组适用说明 |
| 普通叙述 | 原句含义 → 段落语气 → [翻译与润色风格指南](_dev/翻译与润色风格指南.md) | 普通名词 technique 按句意处理，战技的专用词是 Maneuver |

**先分义，再统一。** Nature 在生存类技能中译「生存」，在角色创建中译「性格」。同名人物要看地区，同名道具要看编号。第五章以后及各速查页用于回查既有用法。

### 遇到冲突时

1. 回到原书对应页，核对英文、类别、所指对象和规则效果。旧稿与确证官译冲突时，游戏专名按官译校正。若与已确认的项目裁定冲突，先列出双方依据，交翻译组复核。
2. 查看专名库的核验状态、来源和备注。「官网核对」指简中栏。「双源一致」表示两份资料吻合。百科、旧作、外传参考及组合标签不能单独证明官译。内部标识无需另造名称。
3. 遇到同一语境的定稿互相冲突、缺少依据或标为「有分歧」的条目，记录英文、原书页码、候选名和出处，留待裁定。「暂用」只沿用在表中指定的语境。可以继续处理其他条目。
4. 确认后，机制词更新[项目术语表](_dev/术语表.md)，特殊用法或人工裁定更新[译名例外表](_dev/译名例外表.md)，专名证据按[数据库维护说明](_dev/official/README.md)更新。按同一对象检查正文、速查、图标替代文字和工具界面，避免全局替换同形词。

## 原书和已译章节

相对路径均从项目根目录计算。分章 PDF 放在根目录，文件名括号内为原书页码。PDF 和下方本机工作稿需在本地查看。

| 当前译文 | 对应英文原书 |
|---|---|
| [00 引言](00-introduction.md) · [01 不可思议的宝可梦世界](01-marvelous-world.md) | `3.0介绍+世界观（1-19）.pdf` |
| [02 系统详解](02-system-explained.md) | `3.0系统详解（22-37）.pdf` |
| [03 角色创建](03-character-creation.md) | `3.0创建角色（40-50）.pdf` |
| [04 宝可梦对战](04-pokemon-battles.md) | `3.0战斗（52-93）.pdf` |
| [05 收服宝可梦](05-catching.md) | `3.0捕捉（96-102）.pdf` |
| [06 训练宝可梦](06-training.md) | `3.0训练（104-114）.pdf` |
| [07 旅途必备物品](07-items.md) · [道具与精灵球价格](itemprice.md) | `3.0携带物品和道具（116-129）.pdf` |
| [08 宝可梦图鉴](08-pokedex.md) | `3.0图鉴简介（132-133）_校对润色版.docx`、657 页版图鉴 p.136–447 |
| [09 宝可梦招式](09-moves.md) | `EN_Pokerole Corebook v3.pdf` 第 450–548 页（657 页版） |
| [10 宝可梦特性](10-abilities.md) | `EN_Pokerole Corebook v3.pdf` 第 550–596 页（657 页版） |
| [11 游戏主持人](11-game-master.md) | `3.0掌控游戏（582-621）.pdf` |
| [12 冠军之魂](12-spirit.md) | `3.0冠军精神（624-629）.pdf` |

## 后续翻译从这里开始

第八章已接入全部图鉴卡与结语，详见[验收记录](_dev/catalog/图鉴验收记录.md)。修订图鉴源表后运行 `python -X utf8 _dev/catalog/build.py --sync-pokedex`，同时重建数据库并保留章节简介。

第十章按 657 页版收录 313 项特性及结语。旧 ID 保留，原书定位以 page 和 slot 为准。特性修订先读[验收记录](_dev/catalog/特性验收记录.md)和[翻译指南](_dev/catalog/特性翻译指南.md)。编辑当前源表后，用 `python -X utf8 _dev/catalog/build.py --sync-abilities` 同步第十章并保留简介。

第 11、12 章正文已接入站点。第 11 章的校对前、校对后分册归档在本机 `历史轮次/11-游戏主持人/`。接下来推进第 13 章。

第九章已按 657 页版更新 844 张属性招式卡、9 张无属性战技卡及补充规则。卡号保持不变，新页格和入库改动见[逐卡核查表](_dev/catalog/招式新版核查.csv)。图鉴已按 657 页版接入 1,240 张卡和 26,419 个招式位。三章共用[卡片模板、数据表和校对说明](_dev/catalog/README.md)。修订招式前请读[验收记录](_dev/catalog/招式验收记录.md)与[招式翻译指南](_dev/catalog/招式翻译指南.md)。运行 `python -X utf8 _dev/catalog/build.py --build` 生成本机检索页与数据库，改用 `--sync-moves` 可同时更新第九章列表并保留简介。

本机参考入口为 `_reference/README.md`。以下路径均相对 `_reference/`，只在本机可用。每页以 `## p582` 这样的标题定位，可按页读取。先看原书，再比对两份机翻。定稿写入根目录的章节文件，保留参考稿原样。

| 章节 | 参考稿 | 连续页版 PDF | 正文位置 |
|---|---|---|---|
| 11 Game Master | `对照文本/11-game-master.md` | `原书/11-game-master-580-621.pdf` | p.582–621。p.611–612 的 18 张 Z 招式卡缺两版机翻，已补原文文字层 |
| 12 Spirit of Champions | `对照文本/12-spirit.md` | `原书/12-spirit-622-629.pdf` | p.624–629，p.625 为插图 |
| 13 Final Words | `对照文本/13-final-words.md` | `原书/13-final-words-630-633.pdf` | p.632 寄语、p.633 手绘致谢，无机翻 |

根目录的旧分册跳过部分插图页，不能用分册页序直接推算原书页码。连续版含章前跨页图。分块前查看 `_reference/页码与缺口.csv`，遇到表格、图标、战斗数值或 OCR 串栏，回查同页 PDF。可搜索的逐页英文在 `_reference/原书文本/`。

例如，从项目根目录运行 `python _reference/读页.py 11 582 583` 读取第 11 章前两页正文的对照稿。加 `--pdf` 可读相同页码的 PDF 文字层。整个 `_reference/` 仅保留在本机，换电脑时须另行复制。

| 本机资料 | 位置与用途 |
|---|---|
| 英文完整原书 | `E:\POKEROLE翻译\规则书\POKEROLE COREBOOK 3.0.pdf`，核对英文、数值、排版与页码 |
| 早期人工译稿和旧术语对照 | `_reference/原始译稿/` 包含第 1–4 份 Word 译稿、旧目录及旧术语表，用于追溯旧译。原件在 `E:\POKEROLE翻译\` |
| 早期 OCR 与双语机翻 | `_reference/DeepSeek/` 与 `_reference/GPT/` 各有 12 份 Word 对照稿。原件在 `E:\POKEROLE翻译\Deepseek翻译\` 和 `E:\POKEROLE翻译\GPT翻译\`，副本校验值见 `_reference/资料清单.csv` |

## 查词和同步位置

| 要查的内容 | 资料入口 |
|---|---|
| 三类资料联合检索 | 本机打开 `_dev/tmp/official/查词.html`，按类别与核验状态筛选。首次使用或改表后运行下方生成命令 |
| 项目定稿、例外与待定词 | [项目术语表](_dev/术语表.md) · [译名例外表](_dev/译名例外表.md) · [读者版术语表](appendix-glossary.md) |
| 物种、形态、属性、性格 | [物种](_dev/official/pokemon.csv) · [形态](_dev/official/forms.csv) · [属性](_dev/official/types.csv) · [性格](_dev/official/natures.csv) |
| 对战与道具 | [招式](_dev/official/moves.csv) · [特性](_dev/official/abilities.csv) · [道具](_dev/official/items.csv) · [游戏通用词](_dev/official/terms.csv) |
| 世界设定 | [地区](_dev/official/regions.csv) · [地点](_dev/official/locations.csv) · [人物与组织](_dev/official/characters.csv) |
| 证据与复核 | [来源和状态说明](_dev/official/README.md) · [复核记录](_dev/official/第二轮复核.md) · [证据目录](_dev/official/evidence/) |
| 速查和工具 | [道具表](itemprice.md) · [图标](icons.md) · [属性](typechart.md) · [开团速查](gm-screen.md) · [掷骰](dice.md) · [角色卡](sheets.html) |
| 排版、图标与站内链接 | [写作手册](_dev/写作手册.md) · [图标调用表](_dev/图标调用表.md) · [站点交接](_dev/交接-01-项目与站点.md) |

在项目根目录运行，依次生成离线页、查询同形词、导出核对报告。

```powershell
python _dev/official/lookup.py
python _dev/official/check.py --find "Nature"
python _dev/official/check.py --report _dev/tmp/official/待核.md
```

报告与 `432条复核.csv` 保存在 `_dev/tmp/official/`。该目录仅存本机生成结果。新增译文可按[示例文件](_dev/official/example.csv)保留中英对照，使用 `check.py --pairs` 核对，具体用法见[数据库说明](_dev/official/README.md)。
