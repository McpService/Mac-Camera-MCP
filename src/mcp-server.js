/**
 * MCP 服务器实现
 * 使用 @modelcontextprotocol/sdk 的新 API (McpServer)
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  takePhoto,
  startRecording,
  listCameras,
  checkDependencies,
  cleanupOldFiles
} from './camera.js';

/**
 * 创建 MCP 相机服务器
 */
export function createCameraServer() {
  const server = new McpServer(
    {
      name: 'node-camera-mcp',
      version: '1.0.0'
    },
    {
      capabilities: {
        tools: {},
        resources: {}
      }
    }
  );

  // 注册拍照工具
  server.registerTool('take_photo', {
    title: '拍照',
    description: '使用摄像头拍照并保存为图片文件',
    inputSchema: {
      type: 'object',
      properties: {
        outputDir: {
          type: 'string',
          description: '输出目录路径（可选，默认 ./output）'
        },
        filename: {
          type: 'string',
          description: '输出文件名（可选，默认使用时间戳）'
        },
        cameraIndex: {
          type: 'number',
          description: '摄像头索引（可选，默认 0）'
        },
        width: {
          type: 'number',
          description: '图片宽度（可选，默认 1920）'
        },
        height: {
          type: 'number',
          description: '图片高度（可选，默认 1080）'
        }
      }
    }
  }, async (args) => {
    try {
      const result = await takePhoto(args || {});
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              success: false,
              error: error.message
            }, null, 2)
          }
        ],
        isError: true
      };
    }
  });

  // 注册录像工具
  server.registerTool('record_video', {
    title: '录像',
    description: '使用摄像头录制视频并保存为 MP4 文件',
    inputSchema: {
      type: 'object',
      properties: {
        outputDir: {
          type: 'string',
          description: '输出目录路径（可选，默认 ./output）'
        },
        filename: {
          type: 'string',
          description: '输出文件名（可选，默认使用时间戳）'
        },
        cameraIndex: {
          type: 'number',
          description: '摄像头索引（可选，默认 0）'
        },
        duration: {
          type: 'number',
          description: '录制时长（秒），0 表示立即返回（需要外部控制停止）'
        },
        fps: {
          type: 'number',
          description: '帧率（可选，默认 30）'
        },
        quality: {
          type: 'string',
          enum: ['ultrafast', 'fast', 'medium', 'slow'],
          description: '视频质量预设（可选，默认 medium）'
        }
      }
    }
  }, async (args) => {
    try {
      const result = await startRecording(args || {});
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }
        ]
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              success: false,
              error: error.message
            }, null, 2)
          }
        ],
        isError: true
      };
    }
  });

  // 注册列出摄像头工具
  server.registerTool('list_cameras', {
    title: '列出摄像头',
    description: '列出系统可用的摄像头设备',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }, async () => {
    const cameras = await listCameras();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            cameras,
            count: cameras.length
          }, null, 2)
        }
      ]
    };
  });

  // 注册检查依赖工具
  server.registerTool('check_dependencies', {
    title: '检查依赖',
    description: '检查系统依赖（imagesnap、ffmpeg）是否已安装',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }, async () => {
    const deps = await checkDependencies();
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(deps, null, 2)
        }
      ]
    };
  });

  // 注册清理文件工具
  server.registerTool('cleanup_files', {
    title: '清理文件',
    description: '清理指定时间之前的旧文件',
    inputSchema: {
      type: 'object',
      properties: {
        outputDir: {
          type: 'string',
          description: '输出目录路径（可选，默认 ./output）'
        },
        maxAge: {
          type: 'number',
          description: '文件最大保留时间（小时），默认 24 小时'
        }
      }
    }
  }, async (args) => {
    const { outputDir, maxAge = 24 } = args || {};
    const result = await cleanupOldFiles(outputDir, maxAge);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  });

  // 注册资源
  server.registerResource('camera-info', 'camera://info', {
    title: '相机信息',
    description: '系统相机设备信息和依赖状态',
    mimeType: 'application/json'
  }, async (uri) => {
    const [cameras, dependencies] = await Promise.all([
      listCameras(),
      checkDependencies()
    ]);

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify({
            cameras,
            dependencies
          }, null, 2)
        }
      ]
    };
  });

  return server;
}

/**
 * 启动 MCP 服务器
 */
export async function startServer() {
  const server = createCameraServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);

  console.error('[MCP Server] 相机服务已启动，使用 stdio 传输');

  return server;
}
