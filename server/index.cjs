'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { ApiError, modelConfig, validateRequest, generatePlan } = require('./generator.cjs');
const {readDocument} = require('./documents.cjs');
const {searchVideos,normalizeCandidate} = require('./videos.cjs');
const {readVideoMetrics} = require('./video-metrics.cjs');
const {validateWriting,generateWriting}=require('./writing.cjs');
const projectRoot = path.resolve(__dirname, '..');

const publicFiles = new Map([
  ['/', ['examples/index.html','text/html; charset=utf-8']],
  ['/examples/index.html', ['examples/index.html','text/html; charset=utf-8']],
  ...['reference.js','shooting.js','shooting-data.js','plan-schema.js','writing.js'].map(file => [`/examples/${file}`, [`examples/${file}`, 'text/javascript; charset=utf-8']]),
  ...['reference.css','shooting.css'].map(file => [`/examples/${file}`, [`examples/${file}`, 'text/css; charset=utf-8']]),
  ['/design-system/tokens.css', ['design-system/tokens.css', 'text/css; charset=utf-8']],
  ...['community-volunteers-900.webp','community-volunteers-1800.webp','foundation-home-900.webp','foundation-home-1800.webp'].map(file => [`/examples/assets/${file}`, [`examples/assets/${file}`, 'image/webp']]),
  ...['使用说明.md','现场拍摄手册.md','训练资料使用说明.md'].map(file => [`/docs/${file}`, [`docs/${file}`, 'text/plain; charset=utf-8']]),
]);
publicFiles.set('/examples/document-import.js',['examples/document-import.js','text/javascript; charset=utf-8']);
publicFiles.set('/examples/video-library.js',['examples/video-library.js','text/javascript; charset=utf-8']);
publicFiles.set('/examples/video-score.js',['examples/video-score.js','text/javascript; charset=utf-8']);
function send(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
async function readBody(req, max=16000) {
  const length = Number(req.headers['content-length'] || 0);
  if (length > max) { req.resume(); throw new ApiError(413, 'BODY_TOO_LARGE', '资料超过允许长度。'); }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new ApiError(413, 'BODY_TOO_LARGE', '资料超过允许长度。');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ApiError(400, 'INVALID_JSON', '请求格式不正确。'); }
}

