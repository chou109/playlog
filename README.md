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
| 状态 | 已玩过、没玩过，可在详情页直接切换 |
| 详情 | 封面、简介、多张相册图片、来源和价格 |
| CRUD | 新增、查询、编辑、删除，包含 REST API |
| 筛选 | 名称、来源、简介搜索，分类筛选，玩没玩过筛选 |
| 主题商店 | 点击右上角「主题商店」预览整页效果，用左右箭头切换。选择「应用主题」后，当前浏览器会记住选择 |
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

这意味着当原始列表中的手工总额与明细存在差异时，页面展示的结果以明细为准。当前内置清单首次导入后为 137 条记录，应用会在启动时自动初始化 SQLite 数据库。

搜索或筛选时，定位条和月份小计跟随结果更新，顶部累计支出始终统计全部记录。跳转月份会保留当前折叠状态。

## 项目结构

```text
playlog/
├─ server/
│  ├─ index.js          # Express API、SQLite 初始化和图片上传
│  ├─ data/             # 运行时生成的 SQLite 数据库
│  └─ uploads/          # 运行时生成的图片文件
├─ src/
│  ├─ data/seed.ts      # 首次启动的初始清单
│  ├─ api.ts            # 前端 API 客户端
│  ├─ App.tsx           # 时间轴、筛选、详情和编辑表单
│  └─ App.css           # 视觉系统和响应式布局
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
npm start         # 使用已构建的 dist 启动服务
```

## 设计方向

| 女神异闻录 5 · 绯红假面（默认） | 女神异闻录 3 · 月夜深蓝 | 女神异闻录 4 · 黄金频道 |
| :---: | :---: | :---: |
| ![红黑面具](src/assets/crimson.svg) | ![满月与城市倒影](src/assets/midnight.svg) | ![彩条与复古电视](src/assets/golden.svg) |

三套主题都使用原创 SVG 插画和 CSS 图形。宽屏上，统计卡将标签与数字分行显示。窄屏上，统计卡缩小并保留三个关键数字，让时间轴有更多空间。点击封面或名称即可打开详情抽屉，在原页面编辑记录。

## 后续路线

- JSON 导入与导出
- 多用户登录和跨设备同步
- 更细的价格类型，例如原价、折后价、回血金额和订阅周期
- 年度统计和分类趋势图

## 许可证

本项目当前未附加额外开源许可证。部署、分享或二次发布前，请根据你的使用方式补充许可证和内容来源说明。
