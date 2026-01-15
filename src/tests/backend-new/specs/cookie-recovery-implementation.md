# Cookie 恢复功能实现说明

## 概述

Cookie 恢复功能允许用户在关闭浏览器后重新访问时，系统能够自动恢复用户的身份信息（用户名）。这个功能满足需求 4.3。

## 实现原理

### 1. 会话存储（首次访问）

当用户通过 URL 参数访问时（例如 `/?name=kaiser&room=1`）：

1. **路由处理器** (`src/node/hooks/express/specialpages.ts`)
   - 拦截根路径请求
   - 检测 URL 参数
   - 调用 `AutoCreateHandler.execute()`

2. **AutoCreateHandler** (`src/node/handlers/AutoCreateHandler.ts`)
   - 创建或获取文档
   - 创建或获取用户
   - 调用 `setSessionInfo()` 将用户信息存储到会话中：
     ```typescript
     (req.session as any).authorId = authorId;
     (req.session as any).authorName = authorName;
     (req.session as any).colorId = colorId;
     ```

3. **express-session 中间件**
   - 自动将会话数据存储到 SessionStore（数据库）
   - 设置 `express_sid` Cookie 到浏览器
   - Cookie 包含会话 ID，用于后续请求识别用户

### 2. 会话恢复（重新访问）

当用户关闭浏览器后重新访问时：

1. **浏览器发送 Cookie**
   - 浏览器自动发送 `express_sid` Cookie

2. **express-session 中间件**
   - 从 Cookie 中读取会话 ID
   - 从 SessionStore 恢复会话数据到 `req.session`
   - 会话数据包含之前存储的 `authorName`、`authorId` 等

3. **PadMessageHandler** (`src/node/handler/PadMessageHandler.ts`)
   - 在 `handleClientReady` 函数中从会话恢复用户名：
     ```typescript
     const {session} = socket.client.request as SocketClientRequest;
     if (session && (session as any).authorName) {
       authorName = (session as any).authorName;
       messageLogger.info(`Using author name from session: ${authorName}`);
     }
     ```

4. **客户端显示**
   - 用户名通过 `clientVars.userName` 传递给客户端
   - 客户端在编辑器中显示用户名

## 关键代码位置

### 会话设置
- **文件**: `src/node/handlers/AutoCreateHandler.ts`
- **方法**: `setSessionInfo()`
- **行数**: 约 155-180

### 会话恢复
- **文件**: `src/node/handler/PadMessageHandler.ts`
- **方法**: `handleClientReady()`
- **行数**: 约 857-861

### 会话中间件配置
- **文件**: `src/node/hooks/express.ts`
- **配置**: `expressSession()` 中间件
- **行数**: 约 210-240

## 会话数据结构

```typescript
interface SessionData {
  // Express Session 默认字段
  cookie: {
    originalMaxAge: number;
    expires: Date;
    httpOnly: boolean;
    path: string;
  };
  
  // 自动创建功能添加的字段
  authorId?: string;      // Author ID (例如: "a.abc123")
  authorName?: string;    // 用户名 (例如: "kaiser")
  colorId?: number;       // 用户颜色 ID (例如: 0-15)
}
```

## Cookie 配置

Cookie 配置在 `src/node/hooks/express.ts` 中：

```typescript
cookie: {
  maxAge: sessionLifetime || undefined,  // 会话过期时间
  sameSite: settings.cookie.sameSite,    // SameSite 策略
  secure: 'auto',                        // HTTPS 自动检测
}
```

## 测试验证

### 单元测试
- **文件**: `src/tests/backend-new/specs/cookie-recovery.test.ts`
- **测试内容**:
  - 会话数据结构验证
  - 会话持久性概念验证
  - 数据访问路径验证

### 集成测试流程

完整的 Cookie 恢复流程：

1. 用户访问 `/?name=TestUser&room=TestRoom`
2. `AutoCreateHandler.setSessionInfo()` 将用户信息存储到 `req.session`
3. `express-session` 中间件将会话数据存储到 SessionStore
4. `express-session` 设置 `express_sid` Cookie 到浏览器
5. 用户关闭浏览器
6. 用户重新打开浏览器，访问 `/p/TestRoom`
7. 浏览器发送 `express_sid` Cookie
8. `express-session` 中间件从 SessionStore 恢复会话数据到 `req.session`
9. `PadMessageHandler` 从 `req.session.authorName` 读取用户名
10. 用户名显示在编辑器中

## 依赖关系

Cookie 恢复功能依赖于以下组件：

1. **express-session**: 会话管理中间件
2. **SessionStore**: 会话数据持久化存储
3. **Cookie Parser**: Cookie 解析中间件
4. **AutoCreateHandler**: 设置会话信息
5. **PadMessageHandler**: 读取会话信息

## 安全考虑

1. **Cookie 安全**:
   - 使用 `httpOnly` 防止 XSS 攻击
   - 使用 `secure` 在 HTTPS 下传输
   - 使用 `sameSite` 防止 CSRF 攻击

2. **会话安全**:
   - 会话 ID 使用加密签名
   - 会话数据存储在服务器端
   - Cookie 只包含会话 ID，不包含敏感信息

3. **过期管理**:
   - 会话有过期时间（`maxAge`）
   - 过期后需要重新设置用户名
   - `rolling: true` 保持活跃会话

## 向后兼容性

Cookie 恢复功能完全向后兼容：

1. 不影响现有的用户认证流程
2. 不影响直接访问 `/p/padname` 的方式
3. 不影响手动设置用户名的功能
4. 只在会话中存在 `authorName` 时才使用

## 总结

Cookie 恢复功能已经完全实现，主要通过以下两个关键点：

1. **AutoCreateHandler.setSessionInfo()**: 将用户名存储到会话中
2. **PadMessageHandler.handleClientReady()**: 从会话中读取用户名

其余的会话管理（存储、恢复、Cookie 设置）都由 express-session 中间件自动处理。这个设计简洁、可靠，并且充分利用了现有的会话管理基础设施。
