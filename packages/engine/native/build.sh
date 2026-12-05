#!/usr/bin/env bash
# Builds the engine runtime: Lua 5.2 + bit + lua-utf8 + zlib host functions -> WebAssembly.
# Runs inside the emscripten/emsdk Docker image (see tools/pipeline/build-wasm.mjs).
set -euo pipefail
cd "$(dirname "$0")/.."   # packages/engine

LUA_VER=5.2.4
LUA_SHA256=b9e2e4aad6789b3b63a056d442f7b39f0ecfca3ae0f1fc0ae4e9614401b69f4b
UTF8_VER=0.1.6
UTF8_SHA256=b76873b4afb09abd00508a66887ae1658492078869f9414c334dea35b5769656

CACHE=.cache
OUT=wasm
mkdir -p "$CACHE" "$OUT"

fetch() { # url file expected_sha256
	local url=$1 file=$2 expected=$3
	[ -f "$file" ] || curl -fsSL "$url" -o "$file"
	local actual
	actual=$(sha256sum "$file" | cut -d' ' -f1)
	if [ -n "$expected" ] && [ "$expected" != "$actual" ]; then
		echo "SHA-256 mismatch for $file: expected $expected, got $actual" >&2
		rm -f "$file"
		exit 1
	fi
	echo "$file sha256=$actual"
}

fetch "https://www.lua.org/ftp/lua-$LUA_VER.tar.gz" "$CACHE/lua-$LUA_VER.tar.gz" "$LUA_SHA256"
fetch "https://github.com/starwing/luautf8/archive/refs/tags/$UTF8_VER.tar.gz" "$CACHE/luautf8-$UTF8_VER.tar.gz" "$UTF8_SHA256"
# Always start from pristine sources so patches apply exactly once.
BUILD="$CACHE/build"
rm -rf "$BUILD" && mkdir -p "$BUILD"
tar -xzf "$CACHE/lua-$LUA_VER.tar.gz" -C "$BUILD"
tar -xzf "$CACHE/luautf8-$UTF8_VER.tar.gz" -C "$BUILD"

LUA_SRC="$BUILD/lua-$LUA_VER/src"
UTF8_SRC="$BUILD/luautf8-$UTF8_VER"
python3 native/patch-lua.py "$LUA_SRC"
LUA_CORE="lapi lcode lctype ldebug ldo ldump lfunc lgc llex lmem lobject lopcodes lparser lstate lstring ltable ltm lundump lvm lzio lauxlib lbaselib lbitlib lcorolib ldblib liolib lmathlib loslib lstrlib ltablib loadlib linit"
SOURCES=""
for f in $LUA_CORE; do SOURCES="$SOURCES $LUA_SRC/$f.c"; done
SOURCES="$SOURCES $UTF8_SRC/lutf8lib.c native/lbit.c native/lpobhost.c native/pt_api.c"

# LUA_USE_LONGLONG: string.format("%d") must use 64-bit integers like LuaJIT (long is 32-bit on wasm32).
CFLAGS="-O3 -DLUA_COMPAT_ALL -DLUA_USE_LONGLONG -I$LUA_SRC -sUSE_ZLIB=1 -sSUPPORT_LONGJMP=wasm"

emcc $CFLAGS $SOURCES -o "$OUT/pob-lua.mjs" \
	-sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createPobLua \
	-sENVIRONMENT=web,worker,node \
	-sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=128MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=8MB \
	-sFORCE_FILESYSTEM=1 \
	-sEXPORTED_FUNCTIONS=_pt_init,_pt_dofile,_pt_call,_pt_result,_pt_result_len,_pt_memory_kb,_malloc,_free \
	-sEXPORTED_RUNTIME_METHODS=FS,UTF8ToString,stringToUTF8,lengthBytesUTF8,HEAPU8

ls -la "$OUT"
