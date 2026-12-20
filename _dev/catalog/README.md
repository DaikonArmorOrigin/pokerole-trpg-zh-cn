# 3.0 图鉴、招式与特性维护

**第八章已接入完整图鉴。** 1,240 张卡覆盖 1,025 个物种和 26,419 个招式位，详见[图鉴验收记录](图鉴验收记录.md)。修订时直接改源表，旧的[翻译指南](图鉴翻译指南.md)和批次脚本用于追溯交稿。p.138 的[四卡样板](../tmp/catalog/pokedex.html)仍可单独查阅。

翻译时编辑本目录六张 CSV。它们同时是条目模板和数据库源表。[专名库](../official/README.md)提供候选名，机制和数值以书中对应卡片为准。简介 p.136–137、450–455、550–551 在列表之外，另写正文。

**第九章已按 657 页版更新。** 18 份属性导言、844 张招式卡、无属性战技和补充规则已合并，详见[验收记录](招式验收记录.md)。修订前请读[招式翻译指南](招式翻译指南.md)。构建后可打开[虫属性样板](../tmp/catalog/bug.html)，或在[校对台](../tmp/catalog/index.html)查看内部备注。

[无属性战技与招式补充规则](../tmp/catalog/typeless.html)涵盖 p.544 的战技导言至 p.548 的敏捷表，包括 9 张战技卡、15 个小节和 5 张表（52 行）。快速跳转可直接查看力量与敏捷。两表的点数存在第一列，第二列保留原书英制和公制数值。敏捷 6 的两种速度换算有差异，详见校对台 `s532-R3`。更改资料时请编辑源表。

## 查卡和更新

**第十章已接入657 页版全部 313 张特性卡和结语。** 其中普通特性 262 项、专属特性 51 项。修订[特性源表](abilities.csv)前请读[特性验收记录](特性验收记录.md)与[特性翻译指南](特性翻译指南.md)。p.552 的 7 张卡仍可在[特性样板](../tmp/catalog/abilities.html)单独查看。

在仓库根目录使用 Python 3.10 以上版本，仅依赖标准库。只做校验可省略 `--build`。

```powershell
python _dev/catalog/build.py --build
python _dev/catalog/test_catalog.py
```

1. 打开本机 `_dev/tmp/catalog/index.html`。输入 `d134-1`、`妙蛙种子`、`#001` 或 `488 咒术`。单独三位数字按原书页检索。点击卡片内的特性、进化链和招式可切到关联卡，点击页码会打开对应分册。PDF 阅读器需支持 `#page=`。没有原书也可构建、离线查卡。
2. 按编号在下表找到源行。以 UTF-8 CSV 读写，保留表头、空列、引号与换行。使用表格软件请按文本导入，以免 `2/4` 被改成日期。译文写纯文本，段内可用引号包住含换行的单元格，图片填 `assets/img` 下 WebP 文件名去掉扩展名。不要嵌入 HTML。
3. 更新 `name_zh` 与对应字段，选择 `status`。待译和翻译中的内容仅用于校对。名称已核定但说明尚未完成时用「已定名」，这样其他卡片可以引用该名称。保留这个状态直至整卡「已校对」。`note` 记录原书差异或译者疑问，仅在维护区显示。
4. 重新构建并刷新本地页。已校对卡片需要完整字段，所引用的条目需要已定名或已校对。命令会检查缺卡、重复位置、未知属性和等级、形态归属、能力上下限、引用、图片与表格。它无法判断翻译或原书数值是否正确。

## 表与字段

| 源表 | 首批记录 | 填写方式 |
|---|---:|---|
| [pokedex.csv](pokedex.csv) | 1,240 | 图鉴卡。按形态分别维护，`species_id` 关联 pokemon，`form_id` 可选，关联 forms。`region_en` 是页眉。`type1/2`、`base_hp`、`rank`、`height/weight` 和五项能力已预填。能力为实心圆数/总圆数。填分类 `classification`、描述 `description`、阶段 `stage`、进化时间或条件 `evolution_time`、进化链 `evolution_ids` 和可选插图 `image`。 |
| [learnset.csv](learnset.csv) | 26,419 | 每行一项可学招式。`dex_id` 关联图鉴卡，`position` 按每行先左后右从 1 连排。`rank` 为图鉴上的球标等级，`move_id` 指向招式卡，`source_en` 保留图鉴写法。属性默认取招式卡，原书不一致时保留 `type_override`。 |
| [moves.csv](moves.csv) | 853 | 844 张属性招式与 9 张无属性战技。`group_en` 为分组，`category` 沿用 Physical、Special、Support 或斜线组合。`power` 保留 0、-、* 和带星数值。填命中或战技行动掷骰 `accuracy`、伤害池 `damage`、目标 `target`、附加效果 `effect`、叙述 `description`。确实无该项时填「—」。 |
| [abilities.csv](abilities.csv) | 313 | `banner` 区分普通标题 plain 和星标 star。分开填写描述 `description`、规则 `effect`、可选图示说明 `summary`。特性与招式的 `icons` 可填写多个[已有图标](../图标调用表.md)，图示的数值与条件也要写入文字。 |
| [sections.csv](sections.csv) | 34 | 18 种属性导言、战技导言、补充规则、示例、表格与结语。`title_en` 用于定位，无独立标题的段落用主题标记。填标题、正文 `body` 和可选表后说明 `afterword`。属性导言另填效果绝佳、效果不好、没有效果三栏，无对应属性时写「无」。`move_ids` 关联被解释的招式。 |
| [table_rows.csv](table_rows.csv) | 52 | p.546 的投掷、环境、树果风味表和 p.548 的力量、敏捷表。按 `section_id` 和 `position` 填单元格，表头在 sections 的 `header1–3`，列数与行数由 `columns`、`row_count` 指定。 |

