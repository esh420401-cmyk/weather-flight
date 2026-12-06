// 외부 패키지 없이 Node 내장 모듈만 사용하는 정적 서버 + METAR 프록시.
// aviationweather.gov가 CORS 헤더를 보내지 않아 브라우저에서 직접 fetch가 막히므로,
// 같은 출처(origin)로 /api/metar 요청을 중계해준다.
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 5500;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res) {
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = decodeURIComponent(filePath.split('?')[0]);
  const fullPath = path.normalize(path.join(PUBLIC_DIR, filePath));

  // 디렉터리 탈출 방지
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

// ICAO 코드는 영문자/숫자로만 구성되므로 간단한 화이트리스트 검증만 수행.
function isValidIcao(code) {
  return /^[A-Z0-9]{3,4}$/.test(code);
}

function proxyMetar(req, res, idsParam) {
  const ids = idsParam
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(isValidIcao);

  if (ids.length === 0) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'invalid ids' }));
    return;
  }

  const upstreamUrl = `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(
    ids.join(',')
  )}&format=json`;

  https
    .get(upstreamUrl, (upstreamRes) => {
      let body = '';
      upstreamRes.on('data', (chunk) => (body += chunk));
      upstreamRes.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(body);
      });
    })
    .on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'upstream fetch failed', detail: err.message }));
    });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/metar') {
    const ids = url.searchParams.get('ids') || '';
    proxyMetar(req, res, ids);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`날씨비행 서버 실행 중: http://localhost:${PORT}`);
});
