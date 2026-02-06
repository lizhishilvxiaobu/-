# 十秒视频交互 Demo (Web3 版)

这是一个视频交互网页 Demo，集成了 Web3 钱包连接和支付功能。

## 功能特性
1.  **视频交互**: 播放到指定时间点暂停，根据用户选择跳转不同结局。
2.  **Web3 支付**: 支持 MetaMask, OKX Wallet, Binance Wallet。
3.  **多结局**:
    *   **卖飞篇**: 23秒 - 29秒
    *   **踏空篇**: 30秒 - 34秒
    *   **割肉篇**: 35秒 - 结尾

## 文件说明
*   `index.html`: 网页主文件。
*   `script.js`: 核心逻辑 (视频控制 + Web3 交互)。
*   `style.css`: 样式文件。
*   `1290752705-1-192.mp4`: 视频源文件。
*   `vercel.json`: Vercel 部署配置文件。

## 本地运行
由于涉及 Web3 钱包连接，**不能直接双击 index.html 打开** (file:// 协议会被钱包插件拦截)。

**推荐方式**:
1.  安装 VS Code 插件 "Live Server"。
2.  右键 `index.html` -> "Open with Live Server"。

或者使用 Python:
```bash
python -m http.server
```
访问 `http://localhost:8000`

## 线上部署 (推荐 Vercel)

最简单的方法是使用 Vercel 进行免费托管：

1.  注册一个 [Vercel](https://vercel.com/) 账号。
2.  安装 `Vercel CLI` 或者直接在网页端操作：
    *   **网页端**: 将整个项目文件夹推送到 GitHub，然后在 Vercel 导入该仓库。
    *   **拖拽上传**: 部分托管平台支持拖拽文件夹上传。
3.  部署完成后，你会获得一个 `https://your-project.vercel.app` 的域名。
4.  **重要**: 访问该 HTTPS 域名，钱包插件即可正常工作。
