# Notices

POETool is a fan-made tool. It is not affiliated with or endorsed by Grinding Gear Games.
Path of Exile and Path of Exile 2 are trademarks of Grinding Gear Games.

POETool's own code is under the MIT license in [LICENSE](LICENSE). Third-party components below keep
their own licenses.

## Third-party software

| Component | Use | License |
|---|---|---|
| [Path of Building Community (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) | Calculation engine and game data, run unchanged | MIT. Copyright (c) 2016 David Gowor and contributors. The full text ships in `vendor/pob2/LICENSE.md` and must accompany any distribution of the engine bundle. |
| Item pictures | Copied from [RePoE](https://github.com/repoe-fork/repoe-fork) (MIT-licensed tool; its data is exported from the game files) into `apps/web/public/item-art/` by `tools/pipeline/item-art.mjs` | Game art © Grinding Gear Games, used under GGG's terms for a free fan site; not covered by POETool's MIT license. |
| Passive tree art (node icons and frames) | Decoded from the textures PoB2 ships in `vendor/pob2/src/TreeData/` into `apps/web/public/catalog/tree-art/` | Game art © Grinding Gear Games, distributed with Path of Building Community. Used to show the passive tree as the game does; not covered by POETool's MIT license. |
| [Lua 5.2.4](https://www.lua.org) | Runtime compiled to WebAssembly (patched for LuaJIT compatibility) | MIT. Copyright (c) 1994–2015 Lua.org, PUC-Rio |
| [luautf8](https://github.com/starwing/luautf8) | `lua-utf8` module required by PoB | MIT |
| [zlib](https://zlib.net) | Inflate/Deflate for build codes | zlib license |
| `bit` module (`packages/engine/native/lbit.c`) | LuaBitOp-compatible API, written for POETool | Same as POETool |
| [PixiJS](https://pixijs.com), [React](https://react.dev) | UI | MIT |
| [Lucide](https://lucide.dev) (`lucide-react`) | Interface icons | ISC. Copyright (c) Lucide Contributors |
| [Archivo](https://github.com/Omnibus-Type/Archivo) | Interface typeface (variable, weight and width axes), self-hosted in `apps/web/src/assets/fonts/` | SIL Open Font License 1.1. Copyright 2020 The Archivo Project Authors |
