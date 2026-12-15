# Usque MASQUE Pro v6.31

**中文** | [English](./README_EN.md)

> 基于 Cloudflare WARP / MASQUE 的可视化注册、配置生成与多客户端转换工具。
> 支持 **Cloudflare Pages + Cloudflare Workers 双部署**：浏览器里一键注册 WARP / MASQUE、保存原生配置、生成多节点、Clash / Mihomo 智能分流、扫码订阅、免费落地多源合并，以及可选的 WARP 出口检测。全程不用写代码、不用买服务器，Cloudflare 免费版即可。

# 📺 视频教程 [点击查看](https://youtu.be/eRIjgiVHsbs)

# 📺 v6.17 视频教程 [点击查看](https://youtu.be/GREPEjjRQwc)

---

## 目录

- [功能一览](#功能一览)
- [快速开始（部署）](#快速开始部署)
- [使用教程](#使用教程)
- [高级功能](#高级功能)
- [项目原理](#项目原理)
- [目录结构](#目录结构)
- [升级项目](#升级项目)
- [常见问题](#常见问题)
- [安全与隐私](#安全与隐私)
- [重要说明](#重要说明)
- [推荐配置速查](#推荐配置速查)
- [更新日志](#更新日志)

---

## 功能一览

### 注册与配置

- **一键注册 WARP / MASQUE**：浏览器中完成设备注册、P-256 密钥生成、公钥 enroll，自动整理出原生 `config.json`。注册一次保存好，以后导入即可重复使用，不用每次重新注册。
- **原生配置作为唯一源文件**：`config.json` 含私钥与设备凭据，是以后重复使用的核心文件（请勿外传）。
- **账户库**：多个 WARP 账户存浏览器本地，一键切换，不用反复找文件。含私钥，只存本机浏览器，公用电脑不要用。

### 节点生成

- **多节点生成**：13 / 32 / 48（默认甜点）/ 64 / 100 / 自定义 1～500 个节点，精选 Endpoint × Port 组合、自动去重。节点越多客户端越卡，日常 48 个足够。
- **QUIC / H3 与 H2 两种模式**：H2 提供扩展地址池，适合生成大量候选节点测速筛选（已知入口优先 + 随机抽样，界面标注「未逐个验证」）。
- **端点池远程清单**：面板启动时读取仓库根目录的 `endpoints.json`（GitHub raw + jsdelivr 双源）覆盖内置端点池，失败自动回退内置；端点失效改这一个文件推送即可全网生效。面板显示池子更新日期与距今天数，超 30 天提示「池子较旧请留意」。
- **端点订阅兼容（v6.30）**：仓库根目录的 `endpoints-warp-ipv4.txt` / `endpoints-warp-ipv6.txt` 可直接给 usque-app 的端点订阅功能导入（面板端点池状态下方有复制按钮，走 jsdelivr 镜像）。只含官方精选入口，不含第三方中转。
- **SNI 候选池轮换**：开启后节点轮流使用不同 SNI，个别网络下能改善连通性；候选可自由编辑。SNI 默认 `speed.cloudflare.com`。

### 分流与客户端

- **Clash / Mihomo 智能分流**：自动生成 AI、YouTube、Emby、TikTok、Netflix、Disney+、Spotify、GitHub、Telegram、Google、Twitter / X、Instagram、Facebook、Apple、Microsoft、Steam、Xbox、PlayStation、Nintendo、Bilibili 等策略组 + MetaCubeX MRS 规则集。规则集与订阅源地址全部走 jsdelivr 镜像，国内拉得到；GitHub 默认走代理（不再默认直连）。
- **ChatGPT / OpenAI 简单模式**：默认 ChatGPT 走 DIRECT、其它国外流量走 WARP，避免共享出口被 ChatGPT 拒绝时整个配置不可用；可切换 AI 自动选择 / 地区优选 / PROXY / AI 策略组。
- **多格式输出**：原生 Usque `config.json`、Clash / Mihomo、Shadowrocket（小火箭）、sing-box、VLESS 本地桥接。
- **按入口分组测速**：「🚀 WARP自动」先在每个入口 IP 的小 url-test 组里选最快端口，再在组间选最快入口；全部分组 lazy 按需测速、间隔 300 秒、容差 50ms，节点不乱跳。

### 订阅与导入

- **扫码获取订阅**：生成配置后点「📱 扫码获取订阅」，手机扫码直接导入。订阅可选 24 小时 / 7 天 / 常驻三档：常驻的换配置只需在面板更新内容，链接不变；怀疑泄露可一键轮换链接，旧链接立即作废。需要一次性绑定 KV（见部署一节）。
- **恢复常驻订阅管理**：换浏览器 / 设备后粘贴以前的常驻链接即可恢复管理（更新 / 轮换 / 删除）。
- **全部已发订阅（部署者）**：设置过 `SUB_OWNER_KEY` 的部署者可查看本站发出的全部订阅（只显示档位、文件名、到期时间，不显示内容）并逐条复制或吊销。
- **分客户端一键导入**：生成订阅后按当前格式给出 Clash / Mihomo、Shadowrocket、sing-box、v2rayNG 的一键导入入口。
- **部署者口令与限流**：设置环境变量 `SUB_OWNER_KEY` 后，常驻订阅只有输对口令的浏览器能创建 / 更新 / 轮换 / 吊销（口令支持中文 / emoji），泄露的订阅链接本身不能改写或删除配置；后端内置单 IP 每小时 60 次订阅写入限制（绑定 KV 时注册接口同样限流）。

### 免费落地

- **免费落地多源合并**：主源 Au1rxx + 4 个公共源一起拉取测速竞速，哪个快用哪个；可关闭多源只用主源。
- **自定义源**：在「查看节点来源与说明」展开区每行填一个订阅地址（最多 10 个），与内置源一起拉取；也可以只用自定义源。
- 稳定模式的协议排除（Hysteria2 / TUIC / WireGuard / HTTP / SOCKS）对所有源一致生效。

### 其它

- **新手向导 + 演示模式**：面板顶部三步向导，完成自动打勾；没有账号可点「演示模式」用假数据体验全部生成效果（假配置不能真连接）。
- **面板新版本提示**：启动时查询 GitHub 最新 Release，有新版时顶部显示横幅，可按版本关闭提醒。
- **脱敏诊断导出**：生成只含版本、格式、端点、功能开关的文本（不含私钥与令牌），报错求助时发它即可。
- **链式出口**：填一个二级代理（HTTP / SOCKS5），流量先过 WARP 再从二级代理落地（仅 Clash 格式，设置默认折叠）。
- **WARP 出口检测**（高级，默认折叠）：通过本机 Mihomo 逐节点测出口 IP、国家、延迟、ChatGPT 可达性，输出 JSON / CSV 报告。

---

## 快速开始（部署）

两种部署方式任选其一，第一次用推荐 **Pages**（全程点鼠标，以后更新点一下同步）。

### 方式一：Cloudflare Pages（推荐）

**第 1 步：Fork 项目到你自己的 GitHub**

打开本仓库页面 → 点右上角 **Fork** → **Create fork**。

**第 2 步：在 Cloudflare 创建 Pages**

```text
Workers 和 Pages → 创建应用程序 → Pages → 连接到 Git → 选择你 Fork 的仓库
```

构建设置：

```text
生产分支：main
框架预设：无（None）
根目录：pages
构建命令：留空
构建输出目录：.
```

核心原则：**根目录必须指向 `pages/`，最终发布目录里 `index.html` 与 `_worker.js` 必须在根目录。** 点「保存并部署」，等一两分钟。

**第 3 步：验证部署成功**

部署完得到 `https://你的项目.pages.dev`：

- 打开首页能看到面板 = 静态页面正常
- 打开 `https://你的项目.pages.dev/api/health` 返回 `{"ok": true, ...}` = 接口正常

**（可选）绑定 KV，开启扫码订阅**

不用扫码订阅可以跳过，其它功能不受影响。只需设置一次：

```text
Pages 版：Cloudflare 控制台 → Workers 和 Pages → KV → 创建命名空间
        → 回到 Pages 项目 → 设置 → 绑定 → 添加 KV 命名空间
        → 变量名 SUB_KV（必须一字不差）→ 选择命名空间 → 保存并重新部署

Workers 版：npx wrangler kv namespace create SUB_KV 创建后，
        把 id 填进 workers/wrangler.jsonc 的 kv_namespaces（已备好注释模板），
        或在控制台给 Worker 绑定同名 SUB_KV，然后重新部署
```

没绑 KV 时点生成会直接提示未启用，不影响其它功能。

**（可选）加部署者口令**

站点只自己用可以跳过；想公开给别人用建议加：Pages 项目「设置 → 环境变量」添加 `SUB_OWNER_KEY`（任意一串只有你知道的口令），或 Workers 用 `npx wrangler secret put SUB_OWNER_KEY`。设置后常驻订阅只有输对口令的浏览器能创建 / 更新 / 轮换 / 吊销，访客只能建 24 小时 / 7 天订阅，不会把你的 KV 塞满。

### 方式二：Cloudflare Workers

**Windows 一键部署**：先装 Node.js LTS，进入 `workers/` 双击 `deploy-windows.bat`（自动跑 `npm install` → `npx wrangler login` → `npx wrangler deploy`，第一次会打开浏览器授权 Cloudflare）。

**Linux / macOS**：

```bash
cd workers/
chmod +x deploy-linux-macos.sh
./deploy-linux-macos.sh
```

**本地预览**：`npm install && npx wrangler dev`，打开 Wrangler 输出的本地地址。

部署后同样用首页 + `/api/health` 验证（地址是 `https://你的项目.workers.dev`）。

---

## 使用教程

### 首次使用

1. 打开你的项目网页（pages.dev 或 workers.dev），点击 **一键注册**。过程包括创建 WARP 设备、浏览器生成 P-256 MASQUE 密钥、Enroll 公钥、生成原生 `config.json`。
2. **注册成功后第一时间下载并保存 `usque-config.json`**。建议存在本机私人文件夹 / 加密备份 / 私人云盘；不要上传到 GitHub 公共仓库、公开网盘、公共频道、论坛或视频简介——里面包含 `private_key`、`access_token`、设备 id 等凭据。
3. 以后再打开网页不用重新注册：**导入 config.json → 修改设置 → 应用设置并重新生成** 即可。

### Clash / Mihomo（最推荐的使用方式）

**新手推荐设置**（第一次照抄即可）：

```text
节点数量：48（默认甜点）
网络 / 传输：QUIC / H3
Endpoint：IPv4 + IPv6 自动选择
Port：推荐端口
SNI：speed.cloudflare.com（默认）
DNS：Cloudflare + Google IPv4 + IPv6
MTU：1280（稳定档；速度档 1400）
规则模式：完整智能分流
自动测速：开启
策略组图标：开启
节点自动去重：开启
```

点「应用设置并重新生成」，顶部选择 **Clash / Mihomo**，下载 YAML。

**导入 Clash Verge Rev**：订阅 / 配置 → 导入本地配置 → 选择生成的 YAML → 启用配置，然后进入「代理」页就能看到地区优选、自动选择、AI、YouTube 等策略组，每个组可展开看原始 MASQUE 节点。

**自动测速**：「自动选择」用 `url-test` 按延迟筛选。推荐日常：PROXY / YouTube / Netflix / Telegram 都选自动选择；某个服务打不开时进对应策略组手动切换节点测试。

**免费落地节点（可选）**：想让 AI / 流媒体优先走免费公共节点时，在面板免费落地设置区：勾选「启用免费落地节点」（默认已开）→ 勾选落地国家（默认 US / JP / SG）→「多源合并」保持开启 →（可选）展开「📚 查看节点来源与说明」看全部 5 个内置源地址、在高亮框里填自己的订阅源 → 协议筛选保持「稳定优先」→ 重新生成并下载配置。导入客户端后每小时自动拉取最新节点并测速选最快，第一次导入节点较多、测活要等一会儿，属正常现象。只想用自己的源：关掉多源合并、取消全部国家勾选、只填自定义源即可。

### 扫码获取订阅（手机导入）

前提：已绑定 KV（变量名 `SUB_KV`，见部署一节，只需一次）。

1. 顶部选择 Clash / Mihomo 格式并生成配置（**必须先生成 Clash 格式**；停在原生 config.json 格式时面板会先弹防呆提示，原生 JSON 无法被 Clash 客户端导入）
2. 选订阅有效期：24 小时（默认）/ 7 天 / 常驻
3. 在下载配置区点「📱 扫码获取订阅（生成二维码）」
4. 手机用 Clash Verge / FlClash 扫码直接导入订阅（其它格式扫码得到下载链接，下下来再导入）
5. 常驻档换配置：在「我的常驻订阅」点「更新为当前配置」，客户端更新一次订阅就是新配置，不用重新扫码

注意：订阅链接包含 WARP 私钥，等同于凭据，只扫自己的设备，不要外传或截图发群。令牌为 192 位随机值、不可枚举；怀疑泄露点「轮换链接」，旧链接立即作废；常驻记录只存在当前浏览器本地存储里，换浏览器 / 设备用「恢复常驻订阅管理」粘贴旧链接恢复，或重新生成一条。

### 端点订阅（usque-app 导入）

usque-app 的端点订阅功能可以导入本项目的精选端点池 txt：

- IPv4：`https://cdn.jsdelivr.net/gh/KJGX66F/usque-custom-pro@main/endpoints-warp-ipv4.txt`
- IPv6：`https://cdn.jsdelivr.net/gh/KJGX66F/usque-custom-pro@main/endpoints-warp-ipv6.txt`

面板端点池状态下方有「复制 IPv4 / IPv6 订阅链接」按钮，复制后粘贴到 usque-app 导入即可。txt 内容由 `endpoints.json` 的精选组合生成，只含官方入口；更新端点仍是改 `endpoints.json` 并同步重新生成 txt，订阅链接不变。usque-app 侧的导入效果以你自己的设备实测为准。

### ChatGPT / OpenAI 简单模式

默认推荐：**ChatGPT / OpenAI → DIRECT，其它国外流量 → WARP / MASQUE**。规则把 chatgpt.com、openai.com 等关键域名单独处理，适合本地网络本身能访问 ChatGPT、但共享 WARP 出口被拒绝的情况。

DIRECT 仍打不开时，把「ChatGPT / OpenAI 出口」依次尝试：AI 自动选择 → 地区优选 → PROXY → AI 策略组。若 WARP 页面显示「Unable to load site / If you are using a VPN, try turning it off」，说明当前 WARP 出口不适合 ChatGPT；增加节点数量不一定能解决，因为多个入口可能仍对应同一类出口。

### 节点数量与 H2 扩展池

节点生成会自动去重：例如 7 个 Endpoint × 7 个 Port = 49 个唯一组合，即使目标选 64 也不会复制相同的 `Endpoint:Port` 凑数，网页会提示「唯一组合不足」。

想要 100～500 个候选：传输选 H2 / TCP、开启 H2 扩展地址池、端口选全部常用、节点数选 100 / 200 / 500。大量节点主要适合测速筛选，会增加客户端启动、测速和渲染压力，日常 48 个已经足够。

### 其它输出格式

**原生 Usque**：下载 `usque-config.json`，Windows 运行 SOCKS 示例：

```bash
usque.exe -c usque-config.json socks -b 127.0.0.1 -p 1080
```

**sing-box**：生成的配置走 `sing-box → 127.0.0.1:1080 SOCKS → Usque → WARP`，先启动 Usque（同上），再 `sing-box run -c sing-box-usque.json`。

**VLESS 本地桥接**：注意 Cloudflare MASQUE ≠ VLESS，本项目不伪造远程 VLESS 服务器。生成的是本地链：`VLESS 127.0.0.1:2081 → sing-box 本地 inbound → SOCKS 127.0.0.1:1080 → Usque → WARP`，链接地址是 `127.0.0.1:2081`，只能本机使用；没启动桥接服务时 v2rayN 测速显示 `-1` 是正常的。Windows 最简单方式：下载 config.json + vless-bridge.json + 一键启动 BAT，把 usque.exe 与 sing-box.exe 放同一目录，双击 BAT，再在 v2rayN 测 `127.0.0.1:2081`。

**Shadowrocket**：选择 Shadowrocket 生成对应格式；若客户端版本不识别相关字段，请优先使用 Clash / Mihomo，或确认客户端本身支持当前 MASQUE 配置。

---

## 高级功能

### WARP 出口国家检测

不是使用项目的必要条件，默认保持折叠。需要检查不同 MASQUE 节点实际对应的 WARP 出口时可用：网页可下载 `warp-egress-selector.py`、Windows 一键检测 BAT、出口偏好 JSON。

使用条件：Clash / Mihomo 已运行、Python 3、Mihomo Controller API 与 Mixed Proxy 可访问（默认 Controller `http://127.0.0.1:9090`、Mixed Proxy `http://127.0.0.1:7890`，端口或 Secret 不同时在网页里改成实际值）。

流程：隐藏「出口检测」策略组 → 脚本逐个切换 MASQUE 节点 → 通过本地代理查询真实出口 → 记录 IP / 国家 / 地区 / 城市 / PoP → 测试 ChatGPT HTTP 可达性 → 按偏好与延迟排序 → 设置「地区优选」节点。结果输出 `warp-egress-report-时间.json` / `.csv`。

### 链式出口

设置里填一个二级代理（HTTP / SOCKS5，可带账号密码），生成的 Clash 配置会多一个「⛓ 链式出口」节点：流量先过 WARP 再从二级代理落地。典型用法是填 Opera 浏览器代理凭据或本机 opera-proxy 地址（凭据需自备，本工具不提供 Opera 账号）。仅 Clash / Mihomo 格式生效。

---

## 项目原理

### 整体架构

**Pages 版**：静态页面由 Pages 直接提供，`/api/*` 由 `_worker.js` 处理（`_routes.json` 控制，静态页面不经过 API Worker）。浏览器本地生成 P-256 私钥，`POST /api/warp/*` 经 Worker 转发到 Cloudflare WARP 注册 API。

**Workers 版**：静态资源走 Workers Static Assets（`wrangler.jsonc` 配置 `assets` + `run_worker_first: ["/api/*"]`），`/api/*` 走 `src/worker.js` 转发到 WARP 注册 API。

### 注册原理

1. **创建设备**：浏览器生成注册所需随机信息，请求 `/api/warp/register`，Worker 只把固定格式请求转发到 WARP 注册接口。
2. **浏览器生成 P-256 MASQUE 密钥**：用 WebCrypto（ECDSA P-256 / secp256r1）本地生成，转成 Usque 所需的 SEC1 DER Base64 格式。**私钥在浏览器本地生成**，Worker enroll 时只需要公钥。
3. **Enroll MASQUE**：浏览器请求 `/api/warp/enroll`，Worker 把公钥提交给 WARP API，获取 MASQUE endpoint、endpoint public key、interface IPv4 / IPv6 与设备信息，浏览器把这些与本地私钥组合成 `usque-config.json`。

### MASQUE 多节点原理

生成的 13 / 32 / 48 / 64 / 100 / 500 个节点不是注册了那么多账户：同一套凭据 + 不同 Endpoint + 不同 Port = 多个 MASQUE 候选连接。因此节点数量 ≠ 账号数量 ≠ 独立出口数量 ≠ 独立流量额度；大量候选主要用于测速、自动选择、寻找当前网络更稳定的入口组合。

### WARP 入口与出口不是一回事

修改 Endpoint / Port / SNI 改变的是**如何进入 Cloudflare 网络**，不能保证把最终 WARP 出口强制切换成某个国家。本项目的「出口国家优选」是检测现有节点的真实出口、从已出现的出口中选更符合偏好的节点，不是强制 Cloudflare 生成指定国家出口。

---

## 目录结构

```text
usque-custom-pro/
│
├─ README.md / README_EN.md
├─ endpoints.json              # 端点池远程清单（面板启动时拉取）
├─ endpoints-warp-ipv4.txt     # usque-app 端点订阅（IPv4）
├─ endpoints-warp-ipv6.txt     # usque-app 端点订阅（IPv6）
│
├─ scripts/
│  ├─ sync-frontend.mjs       # pages/ → workers/ 同步（--check 供 CI 拦截漂移）
│  └─ check.mjs               # 零依赖检查：语法/同步/订阅接口/配置生成
│
├─ pages/
│  ├─ index.html
│  ├─ app.js
│  ├─ qrcode.js
│  ├─ style.css
│  ├─ usque-register.js
│  ├─ _worker.js
│  ├─ _routes.json
│  ├─ _headers
│  └─ warp-egress-selector.py
│
└─ workers/
   ├─ package.json
   ├─ wrangler.jsonc
   ├─ deploy-windows.bat
   ├─ deploy-linux-macos.sh
   ├─ src/
   │  └─ worker.js
   └─ public/
      ├─ index.html
      ├─ app.js
      ├─ qrcode.js
      ├─ style.css
      ├─ usque-register.js
      ├─ _headers
      └─ warp-egress-selector.py
```

---

## 升级项目

- **Fork + Pages 部署**：GitHub 打开你的 Fork → 点 **Sync fork** → **Update branch**，Cloudflare 自动重新部署，地址不变。
- **手动部署**：下载新版本覆盖本地 `pages/` 与 `workers/`，提交推送即可（GitHub Desktop：Commit to main → Push origin）。

注意：`pages/` 是唯一源，`workers/public/` 与 `workers/src/worker.js` 是生成拷贝。改完 `pages/` 后在仓库根目录运行 `node scripts/sync-frontend.mjs` 同步（不要直接改 `workers/` 里的拷贝）；`node scripts/check.mjs` 可本地跑全部检查（语法、双份同步、订阅接口、Clash 配置生成与 YAML 合法性），CI 也会自动跑。

---

## 常见问题

**1. `/api/health` 打不开**
先检查部署结构：Pages 根目录必须包含 `_worker.js`、`_routes.json`、`index.html`。首页正常但 API 404，通常是 Worker / 路由文件没部署到正确根目录。

**2. 注册提示 1015 / 429**
Cloudflare WARP 注册接口限流，项目会显示等待时间。不要连续点击注册，等倒计时结束再试一次。已保存 `config.json` 的用户无需重新注册。

**3. Clash 显示节点，但全部失败**
依次检查：网络 / 传输模式、Endpoint、Port、IPv4 / IPv6 可达性、UDP 是否可用、运营商是否限制 QUIC。QUIC 全部失败时尝试 H2 / TCP。

**4. 为什么节点很多，但出口 IP 一样？**
MASQUE 节点是 Cloudflare 入口候选，WARP IP 是最终出口；不同入口可以最终使用相同或相近的出口，属正常现象。

**5. ChatGPT 还是无法访问**
先把「ChatGPT / OpenAI 出口」设为 DIRECT 再测。DIRECT 正常而 WARP 不正常，说明问题在 WARP 出口，此时无需继续增加节点数量。

**6. VLESS 为什么是 `127.0.0.1`？**
这是本地协议桥接，不是远程 VLESS。必须同时运行 Usque SOCKS `127.0.0.1:1080` 与 sing-box VLESS `127.0.0.1:2081`，否则 v2rayN 显示 `-1`。

**7. 为什么分流组节点很多？**
原始 MASQUE 节点会加入主要服务策略组，方便自动测速、手动切换和排查单个服务可达性。生成 64 个节点时每个组可能有六十多个选项，属预期行为。

**8. 500 节点是不是速度更快？**
不是，只是更多候选入口，可能帮助找到更低延迟 / 更稳定端口 / 更适合当前网络的入口，但也会增加测速时间、内存占用、渲染压力和配置体积。日常推荐 48 个。

**9. 扫码获取订阅提示「未启用 SUB_KV」**
扫码功能需要把配置临时存到你自己的 Cloudflare KV。按部署一节绑定变量名为 `SUB_KV` 的 KV 命名空间并重新部署即可，其它功能不受影响。

**10. 订阅链接打不开 / 已过期**
24 小时 / 7 天档到期后客户端拉取会 404；常驻档不会过期，若也 404 多半是被轮换 / 删除过，或 KV 被手动清掉。回面板重新生成一条即可；不想再遇到过期，生成时选「常驻」。

**11. 自定义源填了，但没有多出节点**
按顺序检查：地址是否 http(s) 开头、每行一个（重复行自动去掉）→ 填完有没有点「应用设置并重新生成」并重新导入配置 → 客户端里看「免费落地自动 / AI / 流媒体」总组（自定义源不进国家组）→ 源本身不可用时会被跳过，其它源不受影响。

**12. 开了多源合并后节点特别多、第一次测速很久**
正常现象：5 个源合并后候选可达数千个，客户端第一次要逐个测活。等第一轮完成即可；日常嫌多可关掉多源合并只用主源 Au1rxx，或在客户端只用自动优选组。

---

## 安全与隐私

- **私钥本地生成**：MASQUE P-256 私钥由浏览器 WebCrypto 本地生成，Worker 只拿到公钥。
- **固定上游**：Worker 只用于项目需要的 WARP 注册接口，不作为通用代理。
- **Same-Origin 检查**：API 检查来源，拒绝明显跨站请求；并对 JSON 大小和字段格式做校验。
- **默认不保存凭据**：默认不使用 KV / D1 / R2 / localStorage / sessionStorage 保存 Usque 私钥或账户凭据。唯一例外是扫码订阅：只有你主动点击生成时，配置才存入**你自己项目绑定的 KV**；24 小时 / 7 天档到期自动删除，常驻档保留到你删除或轮换为止；令牌为 192 位随机值，无法枚举。
- **自己保护 config.json**：下载到本机后由你自行保管。建议把以下内容加入 `.gitignore`：

```gitignore
node_modules/
.wrangler/
.dev.vars
.env
*.log

usque-config.json
warp-egress-report-*.json
warp-egress-report-*.csv
```

---

## 重要说明

1. 本项目是 **WARP / MASQUE 配置与客户端转换工具**，不是 VPN 服务提供商。
2. Endpoint 数量增加不等于拥有更多独立 WARP 账户或独立出口。
3. 普通 WARP 无法通过本项目保证指定最终出口国家。
4. 流媒体、AI、网站可达性会受到出口 IP、地区、运营商、服务商策略等影响，不能保证永久解锁。
5. H2 扩展池中的大量地址是候选连接，需要实际测速，不代表全部可用。
6. VLESS 输出属于**本地桥接**，不是把 MASQUE 直接转换成远程 VLESS 服务器。
7. 请遵守所在地法律法规、Cloudflare 服务条款及所访问服务的使用规则。

---

## 推荐配置速查

| 场景 | 设置 |
|---|---|
| 新手日常 | 节点 48 · QUIC / H3 · 完整智能分流 · 自动测速开 · ChatGPT 走 DIRECT |
| 多测速一些入口 | 节点 64 · QUIC / H3 · 端口全部常用 · 自动测速开 |
| 生成 100～500 候选 | H2 / TCP · H2 扩展池开 · 节点 100 / 200 / 500 · 用途：批量测速筛选 |
| ChatGPT 无法访问 | 第一选择 DIRECT → 第二选择 AI 自动选择 → 第三选择高级 WARP 出口检测 |
| 用免费落地节点 | 免费落地开 · 国家 US / JP / SG · 多源合并开（节点多）或关（只用 Au1rxx）· 协议筛选稳定优先 · 自定义源按需填 |

一句话流程：**部署 Pages / Workers → 首次注册并保存 config.json → 以后导入 config.json → 设置节点 / SNI / DNS / 分流 → 生成 Clash / Mihomo → 导入客户端（或扫码订阅直接导入手机）→ 自动测速并使用。**

---

## 更新日志

- **v6.31（2026-12-13）**：代码检查与优化——修复「ChatGPT / OpenAI 出口」「其它 AI 服务」设置读了却没写进 Clash 规则的问题（默认 DIRECT 此前实际不生效），AI 专用测速组真正生成，自定义 IP 规则接入规则表；修复 CSP `connect-src` 只允许同源、把端点池远程清单与新版本检查全部拦掉的问题，静态资源改为可缓存（带版本参数）；订阅接口堵住 `tier=constructor` 之类原型链绕过（此前可绕过部署者口令建永不过期订阅），设置口令后更新 / 吊销也需口令；出口检测脚本按当前策略组名重写（旧组名已不存在，此前逐节点全失败），检测后恢复原选择、无节点探测成功时不乱改配置；新增同步脚本与零依赖检查 + CI，Pages/Workers 两份拷贝不再靠手工同步。
- **v6.30（2026-12-05）**：端点订阅兼容——新增 `endpoints-warp-ipv4.txt` / `endpoints-warp-ipv6.txt`（usque-app 可直接导入，面板有复制按钮）；端点池状态显示更新日期与距今天数，超 30 天提示池子较旧。
- **v6.29（2026-11-19）**：GitHub 不再默认直连（微软服务组首选改成节点选择）；规则集、免费落地订阅、sing-box 规则集与图标地址全部改走 jsdelivr 镜像；修复 sing-box 引用的不存在的 `geoip-private.srs`（改走 `geosite-private` + 内置私网 IP 段规则）。
- **v6.28**：修复中文部署者口令——含中文 / emoji / 全角字符的口令改为 base64 编码进请求头，后端解码比对；纯英文数字口令行为不变，新旧版本互相兼容。
- **v6.27**：延迟导向默认调优——默认入口 162.159.198.2:443 优先，SNI 默认改 `speed.cloudflare.com`，节点数默认甜点 48，测速改 lazy 按需（间隔 300 秒、容差 50ms），「WARP自动」按入口 IP 分组两级优选，H2 扩展池改已知优先 + 随机抽样，MTU 标注稳定档 1280 / 速度档 1400。
- **v6.26**：面板新版本提示（查 GitHub 最新 Release）、新手向导 + 演示模式、SNI 候选池轮换、脱敏诊断导出、端点池双源读取（raw + jsdelivr）、英文 README、打 Tag 自动建 Release 的 Actions 工作流。
- **v6.25**：账户库、恢复常驻订阅管理、全部已发订阅列表（部署者口令门）、分客户端一键导入 deeplink、端点池远程清单、链式出口。
- **v6.24**：公开部署保护——部署者口令 `SUB_OWNER_KEY` 与频率限制。
- **v6.23**：原生格式下生成订阅先弹防呆提示。
- **v6.22**：订阅可选 24 小时 / 7 天 / 常驻三档，常驻可更新内容、轮换吊销。
- **v6.21**：扫码获取订阅（需一次性绑定 KV）。
- **v6.18**：免费落地多源合并（Au1rxx + 4 个公共源，可加自定义源）。
