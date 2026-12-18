# 3.0 图鉴、招式与特性维护

翻译时编辑本目录六张 CSV。它们同时是条目模板和数据库源表。[专名库](../official/README.md)提供候选名，机制和数值以书中对应卡片为准。简介 p.132–133、434–439、534–535 在列表之外，另写正文。

**第九章已接入完整招式列表。** 18 份属性导言、844 张招式卡、无属性战技和补充规则已合并，详见[验收记录](招式验收记录.md)。修订前请读[招式翻译指南](招式翻译指南.md)。构建后可打开[虫属性样板](../tmp/catalog/bug.html)，或在[校对台](../tmp/catalog/index.html)查看内部备注。

[无属性战技与招式补充规则](../tmp/catalog/typeless.html)涵盖 p.528 的战技导言至 p.532 的敏捷表，包括 9 张战技卡、15 个小节和 5 张表（52 行）。快速跳转可直接查看力量与敏捷。两表的点数存在第一列，第二列保留原书英制和公制数值。敏捷 6 的两种速度换算有差异，详见校对台 `s532-R3`。更改资料时请编辑源表。

## 查卡和更新

**第十章已接入全部 305 张特性卡和结语。** 其中普通特性 256 项、专属特性 49 项。修订[特性源表](abilities.csv)前请读[特性验收记录](特性验收记录.md)与[特性翻译指南](特性翻译指南.md)。p.536 的 7 张卡仍可在[特性样板](../tmp/catalog/abilities.html)单独查看。

在仓库根目录使用 Python 3.10 以上版本，仅依赖标准库。只做校验可省略 `--build`。

```powershell
python _dev/catalog/build.py --build
python _dev/catalog/test_catalog.py
```

1. 打开本机 `_dev/tmp/catalog/index.html`。输入 `d134-1`、`妙蛙种子`、`#001` 或 `472 咒术`。单独三位数字按原书页检索。点击卡片内的特性、进化链和招式可切到关联卡，点击页码会打开仓库根目录对应分册。PDF 阅读器需支持 `#page=`。没有原书也可构建、离线查卡。
2. 按编号在下表找到源行。以 UTF-8 CSV 读写，保留表头、空列、引号与换行。使用表格软件请按文本导入，以免 `2/4` 被改成日期。译文写纯文本，段内可用引号包住含换行的单元格，图片填 `assets/img` 下 WebP 文件名去掉扩展名。不要嵌入 HTML。
3. 更新 `name_zh` 与对应字段，选择 `status`。待译和翻译中的内容仅用于校对。名称已核定但说明尚未完成时用「已定名」，这样其他卡片可以引用该名称。保留这个状态直至整卡「已校对」。`note` 记录原书差异或译者疑问，仅在维护区显示。
4. 重新构建并刷新本地页。已校对卡片需要完整字段，所引用的条目需要已定名或已校对。命令会检查缺卡、重复位置、未知属性和等级、形态归属、能力上下限、引用、图片与表格。它无法判断翻译或原书数值是否正确。

## 表与字段

| 源表 | 首批记录 | 填写方式 |
|---|---:|---|
| [pokedex.csv](pokedex.csv) | 1,194 | 图鉴卡。按形态分别维护，`species_id` 关联 pokemon，`form_id` 可选，关联 forms。`region_en` 是页眉。`type1/2`、`base_hp`、`rank`、`height/weight` 和五项能力已预填。能力为实心圆数/总圆数。填分类 `classification`、描述 `description`、阶段 `stage`、进化时间或条件 `evolution_time`、进化链 `evolution_ids` 和可选插图 `image`。 |
| [learnset.csv](learnset.csv) | 25,344 | 每行一项可学招式。`dex_id` 关联图鉴卡，`position` 按每行先左后右从 1 连排。`rank` 为图鉴上的球标等级，`move_id` 指向招式卡，`source_en` 保留图鉴写法。属性默认取招式卡，原书不一致时保留 `type_override`。 |
| [moves.csv](moves.csv) | 853 | 844 张属性招式与 9 张无属性战技。`group_en` 为分组，`category` 沿用 Physical、Special、Support 或斜线组合。`power` 保留 0、-、* 和带星数值。填命中 `accuracy`、伤害池 `damage`、目标 `target`、附加效果 `effect`、叙述 `description`。确实无该项时填「—」。 |
| [abilities.csv](abilities.csv) | 305 | `banner` 区分普通标题 plain 和星标 star。分开填写描述 `description`、规则 `effect`、可选图示说明 `summary`。特性与招式的 `icons` 可填写多个[已有图标](../图标调用表.md)，图示的数值与条件也要写入文字。 |
| [sections.csv](sections.csv) | 35 | 18 种属性导言、战技导言、补充规则、示例、表格与结语。`title_en` 用于定位，无独立标题的段落用主题标记。填标题、正文 `body` 和可选表后说明 `afterword`。属性导言另填效果绝佳、效果不好、没有效果三栏，无对应属性时写「无」。`move_ids` 关联被解释的招式。 |
| [table_rows.csv](table_rows.csv) | 52 | p.530 的投掷、环境、树果风味表和 p.532 的力量、敏捷表。按 `section_id` 和 `position` 填单元格，表头在 sections 的 `header1–3`，列数与行数由 `columns`、`row_count` 指定。 |

