/**
 * MCP 服务器实现
 * 实现 Model Context Protocol 标准协议
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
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
  const server = new Server(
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

  // 注册工具列表处理
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'take_photo',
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
        },
        {
          name: 'record_video',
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
        },
        {
          name: 'list_cameras',
          description: '列出系统可用的摄像头设备',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        },
        {
          name: 'check_dependencies',
          description: '检查系统依赖（imagesnap、ffmpeg）是否已安装',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        },
        {
          name: 'cleanup_files',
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
        }
      ]
    };
  });

  // 注册工具调用处理
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'take_photo': {
          const result = await takePhoto(args || {});
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2)
              }
            ]
          };
        }

        case 'record_video': {
          const result = await startRecording(args || {});
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2)
              }
            ]
          };
        }

        case 'list_cameras': {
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
        }

        case 'check_dependencies': {
          const deps = await checkDependencies();
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(deps, null, 2)
              }
            ]
          };
        }

        case 'cleanup_files': {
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
        }

        default:
          throw new Error(`未知工具：${name}`);
      }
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

  // 注册资源列表处理
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return {
      resources: [
        {
          uri: 'camera://info',
          name: '相机信息',
          description: '系统相机设备信息和依赖状态',
          mimeType: 'application/json'
        }
      ]
    };
  });

  // 注册资源读取处理
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;

    if (uri === 'camera://info') {
      const [cameras, dependencies] = await Promise.all([
        listCameras(),
        checkDependencies()
      ]);

      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify({
              cameras,
              dependencies
            }, null, 2)
          }
        ]
      };
    }

    throw new Error(`未知资源：${uri}`);
  });

  // 错误处理
  server.onerror = (error) => {
    console.error('[MCP Server Error]', error);
  };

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
