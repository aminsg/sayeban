'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseShareLink, parseSubscriptionContent, parseLinksText, decodeBase64 } = require('../src/parser');

test('vless + reality + vision link', () => {
  const link = 'vless://11111111-2222-3333-4444-555555555555@example.com:443?encryption=none&security=reality&sni=cdn.example.com&fp=chrome&pbk=abcdefghijklmnopqrstuvwxyz1234567890ABCDEFG&sid=ab12&type=tcp&flow=xtls-rprx-vision#Reality%20Node';
  const node = parseShareLink(link);
  assert.equal(node.protocol, 'vless');
  assert.equal(node.name, 'Reality Node');
  assert.equal(node.host, 'example.com');
  assert.equal(node.port, 443);
  assert.equal(node.outbound.type, 'vless');
  assert.equal(node.outbound.uuid, '11111111-2222-3333-4444-555555555555');
  assert.equal(node.outbound.flow, 'xtls-rprx-vision');
  assert.equal(node.outbound.tls.enabled, true);
  assert.equal(node.outbound.tls.server_name, 'cdn.example.com');
  assert.equal(node.outbound.tls.utls.fingerprint, 'chrome');
  assert.equal(node.outbound.tls.reality.enabled, true);
  assert.equal(node.outbound.tls.reality.public_key, 'abcdefghijklmnopqrstuvwxyz1234567890ABCDEFG');
  assert.equal(node.outbound.tls.reality.short_id, 'ab12');
});

test('vless + websocket + tls link', () => {
  const link = 'vless://11111111-2222-3333-4444-555555555555@1.2.3.4:8443?security=tls&sni=ws.example.com&type=ws&host=ws.example.com&path=%2Fchat&alpn=h2%2Chttp%2F1.1#WS';
  const node = parseShareLink(link);
  assert.equal(node.name, 'WS');
  assert.equal(node.outbound.tls.enabled, true);
  assert.equal(node.outbound.transport.type, 'ws');
  assert.equal(node.outbound.transport.path, '/chat');
  assert.equal(node.outbound.transport.headers.Host, 'ws.example.com');
  assert.deepEqual(node.outbound.tls.alpn, ['h2', 'http/1.1']);
});

test('vmess base64 json link', () => {
  const cfg = { v: '2', ps: 'VMess Node', add: 'vm.example.com', port: '443', id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', aid: '0', scy: 'auto', net: 'ws', type: 'none', host: 'cdn.example.com', path: '/ws', tls: 'tls', sni: 'cdn.example.com' };
  const link = `vmess://${Buffer.from(JSON.stringify(cfg)).toString('base64')}`;
  const node = parseShareLink(link);
  assert.equal(node.protocol, 'vmess');
  assert.equal(node.name, 'VMess Node');
  assert.equal(node.outbound.type, 'vmess');
  assert.equal(node.outbound.server, 'vm.example.com');
  assert.equal(node.outbound.server_port, 443);
  assert.equal(node.outbound.uuid, cfg.id);
  assert.equal(node.outbound.tls.enabled, true);
  assert.equal(node.outbound.transport.type, 'ws');
  assert.equal(node.outbound.transport.path, '/ws');
});

test('trojan link with grpc transport', () => {
  const link = 'trojan://p%40ss@trojan.example.com:443?security=tls&sni=trojan.example.com&type=grpc&serviceName=svc&allowInsecure=1#Trojan';
  const node = parseShareLink(link);
  assert.equal(node.protocol, 'trojan');
  assert.equal(node.outbound.type, 'trojan');
  assert.equal(node.outbound.password, 'p@ss');
  assert.equal(node.outbound.tls.insecure, true);
  assert.equal(node.outbound.transport.type, 'grpc');
  assert.equal(node.outbound.transport.service_name, 'svc');
});

test('shadowsocks SIP002 and plugin link', () => {
  const userinfo = Buffer.from('aes-256-gcm:secret').toString('base64url');
  let node = parseShareLink(`ss://${userinfo}@ss.example.com:8388#SS%20Node`);
  assert.equal(node.protocol, 'shadowsocks');
  assert.equal(node.outbound.method, 'aes-256-gcm');
  assert.equal(node.outbound.password, 'secret');
  assert.equal(node.outbound.server_port, 8388);

  const plain = Buffer.from('chacha20-ietf-poly1305:another').toString('base64');
  node = parseShareLink(`ss://${plain}@1.2.3.4:443?plugin=obfs-local%3Bobfs%3Dhttp%3Bobfs-host%3Dbing.com#Obfs`);
  assert.equal(node.outbound.plugin, 'obfs-local');
  assert.equal(node.outbound.plugin_opts, 'obfs=http;obfs-host=bing.com');
});

test('hysteria2, tuic, socks and http proxies', () => {
  let node = parseShareLink('hysteria2://pass@hy.example.com:443?sni=hy.example.com&insecure=1#HY2');
  assert.equal(node.outbound.type, 'hysteria2');
  assert.equal(node.outbound.server_port, 443);

  node = parseShareLink('tuic://uuid-here:pw-here@tuic.example.com:443?congestion_control=bbr&alpn=h3#TUIC');
  assert.equal(node.outbound.type, 'tuic');
  assert.equal(node.outbound.uuid, 'uuid-here');
  assert.equal(node.outbound.password, 'pw-here');

  node = parseShareLink('socks5://127.0.0.1:1080#Local%20SOCKS');
  assert.equal(node.outbound.type, 'socks');
  assert.equal(node.outbound.server_port, 1080);

  node = parseShareLink('http://user:pass@proxy.example.com:8080#HTTP');
  assert.equal(node.outbound.type, 'http');
  assert.equal(node.outbound.username, 'user');
  assert.equal(node.outbound.password, 'pass');
});

test('unsupported transports and garbage links fail with a clear message', () => {
  assert.throws(() => parseShareLink('vless://11111111-2222-3333-4444-555555555555@example.com:443?type=xhttp'), /xhttp|پشتیبانی/);
  assert.throws(() => parseShareLink('not a link'), /نامعتبر|پشتیبانی/);
  assert.throws(() => parseShareLink('vless://broken@example.com'), /پورت|نامعتبر/);
});

test('base64 subscription and text links', () => {
  const lines = [
    'vless://11111111-2222-3333-4444-555555555555@a.example.com:443?security=tls&type=tcp#A',
    'trojan://pass@b.example.com:443?security=tls#B',
  ];
  const encoded = Buffer.from(lines.join('\n')).toString('base64');
  assert.equal(decodeBase64(encoded).split('\n').length, 2);
  const sub = parseSubscriptionContent(encoded);
  assert.equal(sub.nodes.length, 2);
  assert.deepEqual(sub.nodes.map((n) => n.name), ['A', 'B']);

  const text = parseLinksText(`${lines[0]}\n# comment\n\nnot-a-link\n${lines[1]}`);
  assert.equal(text.nodes.length, 2);
  assert.equal(text.errors.length, 1);
});
