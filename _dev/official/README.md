# 宝可梦 TRPG 译名数据库

2026-12-16 第二轮复核。11 张专名表共 6,896 条记录，另有 273 条[项目术语对照](../术语表.md)和 31 项[例外与裁定](../译名例外表.md)。三个来源独立维护，可在同一页面查询。**只有标为「官网核对」的简中栏经过官网核对。**

查词先确定对象。例外仅在指定语境内优先，桌游机制依次查 00–04 已定稿用词和项目术语表，游戏专名核对来源。查询 Nature 时，技能用「生存」，角色创建用「性格」。同名跨地区的人物和组织要看地区与编号。

## 查一个词

从项目根目录执行，使用 Python 3.10 或更高版本，仅用标准库。查词和日常校验均可离线运行。

```powershell
python _dev/official/lookup.py
python _dev/official/check.py --find "Strength"
python _dev/official/check.py --table pokemon --find 0113
python _dev/official/check.py --table forms --find "喷火龙"
python _dev/official/check.py --table glossary --find "Nature"
python _dev/official/check.py --table characters --find "银河队"
```

第一条生成 `_dev/tmp/official/查词.html`，双击即可检索四种语言、编号和形态，切换类别及状态。数据有改动后重跑一次。页面不会联网加载数据，来源链接由读者自行打开。模板 `lookup.html` 需要由脚本填入数据。

## 核对一批译文

```powershell
python _dev/official/check.py --report _dev/tmp/official/待核.md
python _dev/official/check.py --pairs _dev/official/example.csv
python _dev/official/test_names.py -v
```

批量核对文件使用 UTF-8 CSV，表头是 `table,en,zh`。table 填下方表名（去掉 .csv）、glossary 或例外表里的「机制」「角色」「合并」「设定」。按英文精确匹配，兼容大小写和全半角。同名多义、来源分歧、缺译或暂用项留待人工核定。返回码 0 表示全部相符，1 表示有差异、待核或仅参考项。「仅参考」即使匹配也会提示，不能推断为错译。术语表按所在行动态索引，行号仅供定位。

英文重名时可增加 `id` 列。例如 `items,Contest Costume,演出礼服,780` 和 `items,Contest Costume,演出礼裙,934` 指向不同道具，缺少编号则提示待核。同表编号必须与英文匹配。单纯的数字全半角差异不会触发多义提示。

不加参数时检查编号、必填字段、人工裁定、两份术语表中的已知中英组合、性格标题、已有原书示例、旧译名及第七章和价目表图标。已知桌游同形词按语境处理。明确差异和定位失效会返回非零，语境提示只列入报告。新增正文中的自由叙述、图片、未配对的英文和未知专名不能自动判断，翻译时宜同时保留中英对照 CSV。工具只报差异，不批改译文。

## 数据字典

所有表都包含表内编号 id、英文 en、简中 zh、繁中 zh_hant、日文 ja、简中核验状态 status 和来源 source。跨表引用须同时记录表名和编号。只有物种编号直接采用全国图鉴编号。形态有自己的编号，`species_id` 指向物种，`dex_sub_id` 用于和中国图鉴对照，形态描述有时只是标签。查阅地点时也要看地区和副标题。空栏表示暂无依据。

| 表名 | 行数 | 说明 |
|---|---:|---|
| [pokemon](pokemon.csv) | 1,025 | 全国图鉴物种 |
| [forms](forms.csv) | 628 | 形态、地区样子、外观与机制变体。同一外观可能关联多种机制 |
| [moves](moves.csv) | 938 | 包括外传招式 |
| [abilities](abilities.csv) | 375 | 含 60 条外传特性参考译名 |
| [items](items.csv) | 2,235 | 含 14 条按项目需求补入的记录，编号前缀 pk- |
| [natures](natures.csv) | 25 | 性格 |
| [types](types.csv) | 21 | 含 18 种常规属性和 3 条特殊记录，不改变规则书属性表 |
| [regions](regions.csv) | 11 | 地区 |
| [locations](locations.csv) | 1,097 | 包括 854 条按地区和英文补录的简中名 |
| [characters](characters.csv) | 520 | 493 条人物名称和 27 条组织记录。含称谓与别名，按 kind、area 和 note 区分 |
| [terms](terms.csv) | 21 | 游戏能力及常用词，勿用来覆盖桌游属性名 |

## 来源与证据

