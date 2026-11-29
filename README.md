<div align="center">

<img src="brand/icon/icon.svg" width="88" alt="Mast">

# Mast

A browser for deep work that lets you block distractions for good.

[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-2b2b2b)](LICENSE)
[![Chromium 158](https://img.shields.io/badge/Chromium-158-2b2b2b)](browser/chromium_version.txt)
[![Linux](https://img.shields.io/badge/platform-Linux-2b2b2b)](#install)

[Install](#install) · [What it does](#what-it-does) · [Build](#build) · [Licence](#licence)

<img src=".github/readme/newtab-top.jpg" alt="Mast's tab row: the tabs, the address bar and the window buttons share one row over the painting" width="100%">
<img src=".github/readme/newtab-bottom.jpg" alt="Mast's new tab page: saved sites on the left and a running block, &quot;Blocked until 10:15 AM&quot;" width="100%">

</div>

## Install

```sh
curl -fsSL https://github.com/mast-browser/mast/releases/latest/download/install.sh | sh
```

64-bit Linux. On Debian, Ubuntu, Fedora and openSUSE, updates then come with the system's own.

### NixOS

Add Mast to your flake:

```nix
# flake.nix
inputs.mast = {
  url = "github:mast-browser/mast";
  inputs.nixpkgs.follows = "nixpkgs";
};

# configuration.nix (with inputs passed to your modules)
environment.systemPackages = [ inputs.mast.packages.x86_64-linux.default ];
```

Update it with the rest of your system: `nix flake update mast`, then `nixos-rebuild switch`.
To try it first: `nix run github:mast-browser/mast`.

## What it does

- **Block**: pick a length of time and every distraction category closes until it's over.
- **YouTube your way**: allow it, block Shorts, allow music only, or block it all.
- **Your own categories**: add sites to Mast's lists, or make lists of your own.
- **No Google by default**: Mast turns off Chromium's Google services itself, each one listed with its reason in [`privacy.json`](browser/privacy.json), and checks every release for new ones. Chrome extensions still work.

## Build

The browser is built on a rented server from `browser/` (see [`browser/docs/RELEASING.md`](browser/docs/RELEASING.md)).

## Licence

[GPL-3.0](LICENSE). Mast builds on Chromium, whose code keeps its BSD-style notices. The built-in backgrounds are public-domain paintings ([credits](browser/wallpapers/CREDITS.md)).
