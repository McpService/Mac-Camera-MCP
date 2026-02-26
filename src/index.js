#!/usr/bin/env node

/**
 * NodeCameraMCP - Node.js MCP 相机服务
 * 
 * 提供拍照和录像功能的 MCP (Model Context Protocol) 服务
 * 使用 stdio 传输方式与客户端通信
 */

import { startServer } from './mcp-server.js';

// 处理未捕获的异常
process.on('uncaughtException', (error) => {
  console.error('[Fatal Error] 未捕获的异常:', error);
  process.exit(1);
});

// 处理未捕获的 Promise 拒绝
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Fatal Error] 未捕获的 Promise 拒绝:', reason);
  process.exit(1);
});

// 处理进程退出信号
process.on('SIGINT', () => {
  console.error('[MCP Server] 收到 SIGINT 信号，正在关闭...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.error('[MCP Server] 收到 SIGTERM 信号，正在关闭...');
  process.exit(0);
});

// 主函数
async function main() {
  try {
    console.error('[MCP Server] 正在启动 NodeCameraMCP 服务...');
    
    const server = await startServer();
    
    console.error('[MCP Server] 服务已就绪，等待请求...');
    
    // 保持进程运行
    // MCP 服务器通过 stdio 与客户端通信，不需要额外的监听
  } catch (error) {
    console.error('[MCP Server] 启动失败:', error);
    process.exit(1);
  }
}

// 启动服务
main();