- [中国官网图鉴](https://dex.pokemon.cn/play/pokedex/)的公开名单经 `dex.py` 提取到 `evidence/dex.csv`，只保留编号、名称、形态标签和属性。1,025 个物种按编号和名称核对，226 个附加形态均有对应记录。官网特性等单条核验见 `evidence/verified.csv`。部分名称只差全半角，以官网原样为准。
- [PokeAPI](https://github.com/PokeAPI/pokeapi/tree/8ad646541e6b13fd4a51734ea7444bfd4da224be/data/v2/csv) 提供多语底表，来源固定在 `sources.json`。日文优先语言 11，缺失再取 1。第三方整理的数据可能包含旧版本与未正式汉化的游戏内容。
- [PKHeX 文本资料](https://github.com/kwsch/PKHeX/tree/95a9d43196354e62679eab04b0ae37ea67dfb9be/PKHeX.Core/Resources/text)作为第二份第三方资料。「双源一致」指两份数据存在同一中英组合，未逐字核验日文和繁中。地点只补同地区游戏中英文名匹配且简中候选唯一的条目，`evidence/locations.csv` 保存游戏缩写和行号。两份数据的内部编号不可互换。
- 「百科对照」指与[神奇宝贝百科](https://wiki.52poke.com/zh-hans/)条目对照。「项目收录」「项目裁定」沿用本项目明确用词，其他作品用法仍需另核。人物和通用词只覆盖目前整理的部分。
- 人物据神奇宝贝百科[游戏人物多语表](https://wiki.52poke.com/zh-hans/游戏人物列表（在其他语言中）)整理，按地区和指代去重，组织来源见各行。人物名称条数包含同一角色的不同称谓。新增人物仅作百科参考。
- 外传特性参考[信长的野望特性列表](https://wiki.52poke.com/zh-hans/特性列表（信长的野望）)，旧世代地名参考[地点多语表](https://wiki.52poke.com/zh-hans/地点列表（在其他语言中）)及[旁支系列地点表](https://wiki.52poke.com/zh-hans/地点列表（旁支系列）)。`PKHeX/文件:行号` 采用上述固定版本，首行记作 1。
- 第六世代的地点表收录两个地区，从 Littleroot Town 起为丰缘条目。Sea Route 只在同地区、编号相同且简中明确标为水路时与 Route 对应。特性 Special Order 按英文关联 PKHeX 简中「特级」，见[特性列表](https://wiki.52poke.com/wiki/特性列表)。不同数据库的编号不可混用。

## 首版 432 条复核

首版清单固定在 [review-base.csv](evidence/review-base.csv)，按表名与编号匹配[地点及道具等 203 条](evidence/review-places-items.csv)、[形态 169 条](evidence/review-forms.csv)和[外传特性 60 条](evidence/review-abilities.csv)。构建时核对原始字段、重复、遗漏和来源。执行上面的 `--report` 命令会在报告旁生成 `432条复核.csv`，逐行比较旧值与现值。

| 结果 | 条数 | 使用范围 |
|---|---:|---|
| 中英双语均有依据，未发现分歧 | 368 | 含 1 条官网核对、32 条百科对照、127 条百科或旧作与外传参考、208 条标签。英文 [Female](https://sg.portal-pokemon.com/pokedex/0521_1/) 是高傲雉鸡的形态标签 |
| 内部标识 | 59 | 44 条形态与 15 条地点，保留编号和说明，不填虚构名称 |
| 有分歧 | 5 | 道具 1 条、地点 3 条、形态 1 条，见报告及各行 note。候选名不会自动判为正确 |

「来源标签」91 条描述交换、配信等获得途径。「形态标签」29 条须和物种连用。「组合标签」88 条按已有部件说明组合外观。以上三类及「外传参考」「旧作参考」「百科参考」仅用于检索和人工复核。专名库的待核数字不包含项目暂用词。

## 恢复和维护

进度见[第二轮断点](第二轮复核.md)和[首版记录](进度.md)。正常查词不需要重新下载。重新生成表格时依次执行以下命令。

```powershell
python _dev/official/fetch.py
python _dev/official/build.py --check
python _dev/official/check.py
```

1. 下载仅写到忽略目录 `_dev/tmp/official/<提交号>/`。中断后重跑第一条即可，逐文件核验 SHA256 并跳过正确缓存。第二条只比较。确认变更来源后，运行 `python _dev/official/build.py` 即可恢复生成表。十张生成表逐个替换，最后更新校验文件 `generated.json`。查词和校验会拒绝读取只更新了一部分的结果。恢复后再校验并用 `lookup.py` 刷新离线页。
2. 官网页面发生变化时，`python _dev/official/dex.py` 将新名单保存为候选 `evidence/dex.csv.tmp`，核对后再更新快照。官网标签与第三方形态不同的少数记录由 `build_forms` 显式映射。
3. 维护 `characters.csv`、`icon-map.csv`、`evidence/terms.csv`、`evidence/items.csv`、`evidence/verified.csv` 和项目例外表。其余十张成品表由脚本生成。图标映射里的 30 个项目用词只检查与项目定名一致，不作官译认证。
4. 需要升级底表时在独立目录更换 `fetch.py` 的提交号，并为新版本单独生成来源锁。用对应版本的 PKHeX 文本目录执行 `python _dev/official/compare.py <Resources/text目录>` 重建对照证据。复核行号、名称分歧和增删记录后再合入。普通离线构建使用已存证据，不需要这一步。
5. 查词页和待核清单保存在忽略目录。资料库和脚本在 `_dev` 下，现有发布脚本会提交未忽略的文件，未接入站点页面或离线资源清单。
