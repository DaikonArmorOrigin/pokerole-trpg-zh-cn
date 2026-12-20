# 中文规则书 PDF

首页的「下载 PDF」只在点击时请求读者版。它收录侧栏中编号开头的正文章节，包含图鉴的可学招式。交互工具留在网页版。目录和 PDF 书签可以跳转，点页脚左下角回到目录。

一键发布会按内容摘要判断是否需要重建。构建环境需要 Python 3.10+、Node.js、本机 Chrome 和能显示简体中文的字体。首次在新机器上安装依赖。

```powershell
npm.cmd --prefix _dev/qa install --no-package-lock
python -m pip install "PyMuPDF>=1.24.1"
```

手动预览和检查可在仓库根目录运行以下命令。需要指定浏览器时使用环境变量 `CHROME_PATH`。

```powershell
python -X utf8 _dev/cache_manifest.py --write
python -X utf8 _dev/build_pdf.py
python -X utf8 _dev/cache_manifest.py --write
npm.cmd --prefix _dev/qa test
```

第一次更新插图尺寸，第二次将 PDF 版本信息写入离线清单。提交时一起带上 `output/pdf/pokerole-zh.pdf`、`assets/edition.js` 和 `sw.js`。原书扫描件、翻译工作稿和中间文件继续留在本机。构建失败会阻止发布，旧 PDF 不会被未完成的文件覆盖。
