'use strict';
/**
 * 自动创建处理器
 * 
 * 协调文档创建和用户设置流程
 * 处理会话管理和重定向响应
 */

import type {Request, Response} from 'express';
import log4js from 'log4js';
import randomString from '../utils/randomstring';
import {ErrorHandler, AppError} from '../utils/ErrorHandler';

const padManager = require('../db/PadManager');
const authorManager = require('../db/AuthorManager');
const logger = log4js.getLogger('AutoCreateHandler');

/**
 * 自动创建选项
 */
export interface AutoCreateOptions {
  padName: string;
  authorName: string;
  req: Request;
  res: Response;
}

/**
 * 自动创建结果
 */
export interface AutoCreateResult {
  success: boolean;
  padId?: string;
  authorId?: string;
  redirectUrl?: string;
  error?: string;
  errorCode?: number;
  errorId?: string;
}

/**
 * 自动创建处理器类
 * 
 * 提供静态方法用于执行自动创建文档和设置用户的流程
 */
export class AutoCreateHandler {
  /**
   * 执行自动创建流程
   * 
   * 协调文档创建、用户创建和会话设置的完整流程
   * 
   * @param options - 创建选项
   * @returns 创建结果，包含成功状态和重定向 URL
   */
  static async execute(options: AutoCreateOptions): Promise<AutoCreateResult> {
    const {padName, authorName, req, res} = options;
    const errorId = randomString(8);
    
    logger.info('开始执行自动创建流程', { 
      padName, 
      authorName, 
      errorId,
      ip: req.ip,
      userAgent: req.get('user-agent')
    });
    
    try {
      // 步骤 1: 获取或创建文档
      let padId: string;
      if (padName) {
        logger.debug('步骤 1: 创建或获取文档', { padName });
        padId = await this.getOrCreatePad(padName);
        logger.info('文档创建/获取成功', { padId, padName });
      } else {
        throw ErrorHandler.validationError('文档名称不能为空');
      }
      
      // 步骤 2: 获取或创建用户（如果提供了用户名）
      let authorId: string | undefined;
      if (authorName) {
        logger.debug('步骤 2: 创建或获取用户', { authorName });
        authorId = await this.getOrCreateAuthor(authorName);
        logger.info('用户创建/获取成功', { authorId, authorName });
        
        // 步骤 3: 设置会话信息
        logger.debug('步骤 3: 设置会话信息', { authorId, authorName });
        await this.setSessionInfo(req, authorId, authorName);
        logger.info('会话信息设置成功', { authorId, authorName });
      }
      
      // 步骤 4: 生成重定向 URL
      const redirectUrl = `/p/${padId}`;
      logger.info('自动创建流程完成', { 
        padId, 
        authorId, 
        redirectUrl,
        errorId 
      });
      
      return {
        success: true,
        padId,
        authorId,
        redirectUrl,
      };
    } catch (err: any) {
      // 处理 AppError
      if (err instanceof AppError) {
        ErrorHandler.logError(err, { padName, authorName, errorId });
        return {
          success: false,
          error: err.message,
          errorCode: err.statusCode,
          errorId: err.errorId,
        };
      }
      
      // 处理其他错误
      logger.error('自动创建流程失败', { 
        error: err.message,
        stack: err.stack,
        padName,
        authorName,
        errorId,
        ip: req.ip
      });
      
      return {
        success: false,
        error: ErrorHandler.getUserMessage(err),
        errorCode: err.statusCode || 500,
        errorId,
      };
    }
  }
  
