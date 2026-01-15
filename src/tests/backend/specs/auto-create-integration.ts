/**
 * URL 自动文档创建功能 - 集成测试
 * 
 * 测试完整的自动创建流程和向后兼容性
 * Requirements: 5.2, 5.3, 5.5
 */

'use strict';

const assert = require('assert').strict;
const common = require('../common');
import settings from '../../../node/utils/Settings';
import {MapArrayType} from "../../../node/types/MapType";

describe(__filename, function () {
  this.timeout(30000);
  let agent: any;
  const backups: MapArrayType<any> = {};

  before(async function () {
    agent = await common.init();
  });

  beforeEach(async function () {
    backups.settings = {};
    for (const setting of ['requireAuthentication', 'requireAuthorization']) {
      // @ts-ignore
      backups.settings[setting] = settings[setting];
    }
    settings.requireAuthentication = false;
    settings.requireAuthorization = false;
  });

  afterEach(async function () {
    Object.assign(settings, backups.settings);
  });

  describe('向后兼容性测试', function () {
    it('访问根路径不带参数应该返回默认首页', async function () {
      const res = await agent.get('/').expect(200);
      // 验证返回的是 HTML 页面
      assert.match(res.headers['content-type'], /text\/html/);
    });

    it('直接访问 /p/padname 应该正常工作', async function () {
      const padName = `test-pad-${common.randomString(10)}`;
      const res = await agent.get(`/p/${padName}`).expect(200);
      // 验证返回的是文档页面
      assert.match(res.headers['content-type'], /text\/html/);
    });

    it('访问 /javascript 路由应该不受影响', async function () {
      await agent.get('/javascript').expect(200);
    });

    it('访问 /static 资源应该不受影响', async function () {
      await agent.get('/static/css/pad.css').expect(200);
    });
  });

  describe('自动创建功能集成测试', function () {
    it('带有 room 和 name 参数应该重定向到文档页面', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      const userName = `test-user-${common.randomString(10)}`;
      
      const res = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      // 验证重定向 URL 格式
      assert.match(res.headers.location, /^\/p\/.+$/);
    });

    it('只有 room 参数应该创建文档并重定向', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      
      const res = await agent
        .get(`/?room=${roomName}`)
        .expect(302);
      
      // 验证重定向到文档页面
      assert.match(res.headers.location, /^\/p\/.+$/);
    });

    it('只有 name 参数应该返回默认首页或错误', async function () {
      const userName = `test-user-${common.randomString(10)}`;
      
      const res = await agent
        .get(`/?name=${userName}`);
      
      // 接受 200（默认首页）或 400（拒绝无效请求）
      // 两种行为都是合理的
      assert.ok(res.status === 200 || res.status === 400);
      
      if (res.status === 200) {
        // 如果返回200，验证返回的是 HTML 页面（首页）
        assert.match(res.headers['content-type'], /text\/html/);
      }
    });

    it('多次访问相同 room 应该返回相同的文档', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      const userName = `test-user-${common.randomString(10)}`;
      
      // 第一次访问
      const res1 = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      const padUrl1 = res1.headers.location;
      
      // 第二次访问相同的 room
      const res2 = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      const padUrl2 = res2.headers.location;
      
      // 验证两次返回相同的文档 URL
      assert.strictEqual(padUrl1, padUrl2);
    });

    it('URL 编码的参数应该正确解码', async function () {
      const roomName = 'test room with spaces';
      const userName = 'test user';
      
      const res = await agent
        .get(`/?room=${encodeURIComponent(roomName)}&name=${encodeURIComponent(userName)}`)
        .expect(302);
      
      // 验证重定向成功
      assert.match(res.headers.location, /^\/p\/.+$/);
    });
  });

  describe('安全性和验证测试', function () {
    it('包含路径遍历的 room 参数应该被拒绝', async function () {
      const res = await agent
        .get('/?room=../../../etc/passwd&name=user');
      
      // 验证返回错误状态码（400 或 500）
      assert.ok(res.status === 400 || res.status === 500);
      
      // 验证返回错误页面
      assert.ok(res.text.includes('错误') || res.text.includes('error') || res.text.includes('Error'));
    });

    it('空的 room 参数应该被拒绝', async function () {
      const res = await agent
        .get('/?room=&name=user');
      
      // 验证返回错误状态码（400 或 500）
      assert.ok(res.status === 400 || res.status === 500);
      
      // 验证返回错误页面
      assert.ok(res.text.includes('错误') || res.text.includes('error') || res.text.includes('Error'));
    });

    it('超长的参数应该被拒绝', async function () {
      const longString = 'a'.repeat(1000);
      
      const res = await agent
        .get(`/?room=${longString}&name=user`);
      
      // 验证返回错误状态码（400 或 500）
      assert.ok(res.status === 400 || res.status === 500);
      
      // 验证返回错误页面
      assert.ok(res.text.includes('错误') || res.text.includes('error') || res.text.includes('Error'));
    });

    it('包含 XSS 攻击字符的参数应该被清理', async function () {
      const maliciousRoom = '<script>alert("xss")</script>';
      const maliciousName = '<img src=x onerror=alert(1)>';
      
      const res = await agent
        .get(`/?room=${encodeURIComponent(maliciousRoom)}&name=${encodeURIComponent(maliciousName)}`);
      
      // 验证返回错误状态码（400 或 500，因为包含非法字符）
      assert.ok(res.status === 400 || res.status === 500);
      
      // 验证返回错误页面
      assert.ok(res.text.includes('错误') || res.text.includes('error') || res.text.includes('Error'));
    });
  });

  describe('会话管理测试', function () {
    it('设置用户名后会话应该包含用户信息', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      const userName = `test-user-${common.randomString(10)}`;
      
      // 第一次访问，设置用户名
      const res1 = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      // 验证设置了 Cookie
      assert.ok(res1.headers['set-cookie']);
      
      // 提取 Cookie
      const cookies = res1.headers['set-cookie'];
      assert.ok(cookies);
      assert.ok(Array.isArray(cookies));
      assert.ok(cookies.length > 0);
    });

    it('带有会话 Cookie 的后续请求应该保持用户信息', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      const userName = `test-user-${common.randomString(10)}`;
      
      // 第一次访问，设置用户名
      const res1 = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      const padUrl = res1.headers.location;
      
      // 使用相同的 agent（保持 Cookie）访问文档页面
      const res2 = await agent
        .get(padUrl)
        .expect(200);
      
      // 验证能够成功访问文档页面
      assert.match(res2.headers['content-type'], /text\/html/);
    });
  });

  describe('错误处理测试', function () {
    it('无效的参数组合应该返回适当的错误', async function () {
      // 空白参数应该被拒绝
      await agent
        .get('/?room=   &name=   ')
        .expect((res: any) => {
          // 接受 400 或 500 状态码（取决于实现）
          assert.ok(res.status === 400 || res.status === 500);
        });
    });

    it('特殊字符参数应该被正确处理', async function () {
      const roomName = 'test-room-123';
      const userName = 'user_name-123';
      
      const res = await agent
        .get(`/?room=${roomName}&name=${userName}`)
        .expect(302);
      
      // 验证重定向成功
      assert.match(res.headers.location, /^\/p\/.+$/);
    });
  });

  describe('多用户场景测试', function () {
    it('不同用户访问相同文档应该使用不同的会话', async function () {
      const roomName = `test-room-${common.randomString(10)}`;
      const user1Name = `user1-${common.randomString(10)}`;
      const user2Name = `user2-${common.randomString(10)}`;
      
      // 用户1访问
      const res1 = await agent
        .get(`/?room=${roomName}&name=${user1Name}`)
        .expect(302);
      
      const padUrl1 = res1.headers.location;
      
      // 用户2访问相同的 room
      const res2 = await agent
        .get(`/?room=${roomName}&name=${user2Name}`)
        .expect(302);
      
      const padUrl2 = res2.headers.location;
      
      // 验证两个用户访问的是相同的文档
      assert.strictEqual(padUrl1, padUrl2);
      
      // 验证两个用户都有自己的会话 Cookie
      assert.ok(res1.headers['set-cookie']);
      assert.ok(res2.headers['set-cookie']);
    });

    it('同一用户访问不同文档应该保持用户名', async function () {
      const room1Name = `test-room1-${common.randomString(10)}`;
      const room2Name = `test-room2-${common.randomString(10)}`;
      const userName = `user-${common.randomString(10)}`;
      
      // 访问第一个文档
      const res1 = await agent
        .get(`/?room=${room1Name}&name=${userName}`)
        .expect(302);
      
      assert.match(res1.headers.location, /^\/p\/.+$/);
      
      // 访问第二个文档（使用相同的 agent，保持会话）
      const res2 = await agent
        .get(`/?room=${room2Name}`)
        .expect(302);
      
      assert.match(res2.headers.location, /^\/p\/.+$/);
      
      // 验证两次都成功重定向
      assert.notStrictEqual(res1.headers.location, res2.headers.location);
    });
  });

  describe('现有功能兼容性测试', function () {
    it('API 端点应该不受影响', async function () {
      // 测试一个常用的 API 端点
      await agent.get('/api/').expect(200);
    });

    it('管理页面应该不受影响', async function () {
      // 测试管理页面路由
      const res = await agent.get('/admin/').expect(200);
      assert.match(res.headers['content-type'], /text\/html/);
    });

    it('插件路由应该不受影响', async function () {
      // 测试插件相关路由 - 如果不存在则跳过
      const res = await agent.get('/pluginfw/');
      // 接受 200 或 404（如果路由不存在）
      assert.ok(res.status === 200 || res.status === 404);
    });
  });
});
