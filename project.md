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
| [12 冠军之魂](12-spirit.md) | `3.0冠军精神（624-629）.pdf` |

后续章节在根目录按 `3.0图鉴`、`3.0招式`、`3.0特性`、`3.0掌控游戏`、`3.0冠军精神` 查找。分册缺页或跨章引用回查完整原书。

| 本机资料 | 位置与用途 |
|---|---|
| 英文完整原书 | `E:\POKEROLE翻译\规则书\POKEROLE COREBOOK 3.0.pdf`，核对英文、数值、排版与页码 |
| 早期人工译稿和旧术语对照 | `E:\POKEROLE翻译\` 下的第 1–4 份 Word 译稿及 `术语对照表.xlsx`，用于追溯旧译 |
| 早期 OCR 与双语机翻 | `E:\POKEROLE翻译\GPT翻译\` 下的 `*_双语对照机翻.docx`，用于搜索原词、定位段落。定稿前回查 PDF |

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
