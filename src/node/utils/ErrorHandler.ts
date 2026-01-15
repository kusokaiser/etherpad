'use strict';
/**
 * 错误处理工具
 * 
 * 提供统一的错误处理和日志记录功能
 */

import log4js from 'log4js';
import randomString from './randomstring';

const logger = log4js.getLogger('ErrorHandler');

/**
 * 错误类型枚举
 */
export enum ErrorType {
  VALIDATION = 'VALIDATION',
  NOT_FOUND = 'NOT_FOUND',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  DATABASE = 'DATABASE',
  INTERNAL = 'INTERNAL',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
}

/**
 * 应用错误类
 * 
 * 扩展标准 Error 类，添加错误类型和状态码
 */
export class AppError extends Error {
  public readonly type: ErrorType;
  public readonly statusCode: number;
  public readonly errorId: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    type: ErrorType = ErrorType.INTERNAL,
    statusCode: number = 500,
    isOperational: boolean = true
  ) {
    super(message);
    
    this.type = type;
    this.statusCode = statusCode;
    this.errorId = randomString(8);
    this.isOperational = isOperational;
    
    // 维护正确的堆栈跟踪
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 错误处理器类
 * 
 * 提供静态方法用于创建和记录各种类型的错误
 */
export class ErrorHandler {
  /**
   * 创建验证错误
   * 
   * @param message - 错误消息
   * @returns AppError 实例
   */
  static validationError(message: string): AppError {
    const error = new AppError(message, ErrorType.VALIDATION, 400);
    logger.warn('验证错误', { 
      message, 
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建未找到错误
   * 
   * @param resource - 资源名称
   * @returns AppError 实例
   */
  static notFoundError(resource: string): AppError {
    const message = `${resource} 不存在`;
    const error = new AppError(message, ErrorType.NOT_FOUND, 404);
    logger.warn('资源未找到', { 
      resource, 
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建未授权错误
   * 
   * @param message - 错误消息
   * @returns AppError 实例
   */
  static unauthorizedError(message: string = '未授权访问'): AppError {
    const error = new AppError(message, ErrorType.UNAUTHORIZED, 401);
    logger.warn('未授权访问', { 
      message, 
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建禁止访问错误
   * 
   * @param message - 错误消息
   * @returns AppError 实例
   */
  static forbiddenError(message: string = '禁止访问'): AppError {
    const error = new AppError(message, ErrorType.FORBIDDEN, 403);
    logger.warn('禁止访问', { 
      message, 
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建数据库错误
   * 
   * @param message - 错误消息
   * @param originalError - 原始错误对象
   * @returns AppError 实例
   */
  static databaseError(message: string, originalError?: Error): AppError {
    const error = new AppError(
      '数据库操作失败，请稍后重试',
      ErrorType.DATABASE,
      503
    );
    logger.error('数据库错误', { 
      message,
      originalError: originalError?.message,
      stack: originalError?.stack,
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建服务不可用错误
   * 
   * @param message - 错误消息
   * @returns AppError 实例
   */
  static serviceUnavailableError(message: string = '服务暂时不可用'): AppError {
    const error = new AppError(
      message,
      ErrorType.SERVICE_UNAVAILABLE,
      503
    );
    logger.error('服务不可用', { 
      message, 
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 创建内部服务器错误
   * 
   * @param message - 错误消息
   * @param originalError - 原始错误对象
   * @returns AppError 实例
   */
  static internalError(message: string, originalError?: Error): AppError {
    const error = new AppError(
      '服务器内部错误',
      ErrorType.INTERNAL,
      500,
      false
    );
    logger.error('内部服务器错误', { 
      message,
      originalError: originalError?.message,
      stack: originalError?.stack,
      errorId: error.errorId,
      type: error.type 
    });
    return error;
  }

  /**
   * 记录错误
   * 
   * @param error - 错误对象
   * @param context - 额外的上下文信息
   */
  static logError(error: Error | AppError, context?: any): void {
    if (error instanceof AppError) {
      if (error.isOperational) {
        logger.warn('操作错误', {
          message: error.message,
          type: error.type,
          statusCode: error.statusCode,
          errorId: error.errorId,
          context
        });
      } else {
        logger.error('非操作错误', {
          message: error.message,
          type: error.type,
          statusCode: error.statusCode,
          errorId: error.errorId,
          stack: error.stack,
          context
        });
      }
    } else {
      logger.error('未知错误', {
        message: error.message,
        stack: error.stack,
        context
      });
    }
  }

  /**
   * 获取用户友好的错误消息
   * 
   * @param error - 错误对象
   * @returns 用户友好的错误消息
   */
  static getUserMessage(error: Error | AppError): string {
    if (error instanceof AppError) {
      return error.message;
    }
    
    // 对于未知错误，返回通用消息
    return '系统遇到了一个问题，请稍后重试';
  }

  /**
   * 判断错误是否为操作错误
   * 
   * @param error - 错误对象
   * @returns 是否为操作错误
   */
  static isOperationalError(error: Error | AppError): boolean {
    if (error instanceof AppError) {
      return error.isOperational;
    }
    return false;
  }
}
