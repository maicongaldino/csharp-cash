import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const original = readFileSync('angular.json', 'utf8');
const workspace = JSON.parse(original);
workspace.projects['sqlite-spike'] = {
  "projectType": "application",
  "root": "tools/spikes/sqlite/angular",
  "sourceRoot": "tools/spikes/sqlite/angular",
  "prefix": "app",
  "architect": {
    "build": {
      "builder": "@angular-devkit/build-angular:browser",
      "options": {
        "outputPath": "dist/sqlite-spike",
        "index": "tools/spikes/sqlite/angular/index.html",
        "main": "tools/spikes/sqlite/angular/main.ts",
        "tsConfig": "tools/spikes/sqlite/angular/tsconfig.json",
        "baseHref": "/cash-spike/",
        "assets": [
          {
            "glob": "worker.mjs",
            "input": "tools/spikes/sqlite",
            "output": "assets/spike"
          },
          {
            "glob": "{index.mjs,sqlite3.wasm,dexie.mjs}",
            "input": "tools/spikes/sqlite/vendor",
            "output": "assets/spike/vendor"
          }
        ],
        "styles": [],
        "scripts": [],
        "serviceWorker": false
      },
      "configurations": {
        "production": {
          "optimization": true,
          "outputHashing": "all",
          "sourceMap": false
        }
      }
    }
  }
};
try {
  writeFileSync('angular.json', JSON.stringify(workspace, null, 2));
  execFileSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build', 'sqlite-spike', '--configuration', 'production'], { stdio: 'inherit' });
} finally {
  writeFileSync('angular.json', original);
}
