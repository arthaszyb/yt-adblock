# YT Ad Shield（个人自用）

Chrome MV3 扩展，屏蔽 YouTube 视频广告和信息流广告。不需要任何权限，也不拦截任何网络请求。

## 安装
0. 到 [Releases](https://github.com/arthaszyb/yt-adblock/releases/latest) 下载 `yt-adblock-vX.Y.Z.zip`，解压到固定位置（之后不要删除或移动）
1. 打开 `chrome://extensions`，打开右上角「开发者模式」
2. 点「加载已解压的扩展程序」，选择本目录（含 `manifest.json` 的那层）
3. 已经打开的 YouTube 标签页要刷新一次

更新：下载新版 zip 解压覆盖原文件夹，在扩展页点刷新图标，再刷新 YouTube 页面。

发布新版（维护者）：改 `manifest.json` 的 `version`，提交后打同名 tag 推送即可，例如 `git tag v0.1.1 && git push origin v0.1.1`，GitHub Actions 会自动构建 zip 并创建 Release。

## 原理（为什么不容易被检测）
| 层 | 文件 | 做法 |
|---|---|---|
| 1. 数据层（主力） | `src/inject.js` | 在页面主环境（MAIN world）里，赶在 YouTube 脚本之前接管 `JSON.parse`、`Response.prototype.json`，以及 `ytInitialPlayerResponse` / `ytInitialData`，把 `adPlacements`、`adSlots`、`playerAds`、`adBreakHeartbeatParams`、信息流广告条目和「禁止使用广告拦截器」弹窗数据删掉。播放器会以为这个视频本来就没有广告 |
| 2. 兜底跳过 | `src/content.js` | 播放器一旦出现 `ad-showing`，就静音、16 倍速播放；短广告（≤120 秒）直接跳到结尾，并点跳过按钮。广告结束后恢复原来的音量和倍速。如果检测弹窗还是出现了，就把它移除并继续播放 |
| 3. 外观 | `src/cosmetic.css` | 隐藏残留的空广告容器 |

降低被检测风险的设计：
- **不拦截网络请求**（不用 DNR / webRequest）。YouTube 会用诱饵请求（比如 `ad_status.js`）判断请求有没有被拦，所以全部照常加载，只在解析后改数据。
- 被替换的函数用 Proxy 包装，`name`、`length` 和原来一样，`toString()` 仍返回 `function parse() { [native code] }`。
- 服务端插入的广告（SSAI）在 `<video>` 里就是整段节目，所以只倍速、不跳转，避免把正片也跳过。

## 调试
在 YouTube 页面的控制台执行 `localStorage.ytab_debug = '1'`，然后刷新，可以看到 `[ytab] pruned N ad node(s) via ...` 日志。

## 已知局限（如实说明）
- 这是一场猫鼠游戏。YouTube 改了字段名或检测方式之后，可能会：广告重新出现；出现弹窗（会被自动移除，但控制台会提示）；被人为加载延迟；或在播放器内显示错误页（这种救不回来）。出现这些情况就要更新 `AD_KEYS` / `AD_RENDERERS` 等列表，可以参考 uBlock Origin 的 `quick-fixes` 过滤器最近的改动。
- 有些检测手段这里没处理：检查调用栈里的 `chrome-extension://` 痕迹、测量隐藏元素尺寸等。
- 服务端插入广告时只能静音倍速，没法做到完全无感。
- 本仓库的测试是**用伪造的 YouTube 页面验证机制**（见下文），还没有在真实 YouTube 上验证。

## 测试
`test/run.sh`：在本机启动 HTTPS 服务器，把 `www.youtube.com` 解析到本机，用 Chromium 加载扩展，检查以下几项：初始数据被清理、fetch/JSON.parse 被清理、`toString` 伪装生效、广告状态下静音倍速及结束后恢复、弹窗被移除。需要全局安装 Playwright 和 Chromium。