图鉴从上到下为 d，特性为 a，招式为 m，导言和杂项为 s。例如 `m440-L3` 是第 440 页左栏第 3 格，右栏用 R。杂项段落按阅读顺序就近编号。编号固定，改名或纠正原书错误时不改编号。多项引用或图标用半角竖线分隔，例如 `a558-6|a539-5`。图鉴的 `ability_en` 保留英文，网站取 `ability_ids` 指向的定名。进化链用图鉴卡编号，含本形态，详见 `d134-1`。不同分支的具体条件写在进化条件栏。

招式与特性的 `official_id` 分别对应专名库同名表，允许多个规则卡共用一个专名。等级依次为 Starter、Rookie、Standard、Advanced、Expert、Ace、Master、Champion。属性使用专名库前 18 项英文名，Fight 统一为 Fighting，无属性战技分组为 Typeless。

## 图标与浮窗

在校对台输入 `m440-L3`，悬停或点按招式右侧的图标，可查看目标、远程与要害说明。输入 `a536-4` 查看专属特性标记和天气图标。图鉴的建议等级与可学招式使用第二章的等级图标，属性标签沿用站点相克浮窗。键盘可用 Tab 聚焦、Esc 关闭。

招式和特性的 `icons` 栏按显示顺序填图标名，例如 `tgt-foe|mv-ranged|mv-crit`。数值徽章和条件图标可写 `反应↑4|mv-shield|*敏捷↓2`，详见[招式翻译指南](招式翻译指南.md)。静态图标说明来自[图标速查](../../icons.md)，少量未收录的图标由 [icon_guide](catalog.py) 补充。新增图标时同步填写说明，缺图或缺说明会报错。招式分类、等级和特性星标随字段生成，无需重复填写。图鉴插图用 `image` 栏。

第九章和第十章均已补充条件与数值徽章。特性的目标图标也可能指触发者，浮窗会显示本卡效果。修改时尤其注意天气免疫、减益、反应先后和特殊目标。

构建后可运行 `node _dev/catalog/check.cjs` 检查鼠标、键盘、触屏和窄屏浮窗。浏览器依赖见[站点检查](../qa/README.md)。

## 首批数据的复核重点

原书三份分册共 436 页。首批索引按页、标题位置和字号整理，基础数值根据文字层、圆点和球标颜色提取，按抽查结果修正部分遮盖文字与重复图层。原始 PDF 与提取中间文件不作为构建依赖。待译卡仍需逐卡校对，补齐中文定稿、卡片图示、形态库编号和大部分进化链。

- 校对台筛选「有备注」。p.245 保留 `#000 Name` 和空物种关联。p.430 两处 `#1021` 分卡保存，Gouging Fire 暂按英文关联 1020。p.420 的 `320 ks`、食梦卡的分类与图标差异等保留待核。
- 首批招式表 102 行未绑定。84 处 Curse 对应 p.472 两张不同条件的卡，需核对适用情况后选 `m472-R2` 或 `m472-R3`，如需并列可增加一行并重排 position。17 处拼写差异需核原书。`d184-2` 的 Any Move 是泛指，保留空引用、属性 `???`，用 `label_zh` 填定稿。
- 27 行属性与招式分组不一致，4 行原书未印等级球，后者以 `-` 记录。复核时对照两章，保留有依据的例外。图鉴里同编号同标题的卡片也应核对描述和插图，避免把不同形态合并。
- 生成的 SQLite 可用 `SELECT * FROM learnset WHERE move_id = '';` 查未关联行，或用 `SELECT src, kind FROM links WHERE dest = 'm503-R3';` 反查引用。文件随构建覆盖，请改源表。

## 网站接入

[生成器](build.py)共用一套卡片模板。本机输出均在已忽略的 `_dev/tmp/catalog/` 下。数据库为 `catalog.sqlite3`，三个同名章节 Markdown 文件仅包含已校对的列表片段。尚无定稿时片段为空。不要用空片段覆盖章节或直接发布本机检索页。

[第九章](../../09-moves.md)的简介独立维护。修改源表后运行 `python -X utf8 _dev/catalog/build.py --sync-moves`，同时重建本机数据库、校对台和章节内 `<!-- moves:start -->` 至 `<!-- moves:end -->` 之间的列表。不要在标记内直接改译文。单用 `--build` 只重建本机产物。更新正文后运行 `python -X utf8 _dev/cache_manifest.py --write` 和 `node _dev/qa/check.cjs`。

[第十章](../../10-abilities.md)用 `python -X utf8 _dev/catalog/build.py --sync-abilities` 同步。只替换 `<!-- abilities:start -->` 与 `<!-- abilities:end -->` 中间的内容。结语使用 [sections.csv](sections.csv) 中的 `s579-5`。可与 `--sync-moves` 一并运行。之后同样更新离线清单、运行站点测试。

[图鉴](../../08-pokedex.md)仍为简介。接入时保留简介，同步更新侧栏的「仅简介」状态、首页进度与对应测试。站点已加载 `assets/catalog.css` 和 `assets/catalog.js`，属性浮窗复用 `Book.types`。章节片段沿用站点搜索、纸张配色与离线流程，无需部署 SQLite 或额外服务。
