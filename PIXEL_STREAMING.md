# Pixel Streaming for Warrior-Kings

This guide lets you play **Warrior-Kings** in a web browser. The game is the Unreal Engine 5.3 Lyra project in this repository (`Lyra.uproject`).

Pixel Streaming does **not** turn the game into a normal website. Unreal Engine still runs the game on your Windows PC and sends the picture and sound to the browser as a video stream. The browser sends keyboard, mouse, and touch input back to the game.

These scripts are written for **Unreal Engine 5.3** and the **UE5.3** branch of Epic's Pixel Streaming Infrastructure. Do not switch that download to a newer branch.

The Pixel Streaming plugin is already enabled in `Lyra.uproject`. The helper scripts live in the `PixelStreaming` folder:

```
Warrior-Kings/
  Lyra.uproject
  PIXEL_STREAMING.md            <- this guide
  PixelStreaming/
    01_Get_PixelStreaming_Infrastructure.bat
    02_Package_Game.bat
    03_Start_PixelStreaming.bat
    .gitignore
  Source/
  Config/
  Content/
```

`PixelStreaming/.gitignore` keeps the downloaded server (`PixelStreaming/Infrastructure/`) out of git. The packaged game is written to `Package/PixelStreaming/`, and the repository already ignores `/Package/`.

## What you need

- **Windows 10 or Windows 11 PC** that will run the game while it is streamed.
- **Unreal Engine 5.3**, installed with the Epic Games Launcher. The usual folder is `C:\Program Files\Epic Games\UE_5.3`.
- **Visual Studio 2022** with the **Game development with C++** workload. This project contains C++ code (`LyraGame` and `LyraEditor`), so packaging has to compile it. In the Visual Studio Installer, also keep the **MSVC** compiler and a **Windows 10 or Windows 11 SDK** selected.
- **A supported graphics card.** Pixel Streaming encodes video on the GPU. Use an NVIDIA card with NVENC, or an AMD card that supports AMF. If the game log says no compatible GPU was found, or that it failed to load the encoder libraries, the GPU or its driver cannot encode the stream.
- **Git for Windows**, from https://git-scm.com/download/win. The first script uses Git to download the server.
- **Internet access** the first time you run the download script. Epic's setup downloads Node.js 18 and builds the player web page. You do not need to install Node.js yourself.
- Enough free disk space. Lyra is a large project, and the packaged build needs several extra gigabytes.

Close the Unreal Editor before packaging.

## Run order

Open the `PixelStreaming` folder and double-click the scripts in this order.

### 1. Download the server

Run `01_Get_PixelStreaming_Infrastructure.bat`.

It clones:

```
git clone --branch UE5.3 --single-branch https://github.com/EpicGamesExt/PixelStreamingInfrastructure.git
```

into `PixelStreaming\Infrastructure`, then runs Epic's `SignallingWebServer\platform_scripts\cmd\setup.bat`. That setup installs Node.js next to the server and builds the player page into `SignallingWebServer\Public\player.html`.

Wait until the window says the infrastructure is ready.

### 2. Package the game

Run `02_Package_Game.bat`.

The script looks for Unreal Engine 5.3 in this order:

1. A folder you pass in, for example `02_Package_Game.bat "D:\Epic Games\UE_5.3"`
2. The `UE_ROOT` environment variable, if you set one
3. The Unreal Engine 5.3 install path saved in the Windows registry
4. `C:\Program Files\Epic Games\UE_5.3`

It packages the **LyraGame** target in the **Development** configuration, which is what this project's packaging settings already use. The result is one of:

```
Package\PixelStreaming\Windows\LyraGame.exe
Package\PixelStreaming\Windows\Lyra\Binaries\Win64\LyraGame-Win64-Development.exe
```

Before cooking, the script tries to import the Warrior-Kings character models. If that import fails, packaging still continues and the game loads the staged model files, or the blockout shapes if those files are missing.

The first package can take 30 minutes or more.

### 3. Start streaming

Run `03_Start_PixelStreaming.bat`.

It starts the signalling and web server in a window titled **Pixel Streaming Server**, waits until that server is listening, then starts the packaged game with the Unreal Engine 5.3 options:

```
-AudioMixer -PixelStreamingIP=127.0.0.1 -PixelStreamingPort=8888
```

`-AudioMixer` is required for game audio to be included in the stream.

Port **80** is a privileged port on Windows. If the server window says it cannot listen on port 80, close the script, right-click `03_Start_PixelStreaming.bat`, and choose **Run as administrator**.

If you do not want a game window, run:

```
03_Start_PixelStreaming.bat offscreen
```

That adds `-RenderOffScreen`. Use it if minimizing the game window stops the stream.

## Browser URL

On the same PC, open:

**http://127.0.0.1/?HoveringMouse=true**

