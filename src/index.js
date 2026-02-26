#!/usr/bin/env node

/**
 * NodeCameraMCP - Node.js MCP 相机服务
 *
 * 提供拍照和录像功能的 MCP (Model Context Protocol) 服务
 * 使用 stdio 传输方式与客户端通信
 *
 * @example
 * // 直接运行
 * node src/index.js
 *
 * // 使用 npx 运行
 * npx camera-mcp
 *
 * // Claude Desktop 配置
 * {
 *   "mcpServers": {
 *     "camera-mcp": {
 *       "command": "npx",
 *       "args": ["camera-mcp"]
 *     }
 *   }
 * }
 */

import { startServer } from './mcp-server.js';

/**
 * 记录日志到标准错误
 * 使用 stderr 避免干扰 stdout 的 JSON-RPC 通信
 *
 * @param {string} message - 日志消息
 */
function log(message) {
  const timestamp = new Date().toISOString();
  process.stderr.write(`[${timestamp}] ${message}\n`);
}

// 处理未捕获的异常
process.on('uncaughtException', (error) => {
  log(`未捕获的异常：${error.message}`);
  console.error(error);
  process.exit(1);
});

// 处理未捕获的 Promise 拒绝
process.on('unhandledRejection', (reason, promise) => {
  log(`未捕获的 Promise 拒绝：${reason}`);
  process.exit(1);
});

// 处理进程退出信号
process.on('SIGINT', () => {
  log('收到 SIGINT 信号，正在关闭...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('收到 SIGTERM 信号，正在关闭...');
  process.exit(0);
});

// 主函数
async function main() {
  try {
    log('正在启动 NodeCameraMCP 服务...');

    await startServer();

    log('服务已就绪，等待请求...');

    // 保持进程运行
    // MCP 服务器通过 stdio 与客户端通信，不需要额外的监听
  } catch (error) {
    log(`启动失败：${error.message}`);
    process.exit(1);
  }
}

// 启动服务
main();
