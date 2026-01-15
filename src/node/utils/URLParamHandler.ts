'use strict';
/**
 * URL 参数处理器
 * 
 * 处理 URL 参数的解析、验证和清理功能
 * 用于自动创建文档功能
 */

import log4js from 'log4js';

const logger = log4js.getLogger('URLParamHandler');

/**
 * 解析后的 URL 参数
 */
export interface ParsedParams {
  room?: string;
  name?: string;
}

/**
 * 验证结果，包含清理后的参数
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  sanitizedParams: ParsedParams;
}

/**
 * URL 参数处理器类
 * 
 * 提供静态方法用于解析、验证和清理 URL 查询参数
 * 包含安全检查功能
 */
export class URLParamHandler {
  // 参数值的最大长度
  private static readonly MAX_PARAM_LENGTH = 50;
  
  // 安全检查的正则表达式模式
  private static readonly PATH_TRAVERSAL_PATTERN = /\.\.|\/|\\|%2e%2e|%2f|%5c/i;
  private static readonly XSS_PATTERN = /<script|<iframe|javascript:|onerror=|onload=/i;
  
  /**
   * 解析 URL 查询参数
   * 
   * @param query - Express req.query 对象
   * @returns 解析后的参数对象
   */
  static parseParams(query: any): ParsedParams {
    logger.debug('开始解析 URL 参数', { query });
    
    const params: ParsedParams = {};
    
    // 提取 room 参数
    if (query.room !== undefined && query.room !== null) {
      params.room = String(query.room);
      logger.debug('提取 room 参数', { room: params.room });
    }
    
    // 提取 name 参数
    if (query.name !== undefined && query.name !== null) {
      params.name = String(query.name);
      logger.debug('提取 name 参数', { name: params.name });
    }
    
    logger.info('URL 参数解析完成', { params });
    return params;
  }
  
  /**
   * 验证并清理参数
   * 
   * @param params - 解析后的参数
   * @returns 验证结果，包含清理后的参数
   */
  static validateAndSanitize(params: ParsedParams): ValidationResult {
    logger.debug('开始验证和清理参数', { params });
    
    const errors: string[] = [];
    const sanitizedParams: ParsedParams = {};
    
    // 验证并清理 room 参数
    if (params.room !== undefined) {
      logger.debug('验证 room 参数', { room: params.room });
      const roomErrors = this.validateParam(params.room, 'room');
      if (roomErrors.length > 0) {
        logger.warn('room 参数验证失败', { errors: roomErrors });
        errors.push(...roomErrors);
      } else {
        sanitizedParams.room = this.sanitizeXSS(params.room);
        logger.debug('room 参数清理完成', { 
          original: params.room, 
          sanitized: sanitizedParams.room 
        });
      }
    }
    
    // 验证并清理 name 参数
    if (params.name !== undefined) {
      logger.debug('验证 name 参数', { name: params.name });
      const nameErrors = this.validateParam(params.name, 'name');
      if (nameErrors.length > 0) {
        logger.warn('name 参数验证失败', { errors: nameErrors });
        errors.push(...nameErrors);
      } else {
        sanitizedParams.name = this.sanitizeXSS(params.name);
        logger.debug('name 参数清理完成', { 
          original: params.name, 
          sanitized: sanitizedParams.name 
        });
      }
    }
    
    const result = {
      isValid: errors.length === 0,
      errors,
      sanitizedParams,
    };
    
    if (result.isValid) {
      logger.info('参数验证成功', { sanitizedParams });
    } else {
      logger.error('参数验证失败', { errors, originalParams: params });
    }
    
    return result;
  }
  
  /**
   * 验证单个参数
   * 
   * @param value - 参数值
   * @param paramName - 参数名称（用于错误消息）
   * @returns 错误消息数组（如果有效则为空）
   */
  private static validateParam(value: string, paramName: string): string[] {
    const errors: string[] = [];
    
    // 检查是否为空
    if (value.trim().length === 0) {
      const error = `${paramName} 参数不能为空`;
      logger.warn('参数验证失败：空值', { paramName, value });
      errors.push(error);
      return errors;
    }
    
    // 检查长度
    if (!this.checkLength(value, this.MAX_PARAM_LENGTH)) {
      const error = `${paramName} 参数超过最大长度限制 ${this.MAX_PARAM_LENGTH} 个字符`;
      logger.warn('参数验证失败：长度超限', { 
        paramName, 
        length: value.length, 
        maxLength: this.MAX_PARAM_LENGTH 
      });
      errors.push(error);
    }
    
    // 检查路径遍历攻击
    if (this.hasPathTraversal(value)) {
      const error = `${paramName} 参数包含非法的路径遍历字符`;
      logger.warn('检测到路径遍历攻击尝试', { paramName, value });
      errors.push(error);
    }
    
    return errors;
  }
  
  /**
   * 检查参数长度
   * 
   * @param value - 参数值
   * @param maxLength - 最大允许长度
   * @returns 如果长度有效则返回 true
   */
  static checkLength(value: string, maxLength: number): boolean {
    return value.length <= maxLength;
  }
  
  /**
   * 过滤 XSS 攻击字符
   * 
   * 移除或转义潜在危险的 HTML/JavaScript 内容
   * 
   * @param value - 输入值
   * @returns 清理后的值
   */
  static sanitizeXSS(value: string): string {
    logger.debug('开始 XSS 清理', { original: value });
    
    // 移除任何 HTML 标签和脚本相关内容
    let sanitized = value.replace(this.XSS_PATTERN, '');
    
    // 转义 HTML 特殊字符
    sanitized = sanitized
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');
    
    if (sanitized !== value) {
      logger.info('XSS 清理完成，内容已修改', { 
        original: value, 
        sanitized 
      });
    }
    
    return sanitized;
  }
  
  /**
   * 检查路径遍历攻击模式
   * 
   * @param value - 输入值
   * @returns 如果检测到路径遍历模式则返回 true
   */
  static hasPathTraversal(value: string): boolean {
    const hasTraversal = this.PATH_TRAVERSAL_PATTERN.test(value);
    if (hasTraversal) {
      logger.warn('检测到路径遍历模式', { value });
    }
    return hasTraversal;
  }
}
