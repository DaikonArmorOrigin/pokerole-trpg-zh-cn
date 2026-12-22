# 中文规则书 PDF 与 EPUB

首页的「下载 PDF」只在点击时请求读者版。它收录侧栏中编号开头的正文章节，包含图鉴的可学招式。交互工具留在网页版。目录和 PDF 书签可以跳转，点页脚左下角回到目录。

「下载 EPUB」适合在手机或电脑上的 EPUB 阅读器中打开，字号、行距和分页由阅读器控制。电子书另收录道具与精灵球价格、露营烹饪系统（DIY）、随身果园、营地药箱与荒野工艺（DIY）、球果工坊与出场贴纸（DIY）、垂钓与水底打捞（DIY）、洞窟采矿与地下寻宝（DIY）、活体图鉴与田野调查（DIY）、生态素材与工坊制作（DIY）、蛋壳里的回音（DIY）、露营、守夜与移动秘密基地（DIY）、城镇委托与零工（DIY）、训练家的拿手活与装备改装（DIY）、图标速查和术语表。图鉴按地区建立索引，招式池按等级展开，四列以上的表格按行列出字段。正文、插图和书内链接离线可用，在线工具需联网。两种文件都只在读者主动下载时传输。

一键发布会按内容摘要判断是否需要重建。构建环境需要 Python 3.10+、Node.js、本机 Chrome 和能显示简体中文的字体。首次在新机器上安装依赖。

```powershell
npm.cmd --prefix _dev/qa install --no-package-lock
python -m pip install "PyMuPDF>=1.24.1" Pillow
```

手动预览和检查可在仓库根目录运行以下命令。需要指定浏览器时使用环境变量 `CHROME_PATH`。

```powershell
python -X utf8 _dev/cache_manifest.py --write
python -X utf8 _dev/build_pdf.py
python -X utf8 _dev/build_epub.py
python -X utf8 _dev/cache_manifest.py --write
npm.cmd --prefix _dev/qa test
```

第一次更新插图尺寸，第二次将下载版本信息写入离线清单。提交时一起带上 `output/pdf/pokerole-zh.pdf`、`output/epub/pokerole-zh.epub`、`assets/edition.js`、`assets/epub.js` 和 `sw.js`。原书扫描件、翻译工作稿和中间文件继续留在本机。构建失败会阻止发布，未完成的文件不会覆盖旧版。

EPUB 构建时会校验资源清单、章节顺序、书内链接和图鉴招式池。修改版式后可用 EPUBCheck 复查成品，并在阅读器中调大字号，检查图鉴、插图和表格能否完整显示。
