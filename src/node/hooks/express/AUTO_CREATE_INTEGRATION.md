# 自动创建功能集成说明

## 概述

本文档说明了如何在根路径路由处理器中集成 URL 自动文档创建功能。

## 修改的文件

- `src/node/hooks/express/specialpages.ts`

## 主要修改

### 1. 导入必要的模块

```typescript
import {URLParamHandler} from "../../utils/URLParamHandler";
import {AutoCreateHandler} from "../../handlers/AutoCreateHandler";
```

### 2. 添加 handleAutoCreate 辅助函数

创建了一个辅助函数 `handleAutoCreate`，用于处理自动创建逻辑：

- 检查 URL 是否包含 `room` 或 `name` 参数
- 如果没有参数，返回 `false`，显示默认首页
- 如果有参数，解析并验证参数
- 验证失败时返回 400 错误
- 验证成功时执行自动创建流程
- 成功后重定向到文档页面
- 失败时返回 500 错误

### 3. 修改生产环境的根路径处理器

在 `args.app.get('/', ...)` 处理器中添加自动创建逻辑：

```typescript
args.app.get('/', async (req: any, res: any) => {
  // 检查是否需要执行自动创建逻辑
  const handled = await handleAutoCreate(req, res);
  if (handled) {
    // 自动创建逻辑已处理请求
    return;
  }
  
  // 默认行为：显示首页
  res.send(eejs.require('ep_etherpad-lite/templates/index.html', {req, settings, entrypoint: "./"+fileNameIndex}));
});
```

### 4. 修改开发环境的根路径处理器

在 `setRouteHandler('/', ...)` 中添加相同的自动创建逻辑。

## 功能说明

### URL 参数

- `room`: 文档名称（必需，用于自动创建）
- `name`: 用户名（可选，用于自动设置用户名）

### 示例 URL

```
http://localhost:9001/?room=test-room&name=kaiser
```

访问此 URL 将：
1. 创建或打开名为 "test-room" 的文档
2. 设置用户名为 "kaiser"
3. 重定向到 `/p/test-room`

### 向后兼容性

- 不带参数访问根路径 `/` 仍然显示默认首页
- 直接访问 `/p/padname` 不受影响
- 所有现有功能保持不变

## 错误处理

- 参数验证失败：返回 400 错误，显示错误信息
- 文档创建失败：返回 500 错误，显示友好的错误消息
- 系统错误：返回 500 错误，记录错误日志

## 安全性

- 所有参数都经过验证和清理
- 防止 XSS 攻击
- 防止路径遍历攻击
- 参数长度限制

## 测试

基本的集成测试位于：
- `src/tests/backend-new/specs/auto-create-route.test.ts`

测试覆盖：
- URLParamHandler 的参数解析
- 参数验证和清理
- 路径遍历检测
- 空参数处理