  /**
   * 获取或创建文档
   * 
   * 如果文档已存在则返回现有文档的 ID
   * 如果文档不存在则创建新文档
   * 
   * @param padName - 文档名称
   * @returns Pad ID
   * @throws 如果文档名称无效或创建失败
   */
  static async getOrCreatePad(padName: string): Promise<string> {
    logger.debug('开始获取或创建文档', { padName });
    
    try {
      // 清理文档名称（使用 PadManager 的清理逻辑）
      const sanitizedPadId = await padManager.sanitizePadId(padName);
      logger.debug('文档名称清理完成', { 
        original: padName, 
        sanitized: sanitizedPadId 
      });
      
      // 检查文档是否已存在
      const exists = await padManager.doesPadExists(sanitizedPadId);
      if (exists) {
        logger.info('文档已存在，返回现有文档', { padId: sanitizedPadId });
      } else {
        logger.info('文档不存在，创建新文档', { padId: sanitizedPadId });
      }
      
      // 获取或创建文档
      // getPad 会自动处理文档不存在的情况，创建新文档
      const pad = await padManager.getPad(sanitizedPadId);
      
      logger.info('文档获取/创建成功', { padId: pad.id });
      return pad.id;
    } catch (err: any) {
      logger.error('获取或创建文档失败', { 
        padName,
        error: err.message,
        stack: err.stack
      });
      
      // 根据错误类型抛出适当的 AppError
      if (err.message && err.message.includes('invalid')) {
        throw ErrorHandler.validationError(`文档名称无效: ${err.message}`);
      } else if (err.message && (err.message.includes('database') || err.message.includes('connection'))) {
        throw ErrorHandler.databaseError('数据库操作失败', err);
      }
      
      throw ErrorHandler.internalError(`无法创建文档: ${err.message}`, err);
    }
  }
  
  /**
   * 获取或创建用户
   * 
   * 如果用户已存在则返回现有用户的 Author ID
   * 如果用户不存在则创建新用户
   * 
   * @param authorName - 用户名
   * @returns Author ID
   * @throws 如果用户名无效或创建失败
   */
  static async getOrCreateAuthor(authorName: string): Promise<string> {
    logger.debug('开始获取或创建用户', { authorName });
    
    try {
      // 使用用户名作为 mapper 来创建或获取 Author
      // createAuthorIfNotExistsFor 会自动处理用户不存在的情况
      const author = await authorManager.createAuthorIfNotExistsFor(
        authorName,
        authorName
      );
      
      logger.info('用户获取/创建成功', { 
        authorId: author.authorID,
        authorName 
      });
      
      return author.authorID;
    } catch (err: any) {
      logger.error('获取或创建用户失败', { 
        authorName,
        error: err.message,
        stack: err.stack
      });
      
      // 根据错误类型抛出适当的 AppError
      if (err.message && (err.message.includes('database') || err.message.includes('connection'))) {
        throw ErrorHandler.databaseError('数据库操作失败', err);
      }
      
      throw ErrorHandler.internalError(`无法创建用户: ${err.message}`, err);
    }
  }
  
  /**
   * 设置会话信息
   * 
   * 将用户信息存储到 Express Session 中
   * 用于在后续请求中保持用户身份
   * 
   * @param req - Express 请求对象
   * @param authorId - Author ID
   * @param authorName - 用户名
   * @throws 如果会话设置失败
   */
  static async setSessionInfo(
    req: Request,
    authorId: string,
    authorName: string
  ): Promise<void> {
    logger.debug('开始设置会话信息', { authorId, authorName });
    
    try {
      // 确保 session 对象存在
      if (!req.session) {
        logger.error('Session 未初始化');
        throw new Error('Session 未初始化');
      }
      
      // 设置用户信息到 session
      // 使用与现有系统兼容的结构
      (req.session as any).authorId = authorId;
      (req.session as any).authorName = authorName;
      
      // 获取用户的颜色 ID（用于编辑器显示）
      const colorId = await authorManager.getAuthorColorId(authorId);
      (req.session as any).colorId = colorId;
      
      logger.info('会话信息设置成功', { 
        authorId, 
        authorName,
        colorId,
        sessionId: req.sessionID
      });
    } catch (err: any) {
      logger.error('设置会话信息失败', { 
        authorId,
        authorName,
        error: err.message,
        stack: err.stack
      });
      
      throw ErrorHandler.internalError(`无法设置会话信息: ${err.message}`, err);
    }
  }
}
