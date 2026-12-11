(() => {
  'use strict';
  globalThis.WeiguangOffline = true;
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.brand-sub').textContent = '拍摄助手 · 离线版';
    document.querySelector('.local-label').textContent = '离线可用';
    document.querySelector('.hero-copy .eyebrow').textContent = '北京杨帆基金会拍摄助手 · 离线版';
    document.querySelector('#shooting-help > p').textContent = '清单在本机生成。文字导出会打开系统文件保存器；打印可选择“保存为 PDF”。训练文件与 API 密钥没有打包进应用。';
    document.querySelector('.page-footer').textContent = '北京杨帆基金会拍摄助手 · 1.0.0 离线版';
    document.querySelector('#shoot-print').textContent = '打印 / 保存 PDF';
  });
})();
