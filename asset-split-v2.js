'use strict';
/* تقسيم الصفحة الثقيلة: سكربتات كبيرة → ملفات قابلة للكاش، والأصول الثنائية (الموديلات/الأصوات) → تحميل عند الطلب */
const crypto = require('crypto');

const SCRIPT_RE = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const LAZY_MIN = 20 * 1024;   // أصول ثنائية أكبر من كذا تتحول لتحميل عند الطلب
const EXT_MIN = 60000;         // أي سكربت أكبر من كذا يتحول لملف خارجي

function split(html) {
  const files = new Map();
  const report = [];
  const out = html.replace(SCRIPT_RE, (m, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs)) return m;
    const idm = /id="([^"]+)"/.exec(attrs);
    const id = idm ? idm[1] : null;
    const isData = /type="text\/plain"/.test(attrs) || /type="application\/octet-stream"/.test(attrs);
    if (isData && id && body.length >= LAZY_MIN) {
      const p = '/b4a/' + id + '.b64';
      files.set(p, { type: 'text/plain; charset=utf-8', body });
      report.push('lazy:' + id + ':' + body.length);
      return '<script id="' + id + '" type="text/plain"></script>' +
        '<script>(function(){var el=document.getElementById(' + JSON.stringify(id) + '),v="",done=false;' +
        'Object.defineProperty(el,"textContent",{configurable:true,get:function(){if(!done){done=true;try{' +
        'var x=new XMLHttpRequest();x.open("GET",' + JSON.stringify(p) + ',false);x.send();v=x.responseText||"";' +
        '}catch(e){}}return v;},set:function(s){v=s;}});})();<\/script>';
    }
    if (isData) return m;   // أصول ثنائية صغيرة تفضل في مكانها — مش تتعرّف كـJS
    if (body.length >= EXT_MIN) {
      const sha = crypto.createHash('sha1').update(body).digest('hex').slice(0, 16);
      const p = '/b4a/' + sha + '.js';
      files.set(p, { type: 'application/javascript; charset=utf-8', body });
      report.push('ext:' + (id || '-') + ':' + body.length);
      return '<script src="' + p + '"></script>';
    }
    return m;
  });
  return { html: out, files, report };
}

module.exports = { split };