function createServer(options = {}) {
  const config = options.config || modelConfig(options.env || process.env);
  let inFlight = 0;
  let documentBusy=false;
  let videoBusy=false;
  let metricsBusy=false;
  const token = crypto.randomBytes(32).toString('hex');
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://so.360tres.com; frame-src https://open.douyin.com; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    const requestId = crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    try {
      const port = server.address().port;
      const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
      if (!hosts.includes(req.headers.host)) throw new ApiError(403, 'LOCAL_ONLY', '仅允许从本机地址访问。');
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) throw new ApiError(403, 'ORIGIN_REJECTED', '请从本机工作台页面发起请求。');
      if (req.headers['sec-fetch-site'] === 'cross-site') throw new ApiError(403, 'ORIGIN_REJECTED', '请从本机工作台页面发起请求。');
      const url = new URL(req.url, `http://${req.headers.host}`);
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { throw new ApiError(400, 'INVALID_PATH', '请求路径不正确。'); }
      if (req.method === 'GET' && pathname === '/api/health') {
        return send(res, 200, { ok:true, modelConfigured:config.configured, model:config.configured ? config.model : null, models:config.configured ? config.models || [config.model] : [], csrfToken:token });
      }
      if (req.method === 'POST' && ['/api/plans','/api/writing'].includes(pathname)) {
        if (req.headers['x-workbench-token'] !== token) throw new ApiError(403, 'INVALID_TOKEN', '页面连接已更新，请刷新后重试。');
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new ApiError(415, 'JSON_REQUIRED', '请使用 JSON 请求。');
        if (inFlight >= 2) throw new ApiError(429, 'SERVER_BUSY', '已有生成任务进行中，请稍后重试。');
        const writing=pathname==='/api/writing';
        const input = (writing?validateWriting:validateRequest)(await readBody(req,writing?512*1024:16000));
        const controller = new AbortController();
        const cancel = () => { if (!res.writableEnded) controller.abort(); };
        res.on('close', cancel);
        inFlight++;
        try {
          const result = await (writing?generateWriting:generatePlan)(input, config, { fetchImpl:options.fetchImpl, signal:controller.signal });
          if (!res.destroyed) send(res, 200, {...result, requestId});
        } finally { inFlight--; res.removeListener('close', cancel); }
        return;
      }
      if (req.method==='POST' && pathname==='/api/documents') {
        if(req.headers['x-workbench-token']!==token)throw new ApiError(403,'INVALID_TOKEN','请刷新页面后重试。');
        if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new ApiError(415,'JSON_REQUIRED','请使用文档导入入口。');
        if(documentBusy)throw new ApiError(429,'DOCUMENT_BUSY','已有文档正在识别，请稍后重试。');
        documentBusy=true;
        const controller=new AbortController(),cancel=()=>{if(!res.writableEnded)controller.abort();};
        res.on('close',cancel);
        try {const result=await readDocument(await readBody(req,12*1024*1024),{python:options.documentPython,signal:controller.signal});if(!res.destroyed)send(res,200,result);}
        finally {documentBusy=false;res.removeListener('close',cancel);}
        return;
      }
      if(req.method==='POST' && pathname==='/api/video-metrics'){
        if(req.headers['x-workbench-token']!==token)throw new ApiError(403,'INVALID_TOKEN','请刷新页面后重试。');
        if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new ApiError(415,'JSON_REQUIRED','请从视频搜索入口核对。');
        if(metricsBusy)throw new ApiError(429,'METRICS_BUSY','已有作品正在核对热度，请稍后重试。');
        const input=await readBody(req);
        const controller=new AbortController(),cancel=()=>{if(!res.writableEnded)controller.abort();};
        res.on('close',cancel);metricsBusy=true;
        try{const result=await (options.videoMetricsImpl||readVideoMetrics)(input,{signal:controller.signal});if(!res.destroyed)send(res,200,result);}
        finally{metricsBusy=false;res.removeListener('close',cancel);}
        return;
      }
      if(req.method==='POST' && ['/api/video-search','/api/video-import'].includes(pathname)){
        if(req.headers['x-workbench-token']!==token)throw new ApiError(403,'INVALID_TOKEN','请刷新页面后重试。');
        if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new ApiError(415,'JSON_REQUIRED','请使用候选库入口。');
        const input=await readBody(req,200000);
        if(pathname==='/api/video-import'){
          if(!Array.isArray(input.items)||!input.items.length||input.items.length>100)throw new ApiError(400,'INVALID_VIDEO_IMPORT','每批支持1–100条作品链接。');
          send(res,200,{candidates:input.items.map(normalizeCandidate)});
        }else{
          if(videoBusy)throw new ApiError(429,'SEARCH_BUSY','已有检索进行中，请稍后重试。');
          videoBusy=true;try{send(res,200,await searchVideos(input,{fetchImpl:options.searchFetchImpl}));}finally{videoBusy=false;}
        }return;
      }
      if (pathname.startsWith('/api/')) throw new ApiError(404, 'NOT_FOUND', '接口不存在。');
      if (!['GET','HEAD'].includes(req.method)) throw new ApiError(405, 'METHOD_NOT_ALLOWED', '不支持此请求方法。');
      const file = publicFiles.get(pathname);
      if (!file) throw new ApiError(404, 'NOT_FOUND', '文件不存在。');
      const content = await fs.readFile(path.join(projectRoot, file[0]));
      res.writeHead(200, {'Content-Type':file[1]});
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (res.destroyed || res.writableEnded) return;
      const known = error instanceof ApiError;
      send(res, known ? error.status : 500, {error:{code:known ? error.code : 'INTERNAL_ERROR', message:known ? error.message : '服务处理失败，请稍后重试。'},requestId});
    }
  });
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  return server;
}

if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  if (host !== '127.0.0.1' || !Number.isInteger(port) || port < 1024 || port > 65535) {
    console.error('本地服务配置错误：HOST 必须为 127.0.0.1，PORT 为 1024–65535。');
    process.exitCode = 1;
  } else {
    const server = createServer();
    server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? '端口已被占用，请调整 PORT。' : '本地服务启动失败。'); process.exitCode = 1; });
    server.listen(port, host, () => console.log(`北京杨帆基金会工作台已启动：http://${host}:${port}/examples/index.html`));
  }
}
module.exports = { createServer };
