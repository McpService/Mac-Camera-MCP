/**
 * 相机功能模块
 * 提供拍照和录像功能，适用于 macOS 系统
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const execAsync = promisify(exec);

// 获取当前文件所在目录
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 默认输出目录
const DEFAULT_OUTPUT_DIR = join(__dirname, '..', 'output');

/**
 * 确保输出目录存在
 */
function ensureOutputDir(outputDir) {
  const dir = outputDir || DEFAULT_OUTPUT_DIR;
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * 生成带时间戳的文件名
 * @param {string} extension - 文件扩展名
 * @returns {string} - 带时间戳的文件名
 */
function generateFilename(extension) {
  const now = new Date();
  const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
  return `${timestamp}.${extension}`;
}

/**
 * 检测系统是否安装了 imagesnap
 * @returns {Promise<boolean>}
 */
async function checkImagesnap() {
  try {
    await execAsync('which imagesnap');
    return true;
  } catch {
    return false;
  }
}

/**
 * 检测系统是否安装了 ffmpeg
 * @returns {Promise<boolean>}
 */
async function checkFFmpeg() {
  try {
    await execAsync('which ffmpeg');
    return true;
  } catch {
    return false;
  }
}

/**
 * 获取系统可用的摄像头列表
 * @returns {Promise<string[]>} - 摄像头列表
 */
export async function listCameras() {
  try {
    // 使用 ffmpeg 获取摄像头列表
    const { stdout, stderr } = await execAsync('ffmpeg -f avfoundation -list_devices true -i "" 2>&1 || true');
    const cameras = [];
    const output = stdout + stderr;

    const lines = output.split('\n');
    let capturing = false;

    for (const line of lines) {
      if (line.includes('AVFoundation video devices:')) {
        capturing = true;
        continue;
      }
      if (capturing) {
        if (line.includes('AVFoundation audio devices:')) {
          break;
        }
        // 匹配格式：[0] Device Name 或 [0] "Device Name"
        const match = line.match(/\[(\d+)\]\s*(.+)/);
        if (match) {
          cameras.push({
            index: parseInt(match[1]),
            name: match[2].trim().replace(/^["']|["']$/g, '')
          });
        }
      }
    }

    return cameras;
  } catch (error) {
    throw new Error(`获取摄像头列表失败：${error.message}`);
  }
}

/**
 * 拍照功能
 * @param {Object} options - 拍照选项
 * @param {string} options.outputDir - 输出目录
 * @param {string} options.filename - 输出文件名（可选）
 * @param {number} options.cameraIndex - 摄像头索引（可选，默认 0）
 * @param {number} options.width - 图片宽度（可选）
 * @param {number} options.height - 图片高度（可选）
 * @returns {Promise<Object>} - 拍照结果
 */
export async function takePhoto(options = {}) {
  const {
    outputDir,
    filename,
    cameraIndex = 0,
    width = 1920,
    height = 1080
  } = options;

  const dir = ensureOutputDir(outputDir);
  const outputFile = filename || generateFilename('jpg');
  const outputPath = join(dir, outputFile);

  // 检查 imagesnap 是否可用
  const hasImagesnap = await checkImagesnap();
  
  if (hasImagesnap) {
    // 使用 imagesnap 拍照
    try {
      const cameraDevice = cameraIndex !== undefined ? `-d ${cameraIndex}` : '';
      await execAsync(`imagesnap ${cameraDevice} -w 1 "${outputPath}"`);
      
      return {
        success: true,
        path: outputPath,
        filename: outputFile,
        message: '拍照成功',
        method: 'imagesnap'
      };
    } catch (error) {
      // imagesnap 失败，尝试使用 ffmpeg
      return await takePhotoWithFFmpeg(outputPath, cameraIndex, width, height);
    }
  } else {
    // 使用 ffmpeg 拍照
    return await takePhotoWithFFmpeg(outputPath, cameraIndex, width, height);
  }
}

/**
 * 使用 ffmpeg 拍照
 */
async function takePhotoWithFFmpeg(outputPath, cameraIndex, width, height) {
  const hasFFmpeg = await checkFFmpeg();

  if (!hasFFmpeg) {
    throw new Error('未找到可用的拍照工具。请安装 imagesnap (brew install imagesnap) 或 ffmpeg (brew install ffmpeg)');
  }

  try {
    // 使用 ffmpeg 截取单帧，添加 -framerate 参数以支持设备
    await execAsync(
      `ffmpeg -f avfoundation -framerate 30 -i "${cameraIndex}:0" ` +
      `-frames:v 1 -q:v 2 -s ${width}x${height} "${outputPath}" -y 2>&1`
    );

    return {
      success: true,
      path: outputPath,
      filename: outputPath.split('/').pop(),
      message: '拍照成功',
      method: 'ffmpeg'
    };
  } catch (error) {
    throw new Error(`拍照失败：${error.message}`);
  }
}

/**
 * 录像功能
 * @param {Object} options - 录像选项
 * @param {string} options.outputDir - 输出目录
 * @param {string} options.filename - 输出文件名（可选）
 * @param {number} options.cameraIndex - 摄像头索引（可选，默认 0）
 * @param {number} options.duration - 录制时长（秒），0 表示手动停止
 * @param {number} options.fps - 帧率（可选，默认 30）
 * @param {string} options.quality - 质量 preset (ultrafast, fast, medium, slow)
 * @returns {Promise<Object>} - 录像结果
 */
export async function startRecording(options = {}) {
  const {
    outputDir,
    filename,
    cameraIndex = 0,
    duration = 0,
    fps = 30,
    quality = 'medium'
  } = options;

  const dir = ensureOutputDir(outputDir);
  const outputFile = filename || generateFilename('mp4');
  const outputPath = join(dir, outputFile);

  const hasFFmpeg = await checkFFmpeg();
  
  if (!hasFFmpeg) {
    throw new Error('录像需要 ffmpeg。请安装：brew install ffmpeg');
  }

  // 构建 ffmpeg 命令
  let command = `ffmpeg -f avfoundation -framerate ${fps} -i "${cameraIndex}:0" `;
  command += `-t ${duration} -r ${fps} -preset ${quality} -c:v libx264 -pix_fmt yuv420p "${outputPath}" -y`;

  try {
    await execAsync(command);

    return {
      success: true,
      path: outputPath,
      filename: outputFile,
      message: duration > 0 ? `录制 ${duration} 秒视频成功` : '录制视频成功',
      duration: duration,
      method: 'ffmpeg'
    };
  } catch (error) {
    throw new Error(`录像失败：${error.message}`);
  }
}

/**
 * 获取系统依赖检查状态
 * @returns {Promise<Object>}
 */
export async function checkDependencies() {
  const [hasImagesnap, hasFFmpeg] = await Promise.all([
    checkImagesnap(),
    checkFFmpeg()
  ]);

  return {
    imagesnap: {
      installed: hasImagesnap,
      installCommand: 'brew install imagesnap',
      description: '用于快速拍照'
    },
    ffmpeg: {
      installed: hasFFmpeg,
      installCommand: 'brew install ffmpeg',
      description: '用于拍照和录像'
    },
    ready: hasImagesnap || hasFFmpeg
  };
}

/**
 * 清理旧的输出文件
 * @param {string} outputDir - 输出目录
 * @param {number} maxAge - 最大保留时间（小时）
 * @returns {Promise<Object>}
 */
export async function cleanupOldFiles(outputDir, maxAge = 24) {
  const dir = outputDir || DEFAULT_OUTPUT_DIR;
  
  if (!existsSync(dir)) {
    return { success: true, message: '输出目录不存在，无需清理', deleted: 0 };
  }

  const { readdir, stat, unlink } = await import('fs/promises');
  const files = await readdir(dir);
  const now = Date.now();
  const maxAgeMs = maxAge * 60 * 60 * 1000;
  let deleted = 0;

  for (const file of files) {
    const filePath = join(dir, file);
    try {
      const stats = await stat(filePath);
      if (now - stats.mtimeMs > maxAgeMs) {
        await unlink(filePath);
        deleted++;
      }
    } catch {
      // 忽略无法访问的文件
    }
  }

  return {
    success: true,
    message: `清理完成，删除了 ${deleted} 个文件`,
    deleted
  };
}