图鉴从上到下为 d，特性为 a，招式为 m，导言和杂项为 s。例如 `m440-L3` 原在第 440 页左栏第 3 格，新版在第 456 页左栏第 3 格，右栏用 R。杂项段落按阅读顺序就近编号。编号固定，改名或纠正原书错误时不改编号。多项引用或图标用半角竖线分隔，例如 `a558-6|a539-5`。图鉴的 `ability_en` 保留英文，网站取 `ability_ids` 指向的定名。进化链用图鉴卡编号，含本形态，详见 `d134-1`。不同分支的具体条件写在进化条件栏。

招式与特性的 `official_id` 分别对应专名库同名表，允许多个规则卡共用一个专名。等级依次为 Starter、Rookie、Standard、Advanced、Expert、Ace、Master、Champion。属性使用专名库前 18 项英文名，Fight 统一为 Fighting，无属性战技分组为 Typeless。

## 图标与浮窗

在校对台输入 `m440-L3`，悬停或点按招式右侧的图标，可查看目标、远程与要害说明。输入 `a536-4` 查看专属特性标记和天气图标。图鉴的建议等级与可学招式使用第二章的等级图标，属性标签沿用站点相克浮窗。键盘可用 Tab 聚焦、Esc 关闭。

招式和特性的 `icons` 栏按显示顺序填图标名，例如 `tgt-foe|mv-ranged|mv-crit`。数值徽章和条件图标可写 `反应↑4|mv-shield|*敏捷↓2`，详见[招式翻译指南](招式翻译指南.md)。静态图标说明来自[图标速查](../../icons.md)，少量未收录的图标由 [icon_guide](catalog.py) 补充。新增图标时同步填写说明，缺图或缺说明会报错。招式分类、等级和特性星标随字段生成，无需重复填写。图鉴插图用 `image` 栏。

第九章和第十章均已补充条件与数值徽章。特性的目标图标也可能指触发者，浮窗会显示本卡效果。修改时尤其注意天气免疫、减益、反应先后和特殊目标。

构建后可运行 `node _dev/catalog/check.cjs` 检查鼠标、键盘、触屏和窄屏浮窗。浏览器依赖见[站点检查](../qa/README.md)。

## 图鉴原书差异

图鉴、招式、特性和第九章小节均使用 657 页版的 `page`、`slot`。旧 ID 不变。图鉴新增卡号 d657-1 至 d657-46，新增特性 a657-1 至 a657-8。图鉴旧结语已移除，特性结语 s579-5 现位于第 596 页。各章校对台链接指向本机 `_reference/版本核对/output/pdf/新版/` 下的分册。构建无需英文原书。

- 图鉴 `legend_rank` 为原印传说等级，独立于建议等级和初始伙伴标记。仅超级烈空坐使用 `special_icon` 记录问号。仅 d657-36 和 d657-41 允许原印特性留白。
- 26,418 格关联具体招式，86 处咒术按幽灵属性区分。梦幻的「任意招式」不绑定具体招式。13 格按原图覆盖属性，蜜集大蛇的惊吓未印等级球，保留 `-`。
- 校对台可按旧 ID 或新版页码查阅。英文原印和中文裁定见[图鉴分段记录](../revision/dex/README.md)、[招式新版核查](招式新版核查.csv)与[特性新版核查](特性新版核查.csv)。
- 生成的 SQLite 可用 `SELECT * FROM learnset WHERE move_id = '';` 查未关联行，或用 `SELECT src, kind FROM links WHERE dest = 'm503-R3';` 反查引用。文件随构建覆盖，请改源表。

## 网站接入

[生成器](build.py)共用一套卡片模板。本机输出均在已忽略的 `_dev/tmp/catalog/` 下。数据库为 `catalog.sqlite3`，三个同名章节 Markdown 文件仅包含已校对的列表片段。尚无定稿时片段为空。不要用空片段覆盖章节或直接发布本机检索页。

[第九章](../../09-moves.md)的简介独立维护。修改源表后运行 `python -X utf8 _dev/catalog/build.py --sync-moves`，同时重建本机数据库、校对台和章节内 `<!-- moves:start -->` 至 `<!-- moves:end -->` 之间的列表。不要在标记内直接改译文。单用 `--build` 只重建本机产物。更新正文后运行 `python -X utf8 _dev/cache_manifest.py --write` 和 `node _dev/qa/check.cjs`。

[第十章](../../10-abilities.md)用 `python -X utf8 _dev/catalog/build.py --sync-abilities` 同步。只替换 `<!-- abilities:start -->` 与 `<!-- abilities:end -->` 中间的内容。结语使用 [sections.csv](sections.csv) 中的 `s579-5`。可与 `--sync-moves` 一并运行。之后同样更新离线清单、运行站点测试。

[第八章](../../08-pokedex.md)用 `python -X utf8 _dev/catalog/build.py --sync-pokedex` 同步。保留简介，只更新 `<!-- pokedex:start -->` 与 `<!-- pokedex:end -->` 之间的查询、地区分组与卡片。招式和特性改名后也要同步图鉴，以更新跨章链接。网站在展开时按源表顺序生成招式表，打印前展开全章。无需部署 SQLite。更新清单和测试步骤同上。
