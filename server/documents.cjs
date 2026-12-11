'use strict';
const {spawn} = require('node:child_process');
const path = require('node:path');
const {ApiError} = require('./generator.cjs');
function readDocument(input, options = {}) {
  if (!input || typeof input.name !== 'string' || input.name.length > 240 || typeof input.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data) || input.data.length > 12*1024*1024) throw new ApiError(400,'INVALID_DOCUMENT','请选择8 MB以内的文档。');
  return new Promise((resolve,reject)=>{
    const child = spawn(options.python || process.env.DOCUMENT_PYTHON || 'python', [path.join(__dirname,'read-document.py')], {windowsHide:true,stdio:['pipe','pipe','ignore']});
    const chunks=[]; let bytes=0;
    const timer=setTimeout(()=>child.kill(),180000);
    const abort=()=>child.kill();
    options.signal?.addEventListener('abort',abort,{once:true});
    child.on('error',()=>reject(new ApiError(503,'DOCUMENT_RUNTIME_MISSING','文档识别需要Python，请按后端说明安装或设置 DOCUMENT_PYTHON。')));
    child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024) child.kill();else chunks.push(chunk);});
    child.on('close',()=>{
      clearTimeout(timer); options.signal?.removeEventListener('abort',abort);
      try {
        const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (result.error) throw new ApiError(422,'DOCUMENT_READ_FAILED',result.error);
        resolve(result);
      } catch(error) { reject(error instanceof ApiError?error:new ApiError(422,'DOCUMENT_READ_FAILED','文档识别未完成，请缩小文件后重试；本次未带入任何资料。')); }
    });
    child.stdin.on('error',()=>{});
    child.stdin.end(JSON.stringify(input));
  });
}
module.exports={readDocument};
