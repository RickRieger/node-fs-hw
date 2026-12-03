// A small web server for practicing Node's built-in fs (file system)
// module. Each route does one file job:
//
//   /create-directory          makes a "content" folder
//   POST /create-text          writes randomText.txt
//   POST /new-folder-and-file  copies randomText.txt to content/verbage.txt,
//                              then removes the copy and the folder 7 seconds later
//
// Start it with `npm start` (or `node server.js`), then call the routes with
// curl, Postman, or a browser (for /create-directory).

const http = require('http');
const fs = require('fs');
const path = require('path');

const TEXT = "This is some foreign stuff, but I'm gonna get it, and make some money!";

// folder:       where the files go (by default, the folder the server is started from)
// cleanupDelay: how long the copy stays, in milliseconds
function createServer({ folder = process.cwd(), cleanupDelay = 7000 } = {}) {
  const contentFolder = path.join(folder, 'content');
  const textFile = path.join(folder, 'randomText.txt');
  const copyFile = path.join(contentFolder, 'verbage.txt');
  let cleanupTimer;

  function send(response, status, message) {
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(message);
  }

  // Remove the copy, then the content folder. Starting over on each copy
  // means a new copy always gets the full delay.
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

  function createDirectory(response) {
    fs.mkdir(contentFolder, function (error) {
      if (error && error.code === 'EEXIST') {
        send(response, 200, 'content folder already exists');
      } else if (error) {
        send(response, 500, `Error: ${error.message}`);
      } else {
        send(response, 200, 'content folder created');
      }
    });
  }

  function createText(response) {
    fs.writeFile(textFile, TEXT, function (error) {
      if (error) {
        send(response, 500, `Error: ${error.message}`);
      } else {
        send(response, 200, 'randomText.txt created');
      }
    });
  }

  function newFolderAndFile(response) {
    fs.readFile(textFile, 'utf8', function (error, text) {
      if (error && error.code === 'ENOENT') {
        send(response, 404, 'randomText.txt not found. POST to /create-text first.');
        return;
      }
      if (error) {
        send(response, 500, `Error: ${error.message}`);
        return;
      }
      // Make the folder if /create-directory wasn't called first
      fs.mkdir(contentFolder, { recursive: true }, function (error) {
        if (error) {
          send(response, 500, `Error: ${error.message}`);
          return;
        }
        fs.writeFile(copyFile, text, function (error) {
          if (error) {
            send(response, 500, `Error: ${error.message}`);
          } else {
            send(response, 200, 'verbage.txt created');
            scheduleCleanup();
          }
        });
      });
    });
  }

  const postRoutes = {
    '/create-text': createText,
    '/new-folder-and-file': newFolderAndFile,
  };

  const server = http.createServer(function (request, response) {
    if (request.url === '/create-directory') {
      createDirectory(response);
    } else if (postRoutes[request.url] && request.method === 'POST') {
      postRoutes[request.url](response);
    } else if (postRoutes[request.url]) {
      response.setHeader('Allow', 'POST');
      send(response, 405, `Use POST for ${request.url}`);
    } else {
      send(response, 404, 'Not found. The routes are /create-directory, /create-text (POST) and /new-folder-and-file (POST).');
    }
  });

  // Don't leave a cleanup waiting after the server stops
  server.on('close', function () {
    clearTimeout(cleanupTimer);
  });

  return server;
}

// Start listening only when run directly (`node server.js`), not when the
// tests load this file
if (require.main === module) {
  const port = process.env.PORT || 3000;
  createServer().listen(port, function () {
    console.log(`Server Started!!! http://localhost:${port}`);
  });
}

module.exports = { createServer };
