# 游迹册 Playlog

个人游戏消费档案。它用日期时间轴整理游戏、游戏机、外设和订阅，把每条记录的价格、状态、封面、相册与简介放在同一处管理。

简体中文 | [English](README.en.md)

![Playlog timeline](https://img.shields.io/badge/Playlog-timeline-d7fa80?style=flat-square&labelColor=0f1515)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=0f1515)
![Express](https://img.shields.io/badge/Express-API-ffffff?style=flat-square&labelColor=0f1515)
![SQLite](https://img.shields.io/badge/SQLite-persistent-003b57?style=flat-square&labelColor=0f1515)

## 项目说明

游迹册是一套可以长期维护的个人收藏记录工具。前端使用 React 和 Vite，后端使用 Node.js、Express 与 SQLite。页面不依赖静态数组来保存操作结果，新增、查询、编辑、状态切换和删除都会通过 API 写入数据库。

每个账号独立保存记录、相册、分类、偏好和统计，管理员可停用和恢复成员。运行数据保存在 `server/data` 与 `server/uploads`，Git 忽略这两个目录。

## 核心能力

| 模块 | 能力 |
| --- | --- |
| 时间轴 | 点击月份或箭头可收放当月明细。选择「全部折叠」后，年月和支出仍沿时间轴左右交替显示 |
| 快速定位 | 右侧每条短线代表一个月。悬停可预览年月、支出和记录名称，点击即可跳转。触屏上按住滑动预览，松开跳转 |
| 价格 | 价格由数据库中的明细实时汇总，支持免费、家庭库、XGP、喜加一和卡带回血等备注 |
| 分类 | 游戏、游戏机、外设和订阅，支持在记录表单中添加自定义类型 |
| 封面 | 横版和竖版可分别上传、搜索、导入或移除。只有一张图时，可勾选另一种版式也使用它 |
| 游玩状态 | 时间轴上，没玩过的游戏封面较暗，玩过的较亮。只有游戏可以标记游玩状态，切换到其他分类时，游玩筛选自动清空并隐藏 |
| 详情 | 点开封面或名称查看分类、日期、简介、相册、来源和价格。可在详情中修改游玩状态，编辑时可预览选中的本地图片 |
| CRUD | 新增、查询、编辑、删除，包含 REST API |
| 筛选 | 名称、来源、简介搜索，分类筛选，玩没玩过筛选 |
| 主题商店 | 顶部提供 8 套主题，点击主题卡片立即应用并记住选择。「并排对比」可查看宽屏和手机效果 |
| 显示偏好 | 默认横版。登录同一账号的设备共享主题、横竖版、语言、分类、游玩筛选、折叠月份和主题对比版式。搜索词只在当前页面生效 |
| 本地化 | 简体中文与英文界面，日期和数字会跟随语言格式化 |
| 数据持久化 | SQLite 保存记录，本地文件夹保存上传图片 |

## 快速开始

### 环境要求

- Node.js 22.22 或更新版本
- npm 10 或更高版本

### 安装和启动

```bash
git clone https://github.com/chou109/playlog.git
cd playlog
npm install
npm run setup
npm run dev
```

打开 `http://localhost:5173`。开发模式会同时启动 Vite 前端和 `http://localhost:3001` 的 Playlog API。

### 生产构建

```bash
npm run build
npm start
```

构建完成后，Express 会优先提供 `dist` 中的前端文件，同时继续提供 API 和上传图片。

## 管理员初始化与旧版升级

1. **升级前**，停止旧服务，完整备份 `server/data` 和 `server/uploads`。保留原项目目录和运行用户。新安装可直接按上文启动。
2. 在项目目录用运行服务的账号执行 `npm run setup`。打开首页，在 15 分钟内输入终端中的一次性设置码，自行设置用户名和密码。过期后重新运行即可。只需初始化一次，请勿把设置码发给其他人。
3. 管理员直接沿用原有 `server/data/playlog.db` 和原图。首次启动多用户版本时会为旧数据库创建 `server/data/before-accounts.db` 快照。它不含图片，请保留完整备份。设置管理员后才开放注册。
4. 点击头像管理成员或退出。停用会撤销会话并保留数据。成员各自拥有 `server/data/<id>/playlog.db` 和 `server/uploads/<id>/`。账号与会话保存在 `server/data/accounts.db`。应用内管理员无法浏览成员的账本。

服务默认监听 `127.0.0.1:3001`。使用 HTTPS 反向代理时，设置 `X-Forwarded-Proto` 并将 `/uploads/` 和 `/api/` 都代理到应用。禁止直接静态公开运行目录。可用 `PLAYLOG_HOME` 指定包含 `data/` 和 `uploads/` 的持久化目录，设置码命令需使用同一路径。

## API

登录后，接口通过会话 Cookie 识别账号。写入请求携带 `X-Playlog`，值为当前用户 ID，登录、注册和初始化时使用 `guest`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/session` | 当前账号与初始化状态 |
| `POST` | `/api/auth/{setup,register,login,logout}` | 初始化、注册、登录和退出 |
| `GET` / `PATCH` | `/api/users` / `/api/users/:id` | 管理员列出、停用或恢复成员 |
| `GET` | `/api/health` | 检查服务状态 |
| `GET` | `/api/items` | 查询记录，支持 `search`、`category`、`played` 参数 |
| `GET` | `/api/items/:id` | 查询单条记录 |
| `POST` | `/api/items` | 创建记录，支持 `portraitCover`、`landscapeCover` 和最多 12 张 `gallery` 图片 |
| `PUT` | `/api/items/:id` | 更新记录，可追加相册图片或分别替换、移除两种封面 |
| `DELETE` | `/api/items/:id` | 删除记录并清理已上传图片 |
| `GET` | `/api/summary` | 返回累计支出、记录数、游戏数、未玩游戏数和未玩游戏支出（`unplayedTotal`） |
| `GET` | `/api/categories` | 返回四个内置类型和用户自定义类型 |
| `POST` | `/api/categories` | 创建自定义类型 |
| `GET` | `/api/preferences` | 读取当前账本的显示偏好 |
| `PATCH` | `/api/preferences` | 用 JSON 提交变更字段。`?initialize=true` 只补充尚未保存的字段 |
| `GET` | `/api/cover-search` | 传入 `query`、`category` 和 `orientation`（`portrait` 或 `landscape`）。游戏可选 `platform` 和仅用于排序的 `preferredTitle`，其他分类自动合并多个来源 |
| `GET` / `POST` / `DELETE` | `/api/cover-batch` | 查询进度、开始或停止补图 · `orientation` = `landscape` / `portrait` / `both`, `includeShared` = `false` |
| `POST` | `/api/cover-import` | 下载远程图片并保存到 `server/uploads` |

创建和更新接口使用 `multipart/form-data`。普通字段包括 `date`、`title`、`category`、`price`、`played`、`source` 和 `description`。

### 批量补全封面

在顶部点击 **补全封面**，选择横版、竖版或横竖都补，检查待补张数后点击 **一键补全**。范围是当前账号的全部记录，包括筛选隐藏的游戏、主机、外设、订阅等。已共用封面的空位默认跳过，可勾选单独补图。已有图片保留。

每个空位使用单条搜索的第一张匹配图。主机图库仅命中系列、部分标题或旧平台候选时，明细会提示「请手动选图」，避免把同系列的另一作写入记录。记录名称会发送给相应的图片搜索服务。原图下载失败时仅重试同图预览。无结果或失败会记入明细，其他记录继续处理。

可以收起面板或刷新页面，服务端会继续执行。停止不会撤销已保存的图片。重启服务后如有剩余，再次运行即可跳过已完成的部分。

### 横版与竖版封面

在想要填写的封面位点击「联网搜索」，也可以从结果区切换横版和竖版。点击候选图会把它下载到 `server/uploads`，保存记录后才会替换原封面。只搜索不会修改记录。

只有一张图时，可勾选共用。新图默认只用于所选版式，另一版显示主题占位图。升级时会按原图尺寸把旧封面放到对应位置并开启共用。两张图都设置后，各自独立显示。

接口接受 `portraitCoverPath` 和 `landscapeCoverPath` 作为已导入的本地图片路径。更新时省略字段会保留原图，传空字符串会移除该图。`shareCover` 控制单图共用。

选择**自动匹配**，输入「路易吉鬼屋3」，游迹册会用原名「Luigi's Mansion 3」查询任天堂和 [LaunchBox 社区图库](https://gamesdb.launchbox-app.com/games/images/121964-luigis-mansion-3)。可以按来源、地区和版式选择盒装封面、海报、横幅或背景图。

平台选项包括 `auto`、`switch`、`playstation`、`xbox`、`steam` 和 `launchbox`。编辑器会从来源标签识别平台，例如「卡带」会提示 Switch。来源备注只用于本地识别。未识别平台时先查 Steam，缺少精确匹配时再查社区图库和任天堂。

Switch 搜索同时覆盖 Switch 和 Switch 2。输入「塞尔达传说 时之笛」、`Ocarina of Time` 或 `OOT` 可查找同一作。只输入「塞尔达」或 `zelda` 时，结果优先展示正在编辑的游戏，再列出其他作品。请按卡片上的平台、地区和图片类型选图，修改关键词不会更改记录名称。

游迹册会识别常见别名、简称和版本后缀。遇到未收录的中文名时，会尝试从 [Wikidata](https://www.wikidata.org/wiki/Help:Data_access) 匹配英文游戏名。主机图库也支持按部分标题和副标题搜索。

任天堂和 LaunchBox 无需密钥。配置 `STEAMGRIDDB_API_KEY` 后，自动搜索和主机平台搜索还会合并 SteamGridDB 候选。服务端搜索和图片导入会读取 `HTTPS_PROXY`、`HTTP_PROXY` 和 `NO_PROXY` 环境变量，更改后需重启服务。

### 游戏机、外设和订阅图片

在对应分类中搜索「Switch 2」「Switch OLED」「Switch Pro 手柄」或「XGP」，可以从 Wikimedia Commons、Openverse 和 Bing 图片中选择。Switch 系列横图还会查询任天堂产品目录，Game Pass 会查询 Microsoft Store。每次最多显示 8 张去重后的图片。

某个来源超时或限流时，其他来源的结果仍可用。收到 HTTP 429 后，服务端会按 `Retry-After` 暂停请求该来源，缺省为 60 秒。原图下载失败时，若有同一张图的预览版，游迹册会尝试导入并提示分辨率可能较低。

### 跨设备偏好

在另一台设备上登录同一服务器的同一个账号即可读取最新设置。已经打开的页面刷新后生效。升级后管理员首次打开首页时，旧浏览器里的设置只会补齐数据库中缺少的字段。不同设备各自运行的独立 SQLite 数据库不会自动同步。

## 数据口径

原清单中的免费领取、家庭库和 XGP 游戏按 `0` 元计入，来源标签保留说明。月份小计和总价根据每条记录重新计算。

迁移保留旧库中的实际数据。新建账号从空库开始，清空后重启也不会回填示例记录。只有游戏返回 `played` 字段，按游玩状态筛选也只会返回游戏。

首页的「尚未游玩」按游戏数量计算占比。「未玩游戏支出」合计所有未玩游戏的价格，占比按这笔金额除以全部记录的累计支出计算，分母包含游戏机、外设和订阅。免费游戏只增加数量。游戏数或累计支出为零时，对应占比显示 0%。

搜索或筛选时，定位条和月份小计跟随结果更新，顶部累计支出始终统计全部记录。跳转月份会保留当前折叠状态。保存记录、更换封面或切换游玩状态后，时间轴会保留当前浏览位置。

## 项目结构

```text
playlog/
├─ server/
│  ├─ index.js          # Express 入口、旧库快照和账号路由
│  ├─ accounts.js       # 登录、会话和成员管理
│  ├─ library.js        # 独立账本和图片权限
│  ├─ records.js        # 记录读写转换、筛选和统计
│  ├─ coverBatch.js     # 按账号批量补全空位
│  ├─ coverFiles.js     # 双封面存储和旧记录迁移
│  ├─ gameCovers.js     # Steam 封面查询与去重
│  ├─ consoleCovers.js  # 主机平台匹配、社区图库与多来源合并
│  ├─ productCovers.js  # 非游戏图片搜索、去重与限流处理
│  ├─ preferences.js    # SQLite 偏好校验和增量保存
│  ├─ gameAliases.js    # 游戏原名、中文名和简称
│  ├─ data/             # 运行时生成的 SQLite 数据库
│  └─ uploads/          # 运行时生成的图片文件
├─ src/
│  ├─ data/seed.ts      # 历史示例清单和记录类型
│  ├─ api.ts            # 前端 API 客户端
│  ├─ App.tsx           # 时间轴、筛选、详情和编辑表单
│  ├─ timelinePosition.ts # 更新记录时保留浏览位置
│  ├─ RecordDialog.tsx  # 记录弹窗与本地图片预览
│  ├─ CoverBatch.tsx    # 批量补图、进度和结果
│  ├─ CoverEditor.tsx   # 分版式上传、搜索和共用
│  ├─ Scenery.tsx       # 场景标记、风雨与粒子动画
│  ├─ ThemeShop.tsx     # 主题选择
│  ├─ GameOverview.tsx  # 五套独立布局与消费统计
│  ├─ World.tsx         # 贯穿时间轴的场景与动画
│  ├─ usePreferences.ts # 迁移浏览器旧偏好并保存变更
│  ├─ assets/           # 原创主题插画与动态场景
│  ├─ themes.css        # 主题商店与前三套主题
│  ├─ scenes.css        # 新增五套主题的样式入口
│  ├─ panels.css        # 输入框、下拉菜单与弹窗
│  ├─ motion.css        # 场景、时间轴与操作反馈
│  └─ App.css           # 视觉系统和响应式布局
├─ public/themes.html   # 宽屏与手机实景对比
├─ README.md
├─ README.en.md
└─ vite.config.ts
```

## 开发命令

```bash
npm run dev       # 同时启动前端和 API
npm run server    # 只启动 API
npm run build     # 类型检查并构建前端
npm run lint      # 运行 oxlint
npm test          # 验证记录、统计、封面搜索与导入、浏览位置和偏好迁移
npm start         # 使用已构建的 dist 启动服务
```

## 设计方向

| 女神异闻录 5 · 绯红假面（默认） | 女神异闻录 3 · 月夜深蓝 | 女神异闻录 4 · 黄金频道 |
| :---: | :---: | :---: |
| ![红黑面具](src/assets/crimson.svg) | ![月光下的耳机与随身听](src/assets/midnight.svg) | ![彩条与复古电视](src/assets/golden.svg) |
| 红黑街区的列车驶过，剪贴字依次落下，点击时弹出星形印记 | 随身听与耳机在月光下浮动，水面映出时钟和塔楼，点击时泛起涟漪 | 在复古电视里看支出，窗外的信号塔向小镇发出彩色波纹 |

| 场景 | 游戏灵感来源 | 设计与动态 |
| --- | --- | --- |
| ![黑神话：悟空](src/assets/scenes/wukong.webp) | [黑神话：悟空](https://www.playstation.com/en-us/games/black-myth-wukong/) | 竖排题签、宣纸卷轴与串珠时间轴。金轮旋转，铜铃在香雾间摇曳 |
| ![影之刃零](src/assets/scenes/blade.webp) | [影之刃零](https://pbz.s-game.com/en-US/) | 斜切战报、分段进度条和右侧任务面板。雨水斜落，檐下灯笼随风摇摆 |
| ![荒野大镖客：救赎 2](src/assets/scenes/frontier.webp) | [荒野大镖客：救赎 2](https://store.rockstargames.com/game/buy-red-dead-redemption-2) | 西部报头、收据与钉在旧纸上的照片。飞鸟掠过峡谷，风滚草穿过沙尘 |
| ![光与影：33号远征队](src/assets/scenes/expedition.webp) | [光与影：33号远征队](https://www.expedition33.com/) | 左侧手记用金色刻盘显示未玩比例。花瓣飘过卢明城，星盘与水中倒影缓慢移动 |
| ![塞尔达传说：旷野之息](src/assets/scenes/wild.webp) | [塞尔达传说：旷野之息](https://www.nintendo.com/us/store/products/the-legend-of-zelda-breath-of-the-wild-switch/) | 心形游玩进度、钱包和指南针。风吹动草叶，蓝花在地图边缘摇曳 |

在顶部打开**主题商店**，点击「并排对比」查看同一份收藏的桌面和手机布局。预览不改变正在使用的主题。窄屏时统计会收紧。翻到时间轴底部时，背景仍在运动。系统设置中开启「减少动态效果」可关闭循环动画、鼠标跟随和点击动效。

以上使用原创场景插画、SVG、CSS 和 Canvas 绘制。游戏名链接指向美术参考，项目中未打包原游戏文件或音乐。标题字体及其许可见 [fonts](src/assets/fonts)。

## 后续路线

- JSON 导入与导出
- 更细的价格类型，例如原价、折后价、回血金额和订阅周期
- 年度统计和分类趋势图

## 许可证

本项目当前未附加额外开源许可证。部署、分享或二次发布前，请根据你的使用方式补充许可证和内容来源说明。
