const http = require("http");
const fs = require('fs');
const path = require('path');

// 7 seconds after the last copy is made, remove it and the content folder.
// Starting over on each copy means a new copy always gets the full 7 seconds.
let cleanupTimer;
function scheduleCleanup() {
  clearTimeout(cleanupTimer);
  cleanupTimer = setTimeout(function () {
    fs.unlink("./content/verbage.txt", () => {
      fs.rmdir("content", () => console.log("content removed"));
    });
  }, 7000);
}

http
.createServer(function (request, response) {
  if (request.url === "/create-directory") {
    fs.mkdir("content", function (error, data) {
      if (error) {
        response.end(`Error: ${error.message}`);
      } else {
        response.end("content folder created");
      }
    }); 
  } else if (request.url === "/create-text" && request.method === "POST") {
    let body = "";
    request.on("data", function (data) {
      body += data.toString();
    });
    request.on("end", function () {
      fs.writeFile("randomText.txt", "This is some foreign stuff, but I'm gonna get it, and make some money!", function (error) {
        if (error) {
          response.end(`Error: ${error.message}`);
        } else {
          response.end("randomText.txt created");
        }
      });
    });
  } else if (request.url === "/new-folder-and-file" && request.method === "POST") {
    let body = "";
    request.on("data", function (data) {
      body += data.toString();
    });
    request.on("end", function () {
      fs.readFile('randomText.txt', 'utf8' , (error, data) => {
        if (error) {
          response.end(`Error: ${error.message}`);
          return
        }

        // Make the folder if /create-directory wasn't called first
        fs.mkdir("content", { recursive: true }, function (error) {
          if (error) {
            response.end(`Error: ${error.message}`);
            return;
          }
          fs.writeFile("content/verbage.txt", data, function (error) {
            if (error) {
              response.end(`Error: ${error.message}`);
            } else {
              response.end("verbage.txt created");
              scheduleCleanup();
            }
          });
        });
      });
    });
    } else if (request.url === "/create-text" || request.url === "/new-folder-and-file") {
      response.writeHead(405, { Allow: "POST" });
      response.end(`Use POST for ${request.url}`);
    } else {
      response.writeHead(404);
      response.end("Not found. The routes are /create-directory, /create-text (POST) and /new-folder-and-file (POST).");
    }
  })
  
  .listen(3000, function () {
    console.log("Server Started!!!");
  });