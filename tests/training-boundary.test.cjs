const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../examples/shooting-data.js');

test('产品只加载通用方法，不提供训练家庭带入入口', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.doesNotMatch(read('examples/index.html'), /shoot-case|带入此案例/);
  assert.doesNotMatch(read('examples/shooting.js'), /cases\.local\.js|WeiguangCases|caseGuideHtml/);
  assert.ok(!fs.existsSync(path.join(__dirname, '../examples/cases.local.js')));
});

test('通用预问可迁移到新对象，既有家庭事实不进入新方案', () => {
  const student = globalThis.ShootingGuide.buildPlan({audience:'student', background:'本次输入：喜欢观察植物'});
  const elder = globalThis.ShootingGuide.buildPlan({audience:'elder', background:'本次输入：愿意介绍日常物品'});
  assert.ok(student.preflight.some(line => line.includes('家人情况')));
  assert.ok(elder.preflight.some(line => line.includes('帮扶进展')));
  assert.match(student.shots.find(shot => shot.id === 'need').action, /喜欢观察植物/);
  assert.doesNotMatch(JSON.stringify(student), /ST01|EL01|学习阶段衔接|母亲务农/);
  assert.doesNotMatch(JSON.stringify(elder), /参军经历|门窗缺失|独居山上/);
});
