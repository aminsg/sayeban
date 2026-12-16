'use strict';

const net = require('net');
const http = require('http');

/** Tiny no-auth SOCKS5 server that forwards every CONNECT to a fixed local target. */
function startMockSocks5(forcedTarget) {
  const seen = [];
  const server = net.createServer((client) => {
    let buf = Buffer.alloc(0);
    let stage = 'greeting';
    let upstream = null;

    const fail = () => {
      try { client.end(Buffer.from([0x05, 0x01, 0x00, 0x01, 0, 0, 0, 0, 0, 0])); } catch { /* ignore */ }
      client.destroy();
    };

    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 'greeting') {
        if (buf.length < 2) return;
        const n = buf[1];
        if (buf.length < 2 + n) return;
        buf = buf.subarray(2 + n);
        stage = 'request';
        client.write(Buffer.from([0x05, 0x00]));
      }
      if (stage === 'request') {
        if (buf.length < 4) return;
        if (buf[0] !== 0x05 || buf[1] !== 0x01) return fail();
        const atyp = buf[3];
        let host = '';
        let offset = 4;
        if (atyp === 0x01) {
          if (buf.length < 4 + 4 + 2) return;
          host = `${buf[4]}.${buf[5]}.${buf[6]}.${buf[7]}`;
          offset = 8;
        } else if (atyp === 0x03) {
          const len = buf[4];
          if (buf.length < 5 + len + 2) return;
          host = buf.subarray(5, 5 + len).toString('utf8');
          offset = 5 + len;
        } else if (atyp === 0x04) {
          if (buf.length < 4 + 16 + 2) return;
          host = 'ipv6';
          offset = 20;
        } else return fail();
        const port = buf.readUInt16BE(offset);
        buf = buf.subarray(offset + 2);
        stage = 'stream';
        client.removeListener('data', onData);
        const target = forcedTarget || { host, port };
        seen.push({ host, port });
        upstream = net.connect(target.port, target.host, () => {
          client.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0x00, 0x00]));
          if (buf.length) upstream.write(buf);
          client.pipe(upstream);
          upstream.pipe(client);
        });
        upstream.on('error', () => client.destroy());
        client.on('error', () => { if (upstream) upstream.destroy(); });
      }
    };
    client.on('data', onData);
    client.on('error', () => { if (upstream) upstream.destroy(); });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ port: server.address().port, server, seen, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}

function startTarget() {
  const server = http.createServer((req, res) => {
    if (req.url === '/generate_204') {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, url: req.url, host: req.headers.host, via: 'mock-target' }));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, server, close: () => new Promise((r) => server.close(() => r())) }));
  });
}

function proxyRequest(proxyPort, targetUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const req = http.request({
      host: '127.0.0.1',
      port: proxyPort,
      method: 'GET',
      path: targetUrl,
      headers: { Host: u.host, Connection: 'close' },
      timeout: 8000,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

module.exports = { startMockSocks5, startTarget, proxyRequest };
