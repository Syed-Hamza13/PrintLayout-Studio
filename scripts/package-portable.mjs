import { Buffer } from 'node:buffer';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const appVersion = String(pkg.version || '1.0.0').replace(/[^0-9.]/g, '') || '1.0.0';
const assemblyVersion = `${appVersion.split('.').slice(0, 3).join('.')}.0`;

const distDir = join(root, 'dist');
const outDir = join(distDir, 'PrintLayout-Studio-Portable');
const runtimeDir = join(outDir, 'runtime');
const clientOutDir = join(runtimeDir, 'client');
const dataDir = join(outDir, 'data');
const stageDir = join(distDir, '.portable-build');
const zipPath = join(distDir, 'PrintLayout-Studio-Portable.zip');

const isWindows = process.platform === 'win32';
const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const esbuildEntry = join(root, 'node_modules', 'esbuild', 'bin', 'esbuild');

function run(cmd, args, label) {
  console.log(`[portable] ${label}...`);
  const result = isWindows
    ? spawnSync(`${cmd} ${args.join(' ')}`, { cwd: root, stdio: 'inherit', shell: true })
    : spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
  }
}

function buildIcoFromPng(pngPath, icoPath) {
  const resizedPng = join(stageDir, 'icon-256.png');
  const psScript = [
    'Add-Type -AssemblyName System.Drawing;',
    `$src = [System.Drawing.Image]::FromFile('${pngPath.replace(/'/g, "''")}');`,
    '$bmp = New-Object System.Drawing.Bitmap(256, 256);',
    '$g = [System.Drawing.Graphics]::FromImage($bmp);',
    '$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;',
    '$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality;',
    '$g.DrawImage($src, 0, 0, 256, 256);',
    `$bmp.Save('${resizedPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png);`,
    '$g.Dispose(); $bmp.Dispose(); $src.Dispose();',
  ].join(' ');

  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
  const pngBytes = readFileSync(resizedPng);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(0, 6);
  header.writeUInt8(0, 7);
  header.writeUInt8(0, 8);
  header.writeUInt8(0, 9);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(pngBytes.length, 14);
  header.writeUInt32LE(22, 18);
  writeFileSync(icoPath, Buffer.concat([header, pngBytes]));
}

