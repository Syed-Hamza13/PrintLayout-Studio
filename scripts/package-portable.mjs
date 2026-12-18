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
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("PrintLayout Studio")]
[assembly: AssemblyDescription("Local PDF N-up and Booklet Imposition Tool")]
[assembly: AssemblyCompany("Syed Hamza")]
[assembly: AssemblyProduct("PrintLayout Studio")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Syed Hamza (MIT License)")]
[assembly: AssemblyVersion("${assemblyVersion}")]
[assembly: AssemblyFileVersion("${assemblyVersion}")]

namespace PrintLayoutPortable {
  class HiddenHostForm : Form {
    public HiddenHostForm() {
      ShowInTaskbar = false;
      Text = "PrintLayout Studio";
    }
    protected override void SetVisibleCore(bool value) {
      if (!IsHandleCreated) CreateHandle();
      base.SetVisibleCore(false);
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
      Program.ShutdownCleanly();
      base.OnFormClosing(e);
    }
  }

  static class Program {
    private static Process serverProc;
    private static volatile bool shuttingDown = false;
    private static NotifyIcon trayIcon;
    private static string activePortFile;
    private static string activeUrl;

    public static void ShutdownCleanly() {
      try {
        if (trayIcon != null) trayIcon.Visible = false;
      } catch { }
      StopServer();
    }

    private static void StopServer() {
      shuttingDown = true;
      try {
        if (!string.IsNullOrEmpty(activePortFile) && File.Exists(activePortFile)) {
          File.Delete(activePortFile);
        }
      } catch { }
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
        req.Timeout = 700;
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

    private static int FindRunningPort(string portFilePath) {
      if (IsPrintLayoutRunning(8787)) return 8787;
      try {
        if (File.Exists(portFilePath)) {
          int savedPort;
          if (int.TryParse(File.ReadAllText(portFilePath).Trim(), out savedPort) && savedPort > 0) {
            if (IsPrintLayoutRunning(savedPort)) return savedPort;
          }
        }
      } catch { }
      return 0;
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
      } catch { }
    }

    private static void OpenFolder(string folderPath) {
      try {
        Directory.CreateDirectory(folderPath);
        Process.Start(new ProcessStartInfo(folderPath) { UseShellExecute = true });
      } catch { }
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

    [STAThread]
    static int Main(string[] args) {
      bool skipBrowser = Array.Exists(args, a => a == "--no-browser");
      Application.EnableVisualStyles();
      Application.SetCompatibleTextRenderingDefault(false);

      string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\\\', '/');
      string runtimeDir = Path.Combine(baseDir, "runtime");
      string nodeExe = Path.Combine(runtimeDir, "node.exe");
      string serverScript = Path.Combine(runtimeDir, "server.cjs");
      string clientDir = Path.Combine(runtimeDir, "client");
      string iconPath = Path.Combine(runtimeDir, "app.ico");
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

      activePortFile = Path.Combine(localUserData, "active-port.txt");

      if (!File.Exists(nodeExe) || !File.Exists(serverScript) || !File.Exists(Path.Combine(clientDir, "index.html"))) {
        MessageBox.Show(
          "PrintLayout Studio runtime files are missing.\\n\\nKeep PrintLayout-Studio.exe together with the \\"runtime\\" folder.",
          "PrintLayout Studio",
          MessageBoxButtons.OK,
          MessageBoxIcon.Error
        );
        return 1;
      }

      int existingPort = FindRunningPort(activePortFile);
      if (existingPort > 0) {
        OpenBrowser("http://127.0.0.1:" + existingPort);
        return 0;
      }

      Directory.CreateDirectory(localUserData);
      Directory.CreateDirectory(dataDir);
      Directory.CreateDirectory(tmpDir);

      int port = PickPort(8787);
      activeUrl = "http://127.0.0.1:" + port;

      var psi = new ProcessStartInfo {
        FileName = nodeExe,
        Arguments = "\\"" + serverScript + "\\"",
        WorkingDirectory = baseDir,
        UseShellExecute = false,
        CreateNoWindow = true,
        WindowStyle = ProcessWindowStyle.Hidden,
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

      string logPath = Path.Combine(localUserData, "server.log");
      serverProc = new Process { StartInfo = psi, EnableRaisingEvents = true };
      serverProc.OutputDataReceived += (s, e) => {
        if (!string.IsNullOrEmpty(e.Data)) {
          try { File.AppendAllText(logPath, e.Data + Environment.NewLine); } catch { }
        }
      };
      serverProc.ErrorDataReceived += (s, e) => {
        if (!string.IsNullOrEmpty(e.Data)) {
          try { File.AppendAllText(logPath, "[err] " + e.Data + Environment.NewLine); } catch { }
        }
      };
      try { File.WriteAllText(logPath, ""); } catch { }
      serverProc.Start();
      serverProc.BeginOutputReadLine();
      serverProc.BeginErrorReadLine();

      bool ready = false;
      for (int i = 0; i < 100 && !serverProc.HasExited; i++) {
        if (IsPrintLayoutRunning(port)) {
          ready = true;
          break;
        }
        Thread.Sleep(150);
      }

      if (!ready) {
        StopServer();
        MessageBox.Show(
          "PrintLayout Studio failed to start its local server on port " + port + ".\\nCheck log: " + logPath,
          "PrintLayout Studio",
          MessageBoxButtons.OK,
          MessageBoxIcon.Error
        );
        return 1;
      }

      try { File.WriteAllText(activePortFile, port.ToString()); } catch { }

      Icon appIcon = SystemIcons.Application;
      try {
        if (File.Exists(iconPath)) appIcon = new Icon(iconPath);
      } catch { }

      var menu = new ContextMenuStrip();
      var openItem = new ToolStripMenuItem("Open PrintLayout Studio");
      openItem.Font = new Font(openItem.Font, FontStyle.Bold);
      openItem.Click += (s, e) => OpenBrowser(activeUrl);

      var templatesItem = new ToolStripMenuItem("Open Templates Folder");
      templatesItem.Click += (s, e) => OpenFolder(dataDir);

      var exitItem = new ToolStripMenuItem("Stop && Exit PrintLayout Studio");
      exitItem.Click += (s, e) => {
        if (trayIcon != null) trayIcon.Visible = false;
        StopServer();
        Application.Exit();
      };

      menu.Items.Add(openItem);
      menu.Items.Add(templatesItem);
      menu.Items.Add(new ToolStripSeparator());
      menu.Items.Add(exitItem);

      trayIcon = new NotifyIcon {
        Icon = appIcon,
        Text = "PrintLayout Studio (" + activeUrl + ")",
        ContextMenuStrip = menu,
        Visible = true
      };
      trayIcon.MouseClick += (s, e) => {
        if (e.Button == MouseButtons.Left) OpenBrowser(activeUrl);
      };
      trayIcon.DoubleClick += (s, e) => OpenBrowser(activeUrl);

      Application.ApplicationExit += (s, e) => {
        if (trayIcon != null) trayIcon.Visible = false;
        StopServer();
      };
      SystemEvents.SessionEnding += (s, e) => StopServer();

      var hostForm = new HiddenHostForm();
      serverProc.Exited += (s, e) => {
        if (shuttingDown) return;
        try {
          if (trayIcon != null) trayIcon.Visible = false;
        } catch { }
        try { hostForm.BeginInvoke(new Action(() => Application.Exit())); } catch { }
      };

      if (!skipBrowser) {
        OpenBrowser(activeUrl);
        trayIcon.ShowBalloonTip(
          3500,
          "PrintLayout Studio is running",
          "Running quietly in the background (" + activeUrl + "). Right-click this tray icon to stop it.",
          ToolTipIcon.Info
        );
      }

      Application.Run(hostForm);
      return 0;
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

1. Double-click "PrintLayout-Studio.exe".
2. It runs silently in the background (no Command Prompt window) with a tray
   icon near the Windows clock and opens your browser automatically.
3. Click the tray icon anytime to open the app again, or right-click it to
   open your templates folder or choose "Stop & Exit PrintLayout Studio".
4. Saved layout templates are stored in the "data\\templates.json" folder here,
   so moving this folder keeps all your templates intact.
5. Need a console window for logs? Use "Start PrintLayout Studio.bat".
6. No Node.js, internet connection, or installation is required on any Windows 10/11 PC.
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
const cscArgs = [
  '/nologo',
  '/target:winexe',
  '/optimize+',
  '/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll',
  `/out:${join(outDir, 'PrintLayout-Studio.exe')}`,
];
if (existsSync(icoPath)) cscArgs.push(`/win32icon:${icoPath}`);
cscArgs.push(csPath);
execFileSync(cscPath, cscArgs, { stdio: 'inherit' });

const buildMeta = (() => {
  let commit = process.env.GITHUB_SHA || null;
  if (!commit) {
    try {
      commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim() || null;
    } catch {
      commit = null;
    }
  }
  return {
    version: appVersion,
    commit,
    shortCommit: commit ? commit.slice(0, 7) : null,
    builtAt: new Date().toISOString(),
  };
})();
writeFileSync(join(runtimeDir, 'build-info.json'), JSON.stringify(buildMeta, null, 2) + '\n', 'utf8');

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
