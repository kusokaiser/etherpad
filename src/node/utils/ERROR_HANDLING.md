# 错误处理指南

本文档说明了 URL 自动文档创建功能中的错误处理机制。

## 概述

系统使用统一的错误处理机制，包括：
- 结构化的错误类型
- 详细的日志记录
- 用户友好的错误页面
- 错误追踪 ID

## 错误处理组件

### 1. ErrorHandler 工具类

位置：`src/node/utils/ErrorHandler.ts`

提供统一的错误创建和处理方法：

```typescript
import {ErrorHandler, AppError} from '../utils/ErrorHandler';

// 创建验证错误
throw ErrorHandler.validationError('参数无效');

// 创建数据库错误
throw ErrorHandler.databaseError('数据库操作失败', originalError);

// 创建内部错误
throw ErrorHandler.internalError('系统错误', originalError);
```

### 2. 错误类型

系统定义了以下错误类型：

- `VALIDATION` (400): 参数验证失败
- `NOT_FOUND` (404): 资源不存在
- `UNAUTHORIZED` (401): 未授权访问
- `FORBIDDEN` (403): 禁止访问
- `DATABASE` (503): 数据库错误
- `INTERNAL` (500): 内部服务器错误
- `SERVICE_UNAVAILABLE` (503): 服务不可用

### 3. 日志记录

所有模块使用 log4js 进行日志记录：

```typescript
import log4js from 'log4js';

const logger = log4js.getLogger('ModuleName');

// 调试信息
logger.debug('调试信息', { data });

// 一般信息
logger.info('操作成功', { result });

// 警告信息
logger.warn('警告信息', { warning });

// 错误信息
logger.error('错误信息', { 
  error: err.message,
  stack: err.stack
});
```

### 4. 错误页面模板

位置：`src/templates/error.html`

错误页面显示：
- 错误图标
- HTTP 状态码
- 用户友好的错误消息
- 详细错误列表
- 错误追踪 ID
- 返回首页/上一页按钮

## 错误处理流程

### URLParamHandler

1. 解析 URL 参数时记录调试日志
2. 验证失败时记录警告日志
3. 检测到安全威胁（XSS、路径遍历）时记录警告日志
4. 返回详细的验证错误消息

### AutoCreateHandler

1. 每个步骤开始时记录调试日志
2. 操作成功时记录信息日志
3. 操作失败时记录错误日志，包含堆栈跟踪
4. 使用 ErrorHandler 创建结构化错误
5. 返回包含错误 ID 的结果

### specialpages.ts

1. 检测到自动创建参数时记录信息日志
2. 参数验证失败时返回 400 错误页面
3. 创建失败时返回相应状态码的错误页面
4. 未预期错误时返回 500 错误页面
5. 所有错误都包含错误 ID 用于追踪

## 错误响应格式

### 成功响应

```typescript
{
  success: true,
  padId: "pad-id",
  authorId: "author-id",
  redirectUrl: "/p/pad-id"
}
```

### 失败响应

```typescript
{
  success: false,
  error: "错误消息",
  errorCode: 400,
  errorId: "abc12345"
}
```

## 日志级别

系统使用以下日志级别：

- `DEBUG`: 详细的调试信息（参数值、中间状态）
- `INFO`: 一般信息（操作成功、流程完成）
- `WARN`: 警告信息（验证失败、安全威胁）
- `ERROR`: 错误信息（操作失败、异常）

## 错误追踪

每个错误都会生成一个 8 字符的随机错误 ID，用于：
- 关联日志记录
- 向用户显示
- 问题追踪和调试

错误 ID 格式：`abc12345`（8 个十六进制字符）

## 最佳实践

1. **始终使用 ErrorHandler 创建错误**
   ```typescript
   throw ErrorHandler.validationError('参数无效');
   ```

2. **记录详细的上下文信息**
   ```typescript
   logger.error('操作失败', {
     error: err.message,
     stack: err.stack,
     context: { userId, padId }
   });
   ```

3. **提供用户友好的错误消息**
   - 避免技术术语
   - 说明问题原因
   - 提供解决建议

4. **保护敏感信息**
   - 不在错误消息中暴露内部实现细节
   - 不记录敏感数据（密码、令牌等）

5. **使用适当的 HTTP 状态码**
   - 400: 客户端错误
   - 500: 服务器错误
   - 503: 服务不可用

## 示例

### 完整的错误处理示例

```typescript
import log4js from 'log4js';
import {ErrorHandler} from '../utils/ErrorHandler';

const logger = log4js.getLogger('MyModule');

async function myFunction(param: string) {
  logger.debug('开始处理', { param });
  
  try {
    // 验证参数
    if (!param) {
      throw ErrorHandler.validationError('参数不能为空');
    }
    
    // 执行操作
    const result = await someOperation(param);
    
    logger.info('操作成功', { result });
    return result;
    
  } catch (err: any) {
    if (err instanceof AppError) {
      ErrorHandler.logError(err, { param });
      throw err;
    }
    
    logger.error('未预期错误', {
      error: err.message,
      stack: err.stack,
      param
    });
    
    throw ErrorHandler.internalError('操作失败', err);
  }
}
```

## 监控和调试

### 查看日志

日志输出到控制台和日志文件（如果配置）。

### 错误追踪

使用错误 ID 在日志中搜索相关记录：

```bash
grep "abc12345" logs/*.log
```

### 常见错误场景

1. **参数验证失败** (400)
   - 检查 URL 参数格式
   - 查看验证规则

2. **数据库错误** (503)
   - 检查数据库连接
   - 查看数据库日志

3. **内部错误** (500)
   - 查看错误堆栈
   - 检查代码逻辑

## 相关文件

- `src/node/utils/ErrorHandler.ts` - 错误处理工具
- `src/node/utils/URLParamHandler.ts` - URL 参数处理
- `src/node/handlers/AutoCreateHandler.ts` - 自动创建处理
- `src/node/hooks/express/specialpages.ts` - 路由处理
- `src/templates/error.html` - 错误页面模板