const LAUNCHER_CS = `using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;

[assembly: AssemblyTitle("PrintLayout Studio")]
[assembly: AssemblyDescription("Local PDF N-up and Booklet Imposition Tool")]
[assembly: AssemblyCompany("Syed Hamza")]
[assembly: AssemblyProduct("PrintLayout Studio")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Syed Hamza (MIT License)")]
[assembly: AssemblyVersion("${assemblyVersion}")]
[assembly: AssemblyFileVersion("${assemblyVersion}")]

namespace PrintLayoutPortable {
  class Program {
    private static Process serverProc;
    private static volatile bool shuttingDown = false;

    private delegate bool ConsoleCtrlDelegate(int ctrlType);
    private static ConsoleCtrlDelegate ctrlHandler;

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetConsoleCtrlHandler(ConsoleCtrlDelegate handler, bool add);

    private static bool OnConsoleEvent(int ctrlType) {
      shuttingDown = true;
      StopServer();
      return false;
    }

    private static void StopServer() {
      try {
        if (serverProc != null && !serverProc.HasExited) {
          serverProc.Kill();
          serverProc.WaitForExit(2000);
        }
      } catch { }
    }

    private static bool IsPrintLayoutRunning(int port) {
      try {
        var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
        req.Timeout = 800;
        req.Method = "GET";
        using (var res = (HttpWebResponse)req.GetResponse())
        using (var reader = new StreamReader(res.GetResponseStream())) {
          string body = reader.ReadToEnd();
          return res.StatusCode == HttpStatusCode.OK && body.Contains("clientBuilt");
        }
      } catch {
        return false;
      }
    }

    private static bool IsPortAvailable(int port) {
      TcpListener probe = null;
      try {
        probe = new TcpListener(IPAddress.Loopback, port);
        probe.Start();
        return true;
      } catch {
        return false;
      } finally {
        if (probe != null) try { probe.Stop(); } catch { }
      }
    }

    private static int PickPort(int preferred) {
      if (IsPortAvailable(preferred)) return preferred;
      var listener = new TcpListener(IPAddress.Loopback, 0);
      listener.Start();
      int freePort = ((IPEndPoint)listener.LocalEndpoint).Port;
      listener.Stop();
      return freePort;
    }

    private static void OpenBrowser(string url) {
      try {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
      } catch {
        Console.WriteLine("Open this address in your browser: " + url);
      }
    }

    private static bool IsWritableDir(string dir) {
      try {
        Directory.CreateDirectory(dir);
        string probe = Path.Combine(dir, ".write-test-" + Process.GetCurrentProcess().Id);
        File.WriteAllText(probe, "ok");
        File.Delete(probe);
        return true;
      } catch {
        return false;
      }
    }

    static int Main(string[] args) {
      Console.Title = "PrintLayout Studio";
      string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\\\', '/');
      string runtimeDir = Path.Combine(baseDir, "runtime");
      string nodeExe = Path.Combine(runtimeDir, "node.exe");
      string serverScript = Path.Combine(runtimeDir, "server.cjs");
      string clientDir = Path.Combine(runtimeDir, "client");
      bool isPortable = File.Exists(Path.Combine(baseDir, "portable.flag"));

      string localUserData = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "PrintLayout Studio"
      );

      string dataDir = (isPortable && IsWritableDir(Path.Combine(baseDir, "data")))
        ? Path.Combine(baseDir, "data")
        : Path.Combine(localUserData, "data");
      string tmpDir = (isPortable && IsWritableDir(Path.Combine(baseDir, "tmp")))
        ? Path.Combine(baseDir, "tmp")
        : Path.Combine(localUserData, "tmp");

      if (!File.Exists(nodeExe) || !File.Exists(serverScript) || !File.Exists(Path.Combine(clientDir, "index.html"))) {
        Console.ForegroundColor = ConsoleColor.Red;
        Console.WriteLine("PrintLayout Studio runtime files are missing.");
        Console.ResetColor();
        Console.WriteLine("Keep PrintLayout-Studio.exe together with the \\"runtime\\" folder.");
        Console.WriteLine("Press any key to exit...");
        Console.ReadKey(true);
        return 1;
      }

      if (IsPrintLayoutRunning(8787)) {
        string existingUrl = "http://127.0.0.1:8787";
        Console.WriteLine("PrintLayout Studio is already running at " + existingUrl);
        OpenBrowser(existingUrl);
        Thread.Sleep(600);
        return 0;
      }

      Directory.CreateDirectory(dataDir);
      Directory.CreateDirectory(tmpDir);

      int port = PickPort(8787);
      string url = "http://127.0.0.1:" + port;

      ctrlHandler = new ConsoleCtrlDelegate(OnConsoleEvent);
      SetConsoleCtrlHandler(ctrlHandler, true);
      AppDomain.CurrentDomain.ProcessExit += (s, e) => StopServer();

      var psi = new ProcessStartInfo {
        FileName = nodeExe,
        Arguments = "\\"" + serverScript + "\\"",
        WorkingDirectory = baseDir,
        UseShellExecute = false,
        CreateNoWindow = true,
        RedirectStandardOutput = true,
        RedirectStandardError = true
      };
      psi.EnvironmentVariables["HOST"] = "127.0.0.1";
      psi.EnvironmentVariables["PORT"] = port.ToString();
      psi.EnvironmentVariables["PRINTLAYOUT_ROOT"] = runtimeDir;
      psi.EnvironmentVariables["CLIENT_DIST"] = clientDir;
      psi.EnvironmentVariables["CLIENT_PUBLIC"] = clientDir;
      psi.EnvironmentVariables["DATA_DIR"] = dataDir;
      psi.EnvironmentVariables["TMP_DIR"] = tmpDir;

      Console.WriteLine("======================================================");
      Console.WriteLine("  PrintLayout Studio (Local & Offline)");
      Console.WriteLine("======================================================");
      Console.WriteLine("  URL:       " + url);
      Console.WriteLine("  Templates: " + Path.Combine(dataDir, "templates.json"));
      Console.WriteLine("");
      Console.WriteLine("  Starting local server and opening your browser...");
      Console.WriteLine("  Keep this window open while using the app.");
      Console.WriteLine("  Close this window or press Ctrl+C to stop.");
      Console.WriteLine("======================================================");
      Console.WriteLine("");

      serverProc = new Process { StartInfo = psi, EnableRaisingEvents = true };
      serverProc.OutputDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Console.WriteLine("  " + e.Data); };
      serverProc.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Console.Error.WriteLine("  [err] " + e.Data); };
      serverProc.Start();
      serverProc.BeginOutputReadLine();
      serverProc.BeginErrorReadLine();

      bool ready = false;
      for (int i = 0; i < 100 && !shuttingDown && !serverProc.HasExited; i++) {
        if (IsPrintLayoutRunning(port)) {
          ready = true;
          break;
        }
        Thread.Sleep(150);
      }

      if (ready) {
        OpenBrowser(url);
      } else if (!shuttingDown) {
        Console.ForegroundColor = ConsoleColor.Yellow;
        Console.WriteLine("  Server took too long to respond. Try opening: " + url);
        Console.ResetColor();
      }

      serverProc.WaitForExit();
      return shuttingDown ? 0 : serverProc.ExitCode;
    }
  }
}
`;