Click the page to connect, then click the **Play** button.

The packaged game opens on the Warrior-Kings title. Click the game view, then use **Read the briefing** or press Enter. After the treaty scene, mouse look needs the cursor captured by the game view. The Warrior-Kings title and briefing need a free cursor, which is why `HoveringMouse=true` is still the address to use.

`HoveringMouse=true` keeps the mouse cursor free. The Warrior-Kings menus need that. If you open `http://127.0.0.1` without that option, the default player locks the mouse for camera look, and clicking menu buttons is awkward. You can also change **Control Scheme** to **Hovering Mouse** in the player settings panel.

The web page is served on port **80**, so the address does not include a port number. The game connects to the server on port **8888**. You do not open port 8888 in the browser.

## Play from another device on the same Wi-Fi

1. Keep the server window and the game running on the Windows PC.
2. Connect the phone, tablet, or other computer to the **same Wi-Fi**.
3. On the Windows PC, the start script prints addresses such as `http://192.168.1.20/?HoveringMouse=true`. Use that address on the other device.
4. If no address is printed, open Command Prompt on the Windows PC, run `ipconfig`, and use the **IPv4 Address** of the Wi-Fi or Ethernet adapter. The address looks like `http://192.168.x.x/?HoveringMouse=true`.

If Windows Firewall asks whether to allow **Node.js** or **LyraGame**, allow access on **private** networks. If the other device cannot connect, allow those apps through the firewall for private networks, and make sure the Wi-Fi is not a guest network that blocks devices from seeing each other.

By default, every connected browser sees the same game and can send input. Two people on two devices share control of one game.

On a phone, a tap is treated as a touch. If a Lyra menu does not respond, open the player settings and turn on **Fake mouse with touches**, or add `FakeMouseWithTouches=true` to the address.

## Troubleshooting

**Git was not found.** Install Git for Windows, then close the script window and open a new one so Windows can see Git.

**The web page was not built.** `SignallingWebServer\Public\player.html` is missing. Run `01_Get_PixelStreaming_Infrastructure.bat` again and read the errors. The first setup needs internet access.

**Unreal Engine 5.3 was not found.** Pass the install folder:

```
02_Package_Game.bat "C:\Program Files\Epic Games\UE_5.3"
```

**Packaging fails while compiling C++.** Install Visual Studio 2022 with **Game development with C++**, including MSVC and a Windows SDK. Then run the package script again.

**Packaging says it cannot find the target.** These scripts package `-target=LyraGame`. Do not switch that to `LyraClient` or `LyraServer`.

**Port 80 is already in use.** Another web server, or an earlier Pixel Streaming server, is using port 80. Close that program. To see what is using the port:

```
netstat -ano | findstr :80
```

**The server cannot listen on port 80.** Right-click `03_Start_PixelStreaming.bat` and choose **Run as administrator**. Also check that IIS, Skype, or another local web server is not already using port 80.

**The browser opens, but the stream never starts.** Check the **Pixel Streaming Server** window for `Streamer connected`. If that line never appears, the game did not connect. Confirm the game was started by `03_Start_PixelStreaming.bat`, and that port 8888 is free.

**There is a picture but no sound.** The game must be started with `-AudioMixer`. The start script already adds that flag. Click the page once, because browsers often block sound until you click.

**The stream freezes when the game window is minimized.** Start with `03_Start_PixelStreaming.bat offscreen`.

**The mouse cannot click Lyra menus.** Open `http://127.0.0.1/?HoveringMouse=true`, or change the player Control Scheme to Hovering Mouse. Press Esc if the stream has locked the mouse.

**The other device cannot open the page.** Use the PC's IPv4 address, not `127.0.0.1`. `127.0.0.1` only works on the PC itself. Allow Node.js through Windows Firewall on private networks, and stay on the same Wi-Fi.

**Click to connect does nothing on a phone.** Tap the page, then tap Play. If menus still ignore taps, enable **Fake mouse with touches** in the player settings.

## Public internet warning

This setup is for **your PC and your local Wi-Fi only**.

Do **not** forward ports 80 or 8888 on your router, and do not put this server on the public internet as it is. The default player page has no login. Anyone who can reach it can watch the stream and control the game. Port 80 is also plain HTTP, so it is not encrypted by the web server.

Streaming to people outside your home network needs extra setup: HTTPS, a login, a TURN server, and firewall rules that expose only what you intend. Read Epic's Pixel Streaming hosting and networking guide, and the security guidelines in the infrastructure repository, before you try that:

- https://github.com/EpicGamesExt/PixelStreamingInfrastructure/blob/UE5.3/Docs/Security-Guidelines.md

## Stopping

Close the game window and the **Pixel Streaming Server** window. If you started the game offscreen, end `LyraGame.exe` or `LyraGame-Win64-Development.exe` in Task Manager.
