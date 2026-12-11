'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readDocument}=require('../server/documents.cjs');
test('文档文字保留段落出处、不自动生成分类或发送模型',async()=>{
  const text='虚构测试：本人喜欢摄影，用文字交流。\n家人喜欢唱歌，不是本人兴趣。';
  const result=await readDocument({name:'虚构人物.txt',data:Buffer.from(text).toString('base64')});
  assert.equal(result.paragraphs.length,2);assert.equal(result.paragraphs[0].text,'虚构测试：本人喜欢摄影，用文字交流。');
  assert.equal(result.paragraphs[1].location,'第2段');assert.equal(result.profile,undefined);
});
test('畸形、不支持和超长文档明确失败，不截断带入',async()=>{
  for(const input of [{name:'x.exe',data:Buffer.from('test').toString('base64')},{name:'x.doc',data:Buffer.from('not doc').toString('base64')},{name:'x.docx',data:Buffer.from('not zip').toString('base64')},{name:'x.pdf',data:Buffer.from('not pdf').toString('base64')},{name:'x.txt',data:Buffer.from('a'.repeat(48001)).toString('base64')}])await assert.rejects(()=>readDocument(input),error=>error.code==='DOCUMENT_READ_FAILED');
});