const BAT_LAUNCHER = `@echo off
setlocal
cd /d "%~dp0"

set "PRINTLAYOUT_ROOT=%~dp0runtime"
set "CLIENT_DIST=%~dp0runtime\\client"
set "CLIENT_PUBLIC=%~dp0runtime\\client"
set "DATA_DIR=%~dp0data"
set "TMP_DIR=%~dp0tmp"
set "HOST=127.0.0.1"
set "PORT=8787"

if not exist "%~dp0data" mkdir "%~dp0data"
if not exist "%~dp0tmp" mkdir "%~dp0tmp"

echo Starting PrintLayout Studio on http://127.0.0.1:%PORT% ...
start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:%PORT%"
"%~dp0runtime\\node.exe" "%~dp0runtime\\server.cjs"
`;

const PORTABLE_README = `PrintLayout Studio — Portable Windows Edition
==============================================

1. Double-click "PrintLayout-Studio.exe" (or "Start PrintLayout Studio.bat").
2. Your web browser will open automatically at http://127.0.0.1:8787.
3. Keep the PrintLayout Studio window open while working; close it when done.
4. Saved layout templates are stored in the "data\\templates.json" folder here,
   so moving this folder keeps all your templates intact.
5. No Node.js, internet connection, or installation is required on any Windows 10/11 PC.
`;

// --- Execute Packaging ---
if (!isWindows) {
  throw new Error('Portable Windows .exe packaging must be run on Windows.');
}
if (!existsSync(esbuildEntry)) {
  throw new Error(`esbuild not found at ${esbuildEntry}. Run "npm install" first.`);
}
if (!existsSync(cscPath)) {
  throw new Error(`Windows .NET compiler not found at ${cscPath}.`);
}

run(isWindows ? 'npm.cmd' : 'npm', ['run', 'build'], 'Building shared, client, and server');

const existingTemplates = join(dataDir, 'templates.json');
let preservedTemplates = null;
if (existsSync(existingTemplates)) {
  preservedTemplates = readFileSync(existingTemplates);
}

rmSync(outDir, { recursive: true, force: true });
rmSync(stageDir, { recursive: true, force: true });
mkdirSync(clientOutDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });
mkdirSync(stageDir, { recursive: true });

if (preservedTemplates) {
  writeFileSync(existingTemplates, preservedTemplates);
}

console.log('[portable] Copying Node.js runtime...');
cpSync(process.execPath, join(runtimeDir, 'node.exe'));

console.log('[portable] Copying built frontend assets...');
cpSync(join(root, 'client', 'dist'), clientOutDir, { recursive: true });

console.log('[portable] Bundling backend server with esbuild...');
execFileSync(
  process.execPath,
  [
    esbuildEntry,
    join(root, 'server', 'src', 'server.ts'),
    '--bundle',
    '--platform=node',
    '--target=node20',
    '--format=cjs',
    '--minify',
    '--define:import.meta.url=__importMetaUrl',
    '--banner:js=const __importMetaUrl = require("url").pathToFileURL(__filename).href;',
    `--outfile=${join(runtimeDir, 'server.cjs')}`,
  ],
  { cwd: root, stdio: 'inherit' },
);

const logoPath = join(root, 'client', 'public', 'printlayout-studio-logo.png');
const icoPath = join(runtimeDir, 'app.ico');
if (existsSync(logoPath)) {
  console.log('[portable] Generating Windows app icon from printlayout-studio-logo.png...');
  buildIcoFromPng(logoPath, icoPath);
}

console.log('[portable] Compiling PrintLayout-Studio.exe launcher...');
const csPath = join(stageDir, 'Launcher.cs');
writeFileSync(csPath, LAUNCHER_CS, 'utf8');
const cscArgs = ['/nologo', '/target:exe', '/optimize+', `/out:${join(outDir, 'PrintLayout-Studio.exe')}`];
if (existsSync(icoPath)) cscArgs.push(`/win32icon:${icoPath}`);
cscArgs.push(csPath);
execFileSync(cscPath, cscArgs, { stdio: 'inherit' });

writeFileSync(join(outDir, 'portable.flag'), 'portable\r\n', 'utf8');
writeFileSync(join(outDir, 'Start PrintLayout Studio.bat'), BAT_LAUNCHER.replace(/\n/g, '\r\n'), 'utf8');
writeFileSync(join(outDir, 'README.txt'), PORTABLE_README.replace(/\n/g, '\r\n'), 'utf8');

rmSync(stageDir, { recursive: true, force: true });

console.log('[portable] Creating PrintLayout-Studio-Portable.zip...');
rmSync(zipPath, { force: true });
execFileSync(
  'powershell',
  [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${outDir.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}'`,
  ],
  { stdio: 'inherit' },
);

console.log(`\n[portable] Done!`);
console.log(`  Folder: ${resolve(outDir)}`);
console.log(`  Zip:    ${resolve(zipPath)}`);
