# ConceptBase

一款本地运行的中英文概念图鉴。输入「灰色占位块」找到骨架屏，对照静态与扫光效果，再复制一段可修改的 AI 需求描述。

![ConceptBase 首页](docs/home.png)

首批收录 24 个概念、10 个集合。其中 16 个概念带可调演示，覆盖前端、视觉设计、3D 图形、游戏开发、后端和剧本创作。示例中的提示词是可复用的需求描述，内置交互由本项目代码实现。站点不会把搜索词或收藏发给 AI 服务。

## 运行

在仓库根目录运行。开发环境使用 Node.js 22、npm 和 rustup，Rust 版本见 [rust-toolchain.toml](rust-toolchain.toml)。SQLite 随 Rust 依赖编译，机器需要 C 编译环境。Windows 可使用 Visual Studio Build Tools 的 C++ 桌面开发组件。

~~~sh
npm ci
npm start
~~~

打开 [http://127.0.0.1:3210](http://127.0.0.1:3210)。首次启动时从 [data/seed.json](data/seed.json) 初始化 SQLite。之后直接使用数据库。服务仅监听本机回环地址。停止服务用 Ctrl+C。

- 按 Ctrl+K 或 ⌘K 聚焦搜索。支持名称、别名、日常描述、正文与直接所属集合名称。空格分隔的多个词必须同时匹配。
- 首页领域按钮切换单个范围。「筛选」支持多个集合取交集，包含各自子集合中的概念。
- 集合页可切换「本层成员」和「全部概念」。词条页标签只表示直接归属。
- 在「线框模型」中调节角度可查看 Three.js 实时渲染。没有 WebGL 2 时使用平面预览。
- 收藏、布局和主题存在当前浏览器的本地存储中。不同浏览器或端口各自独立。

### 本地开发

用两个终端分别运行 `cargo run --locked` 和 `npm run dev`，从 Vite 输出的地址访问热更新页面。Vite 默认代理 `/api` 到本机 3210 端口。发布构建使用 `npm run build` 和 `cargo build --release --locked`，从根目录启动 `target/release/conceptbase`，Windows 下为 `target\release\conceptbase.exe`。保留 `dist/` 和 `data/`。

| 环境变量 | 默认值 | 用途 |
| --- | --- | --- |
| `CONCEPTBASE_DB` | `data/conceptbase.sqlite` | 指定本地数据库文件，父目录须已存在 |
| `PORT` | `3210` | Rust HTTP 服务端口 |
| `CONCEPTBASE_URL` | `http://127.0.0.1:3210` | 浏览器测试目标 |

## 维护内容

首版通过文件和 Rust 命令维护，Web 提供只读浏览。建议从现有库导出一份备份，再复制一份进行编辑。以下为 PowerShell 示例，导出不会覆盖已有文件。

~~~powershell
cargo run --locked -- export .test-backup.json
Copy-Item -LiteralPath .test-backup.json -Destination .test-edit.json
# 编辑 .test-edit.json 后先校验
cargo run --locked -- check .test-edit.json
cargo run --locked -- import .test-edit.json
~~~

**导入会整体替换概念和集合快照**。缺少的条目会从当前库中移除。导入出错会回滚，成功后刷新页面。不要直接改 SQLite 表，以免检索和集合索引失去同步。要将维护好的初始内容共享给其他使用者，可单独更新 Git 中的种子文件。已初始化的本地库不会随种子文件自动覆盖。

- 概念须有 `id`、`name`、`summary`。ID 由英文字母、数字、连字符和下划线组成。第一个别名用于卡片英文副标题。名称可以改，已有 ID 请保持稳定。
- `examples` 可省略。`text` 的内容为文字，`image` 和 `link` 可引用 HTTPS 或根目录 `media/` 下的文件，如 `/media/demo.webp`。内置 `demo` 使用 [Preview.tsx](web/Preview.tsx) 中定义的演示名。新增交互演示需要注册对应前端组件。
- 增删标签只需增删集合 `items` 中对概念的引用。可以混排概念、子集合，多个集合可以引用同一成员。`home` 的直接成员组成首页导航。
- 移除直接成员不删除概念。删除概念时还需处理全部直接引用。校验会报告失效引用、同层重复和集合环路。

## 验证

~~~sh
cargo test --locked
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --release scale -- --ignored --nocapture
npm run build
npm run test:web
~~~

浏览器测试需要运行中的默认种子库与已安装的 Chrome。可设置 `BROWSER_CHANNEL=msedge` 使用 Edge。扩容测试单独创建临时 SQLite 数据库，不写入工作库。

更多说明见 [数据库和检索设计](docs/storage.md) 和 [产品需求 v0.2](PRD.md)。
