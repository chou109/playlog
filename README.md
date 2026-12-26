# 游迹册 Playlog

个人游戏消费档案。它用日期时间轴整理游戏、游戏机、外设和订阅，把每条记录的价格、状态、封面、相册与简介放在同一处管理。

简体中文 | [English](README.en.md)

![Playlog timeline](https://img.shields.io/badge/Playlog-timeline-d7fa80?style=flat-square&labelColor=0f1515)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=0f1515)
![Express](https://img.shields.io/badge/Express-API-ffffff?style=flat-square&labelColor=0f1515)
![SQLite](https://img.shields.io/badge/SQLite-persistent-003b57?style=flat-square&labelColor=0f1515)

## 项目说明

游迹册是一套可以长期维护的个人收藏记录工具。前端使用 React 和 Vite，后端使用 Node.js、Express 与 SQLite。页面不依赖静态数组来保存操作结果，新增、查询、编辑、状态切换和删除都会通过 API 写入数据库。

项目默认以本地单用户模式运行，不包含账号系统。图片存储在 `server/uploads`，记录存储在 `server/data/playlog.db`。这两个目录不会被提交到 Git 仓库。

## 核心能力

| 模块 | 能力 |
| --- | --- |
| 时间轴 | 点击月份或箭头可收放当月明细。选择「全部折叠」后，年月和支出仍沿时间轴左右交替显示 |
| 快速定位 | 右侧每条短线代表一个月。悬停可预览年月、支出和记录名称，点击即可跳转。触屏上按住滑动预览，松开跳转 |
| 价格 | 价格由数据库中的明细实时汇总，支持免费、家庭库、XGP、喜加一和卡带回血等备注 |
| 分类 | 游戏、游戏机、外设和订阅，支持在记录表单中添加自定义类型 |
| 封面 | 竖版 / 横版显示切换，游戏可从 Steam 搜索，其他类型可从 Openverse 搜索，也支持 URL 导入和本地上传 |
| 游玩状态 | 时间轴上，没玩过的游戏封面较暗，玩过的较亮。只有游戏可以标记游玩状态，切换到其他分类时，游玩筛选自动清空并隐藏 |
| 详情 | 点开封面或名称查看分类、日期、简介、相册、来源和价格。可在详情中修改游玩状态，编辑时可预览选中的本地图片 |
| CRUD | 新增、查询、编辑、删除，包含 REST API |
| 筛选 | 名称、来源、简介搜索，分类筛选，玩没玩过筛选 |
| 主题商店 | 在「主题商店」中选择「并排对比」，可切换宽屏或手机视图。点击任意主题试用，选择「应用主题」后，当前浏览器会记住选择 |
| 本地化 | 简体中文与英文界面，日期和数字会跟随语言格式化 |
| 数据持久化 | SQLite 保存记录，本地文件夹保存上传图片 |

## 快速开始

### 环境要求

- Node.js 20 或更高版本
- npm 10 或更高版本

### 安装和启动

```bash
git clone https://github.com/chou109/playlog.git
cd playlog
npm install
npm run dev
```

打开 `http://localhost:5173`。开发模式会同时启动 Vite 前端和 `http://localhost:3001` 的 Playlog API。

### 生产构建

```bash
npm run build
npm start
```

构建完成后，Express 会优先提供 `dist` 中的前端文件，同时继续提供 API 和上传图片。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 检查服务状态 |
| `GET` | `/api/items` | 查询记录，支持 `search`、`category`、`played` 参数 |
| `GET` | `/api/items/:id` | 查询单条记录 |
| `POST` | `/api/items` | 创建记录，支持 `cover` 和多个 `gallery` 图片字段 |
| `PUT` | `/api/items/:id` | 更新记录，可追加相册图片或替换封面 |
| `DELETE` | `/api/items/:id` | 删除记录并清理已上传图片 |
| `GET` | `/api/summary` | 返回累计金额、记录数、游戏数和未玩数量 |
| `GET` | `/api/categories` | 返回四个内置类型和用户自定义类型 |
| `POST` | `/api/categories` | 创建自定义类型 |
| `GET` | `/api/cover-search` | 按名称搜索封面，游戏使用 Steam，其他类型使用 Openverse |
| `POST` | `/api/cover-import` | 下载远程图片并保存到 `server/uploads` |

创建和更新接口使用 `multipart/form-data`。普通字段包括 `date`、`title`、`category`、`price`、`played`、`source` 和 `description`。

游戏封面搜索默认使用 Steam Store API。配置 `STEAMGRIDDB_API_KEY` 后会优先使用 SteamGridDB。封面搜索结果需要通过导入操作保存到本地，避免依赖远程热链。

## 数据口径

仓库内置了用户提供的游戏清单，以及 Xbox Game Pass、Nintendo Switch OLED 和 Nintendo Switch 2 三条独立记录。免费领取、家庭库和 XGP 游戏的价格按 `0` 计入，并用来源标签保留说明。页面不会读取手工填写的月份总额，而是根据每条记录重新计算月份小计和总价。

首次启动会向 SQLite 导入 137 条记录，其中有 134 款游戏、2 台游戏机和 1 项订阅。未玩比例按「未玩游戏数 ÷ 游戏数」计算，没有游戏时显示 0%。只有游戏返回 `played` 字段，按游玩状态筛选也只会返回游戏。

搜索或筛选时，定位条和月份小计跟随结果更新，顶部累计支出始终统计全部记录。跳转月份会保留当前折叠状态。

## 项目结构

```text
playlog/
├─ server/
│  ├─ index.js          # Express API、SQLite 初始化和图片上传
│  ├─ records.js        # 记录读写转换、筛选和统计
│  ├─ data/             # 运行时生成的 SQLite 数据库
│  └─ uploads/          # 运行时生成的图片文件
├─ src/
│  ├─ data/seed.ts      # 首次启动的初始清单
│  ├─ api.ts            # 前端 API 客户端
│  ├─ App.tsx           # 时间轴、筛选、详情和编辑表单
│  ├─ RecordDialog.tsx  # 记录弹窗与本地图片预览
│  ├─ ThemeShop.tsx     # 主题预览与应用
│  ├─ assets/           # 原创主题插画与动态场景
│  ├─ themes.css        # 三套主题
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
npm test          # 验证游玩状态、分类和统计口径
npm start         # 使用已构建的 dist 启动服务
```

## 设计方向

| 女神异闻录 5 · 绯红假面（默认） | 女神异闻录 3 · 月夜深蓝 | 女神异闻录 4 · 黄金频道 |
| :---: | :---: | :---: |
| ![红黑面具](src/assets/crimson.svg) | ![月光下的耳机与随身听](src/assets/midnight.svg) | ![彩条与复古电视](src/assets/golden.svg) |
| 红黑街区的列车驶过，剪贴字依次落下，点击时弹出星形印记 | 随身听与耳机在月光下浮动，水面映出时钟和塔楼，点击时泛起涟漪 | 在复古电视里看支出，窗外的信号塔向小镇发出彩色波纹 |

三套主题都使用原创 SVG 插画和 CSS 图形。宽屏上，统计卡将标签与数字分行显示。窄屏上，统计卡缩小并保留三个关键数字，让时间轴有更多空间。开启系统的「减少动态效果」后，页面会停止背景循环、鼠标跟随和点击动效。

## 后续路线

- JSON 导入与导出
- 多用户登录和跨设备同步
- 更细的价格类型，例如原价、折后价、回血金额和订阅周期
- 年度统计和分类趋势图

## 许可证

本项目当前未附加额外开源许可证。部署、分享或二次发布前，请根据你的使用方式补充许可证和内容来源说明。
