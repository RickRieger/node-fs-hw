# Node fs Homework

[![Tests](https://github.com/RickRieger/node-fs-hw/actions/workflows/tests.yml/badge.svg)](https://github.com/RickRieger/node-fs-hw/actions/workflows/tests.yml)

**No live site.** This is a small Node web server that works with files on your own computer, so it runs locally, not on a web page. The badge above shows the latest test run on GitHub Actions; click it to see the results.

A homework assignment from the **Code Immersives** bootcamp in New York City (**May 2021**), in the Node unit. It uses Node's built-in **`http`** module to answer requests and the **`fs`** (file system) module to make folders and write, read, copy and delete files. It uses no packages.

## What it does

Each route does one file job:

| Route | What it does |
| --- | --- |
| `/create-directory` | makes a `content` folder |
| `POST /create-text` | writes `randomText.txt` with a line of text |
| `POST /new-folder-and-file` | copies `randomText.txt` to `content/verbage.txt`, making the folder if needed. **7 seconds later** the copy and the folder are removed. |

Any other path gets a 404 that lists the routes. A GET to one of the POST routes gets a 405.

## Try it

```bash
npm start    # or: node server.js   (prints "Server Started!!! http://localhost:3000")
```

In a second terminal (on Windows PowerShell, type `curl.exe` instead of `curl`):

```bash
curl http://localhost:3000/create-directory          # content folder created
curl -X POST http://localhost:3000/create-text       # randomText.txt created
curl -X POST http://localhost:3000/new-folder-and-file   # verbage.txt created
```

Look in the folder you started the server from: `content/verbage.txt` appears, then disappears 7 seconds later. `/create-directory` also works in a browser. To use another port, set `PORT` (for example `PORT=4000 npm start`).

## How it works

**Callbacks, one step after another.** Every `fs` call here takes a callback that runs when the file job is done, with an `error` as its first argument. Copying the file is three steps in a row, each one inside the callback of the one before:

```js
fs.readFile(textFile, 'utf8', function (error, text) {          // 1. read the original
  ...
  fs.mkdir(contentFolder, { recursive: true }, function (error) { // 2. make sure the folder exists
    ...
    fs.writeFile(copyFile, text, function (error) {               // 3. write the copy
      ...
      send(response, 200, 'verbage.txt created');
      scheduleCleanup();
    });
  });
});
```

`{ recursive: true }` makes `mkdir` do nothing when the folder is already there, instead of failing.

**The cleanup** is a `setTimeout`: after 7 seconds it deletes the copy (`fs.unlink`), then the empty folder (`fs.rmdir`). A new copy restarts the countdown with `clearTimeout`, so every copy gets the full 7 seconds.

## Run the tests

```bash
npm test   # expected: 11 passing
```

[`server.test.js`](server.test.js) uses **Node's built-in test runner**, so there's nothing to install. Each test starts its own server in a new temporary folder on a free port, with a short cleanup delay, and sends it real requests with `fetch`. That's why [`server.js`](server.js) exports `createServer()` and only starts listening when you run the file directly. **GitHub Actions** runs the tests on every push and pull request.

## Cleanup log

### 2026-12-03

My three commits from May 17, 2021 ("initial commit", "update", "update2") worked when the routes were called in order. But one wrong call stopped the whole server.

**1. A failed request crashed the server**

*Why:* the error handlers passed the error object itself to `response.end()`, which only accepts text. That throws a `TypeError`, and an error thrown there stops Node. Calling `/create-directory` twice ("folder already exists") was enough. Another handler called `response.error()`, which doesn't exist, so `/new-folder-and-file` before `/create-text` crashed too.

```js
response.end(error);                         // before: TypeError, server stops
response.end(`Error: ${error.message}`);     // after: the message is sent as text
```

The two common mistakes now get a plain answer: "content folder already exists", and "randomText.txt not found. POST to /create-text first." (404). Any other error answers with status 500, so a client can tell something failed.

**2. Some requests never got an answer**

*Why:* only the three exact routes called `response.end()`. Any other path, or a GET to a POST route, left the browser or curl waiting until it gave up. They now get a 404 listing the routes, or a 405.

**3. `/new-folder-and-file` needed `/create-directory` first**

*Why:* it wrote into `content/` without making sure the folder existed, so on its own it failed (and, before fix 1, crashed). It now makes the folder too, as the route's name says.

**4. The 7-second cleanup**

*Why:* the timer started on every request, even one that failed, and each request added another timer. Two copies made 5 seconds apart meant the first timer removed the second copy after only 2 seconds. Now one timer starts only after a copy is written, and a new copy restarts it.

```js
// before: inside the route, on every request
setTimeout(function(){
  fs.unlink("./content/verbage.txt", ()=>{
    fs.rmdir("content", ()=>(console.log("content removed")));
  }) }, 7000);

// after: called only once the copy is written
function scheduleCleanup() {
  clearTimeout(cleanupTimer);
  cleanupTimer = setTimeout(function () {
    fs.unlink(copyFile, function () {
      fs.rmdir(contentFolder, function () {
        console.log('content removed');
      });
    });
  }, cleanupDelay);
}
```

**5. Tidied `server.js`**

*Why:* to make it easier to read and test. Each route is now its own function, with a `send()` helper for the status and content type. The POST routes read the request body into a variable that was never used (the `JSON.parse` of it was removed in "update2"), so that code is gone. `path` was imported but unused; it now builds the file paths. To check the tidy changed nothing, I ran the code before and after it through the same 6 scripted runs (each route, missing files, a second `/create-directory`, unknown paths, and the 7-second cleanup). The responses and files were identical.

**6. `package.json`, `.gitignore` and tests**

*Why:* the `.gitignore` listed `package.json` itself, so the repo had none, and there was no way to run it except knowing to type `node server.js`. There's now a `package.json` with `npm start` and `npm test`, and the `.gitignore` covers only `node_modules` and the files the server makes while you try it. The 11 tests are new. Putting back each old behavior (no folder made, stacked timers, cleanup after a failed copy, no answer for other paths) makes at least one of them fail.

**7. README**

*Why:* there wasn't one.
