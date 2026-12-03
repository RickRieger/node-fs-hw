// Tests for server.js, using Node's built-in test runner (node --test).
// Each test starts its own server in a new temporary folder on a free port,
// so nothing is written to the project folder and the tests can't collide.
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('./server');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let folder;
let server;
let baseUrl;

async function start(options = {}) {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'node-fs-hw-'));
  server = createServer({ folder, cleanupDelay: 200, ...options });
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://localhost:${server.address().port}`;
}

// Returns [status, text]
async function call(method, route) {
  // The timeout turns "no answer" into a failed test instead of a hang
  const response = await fetch(baseUrl + route, { method, signal: AbortSignal.timeout(2000) });
  return [response.status, await response.text()];
}

const exists = (...parts) => fs.existsSync(path.join(folder, ...parts));

beforeEach(() => start());

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(folder, { recursive: true, force: true });
});

describe('/create-directory', () => {
  it('makes the content folder', async () => {
    assert.deepEqual(await call('GET', '/create-directory'), [200, 'content folder created']);
    assert.ok(exists('content'));
  });

  it('says so if the folder already exists, and the server keeps running', async () => {
    await call('GET', '/create-directory');
    assert.deepEqual(await call('GET', '/create-directory'), [200, 'content folder already exists']);
    assert.deepEqual(await call('GET', '/create-directory'), [200, 'content folder already exists']);
  });
});

describe('/create-text', () => {
  it('writes randomText.txt', async () => {
    assert.deepEqual(await call('POST', '/create-text'), [200, 'randomText.txt created']);
    const text = fs.readFileSync(path.join(folder, 'randomText.txt'), 'utf8');
    assert.match(text, /^This is some foreign stuff/);
  });
});

describe('/new-folder-and-file', () => {
  it('copies randomText.txt into content/verbage.txt', async () => {
    await call('GET', '/create-directory');
    await call('POST', '/create-text');
    assert.deepEqual(await call('POST', '/new-folder-and-file'), [200, 'verbage.txt created']);
    assert.equal(
      fs.readFileSync(path.join(folder, 'content', 'verbage.txt'), 'utf8'),
      fs.readFileSync(path.join(folder, 'randomText.txt'), 'utf8'),
    );
  });

  it('makes the content folder if /create-directory was not called', async () => {
    await call('POST', '/create-text');
    assert.deepEqual(await call('POST', '/new-folder-and-file'), [200, 'verbage.txt created']);
    assert.ok(exists('content', 'verbage.txt'));
  });

  it('says to call /create-text first if randomText.txt is missing, and the server keeps running', async () => {
    assert.deepEqual(await call('POST', '/new-folder-and-file'), [404, 'randomText.txt not found. POST to /create-text first.']);
    assert.equal(exists('content'), false);
    assert.deepEqual(await call('POST', '/create-text'), [200, 'randomText.txt created']);
  });

  it('removes the copy and the folder after the delay', async () => {
    await call('POST', '/create-text');
    await call('POST', '/new-folder-and-file');
    assert.ok(exists('content', 'verbage.txt'));
    await wait(350);
    assert.equal(exists('content'), false);
    assert.ok(exists('randomText.txt'), 'randomText.txt is kept');
  });

  it('a new copy restarts the countdown', async () => {
    await call('POST', '/create-text');
    await call('POST', '/new-folder-and-file');
    await wait(120);
    await call('POST', '/new-folder-and-file');
    await wait(120); // 240ms after the first copy, 120ms after the second
    assert.ok(exists('content', 'verbage.txt'), 'the second copy still gets the full delay');
    await wait(250);
    assert.equal(exists('content'), false);
  });

  it('a failed copy does not start the countdown', async () => {
    await call('GET', '/create-directory');
    await call('POST', '/new-folder-and-file'); // fails: no randomText.txt yet
    await wait(350);
    assert.ok(exists('content'), 'the folder from /create-directory is left alone');
  });
});

describe('other requests', () => {
  it('answers 404 for an unknown path', async () => {
    const [status, text] = await call('GET', '/nope');
    assert.equal(status, 404);
    assert.match(text, /\/create-directory/);
  });

  it('answers 405 for GET on a POST route', async () => {
    const response = await fetch(baseUrl + '/create-text', { signal: AbortSignal.timeout(2000) });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'POST');
    assert.equal(exists('randomText.txt'), false);
  });
});
