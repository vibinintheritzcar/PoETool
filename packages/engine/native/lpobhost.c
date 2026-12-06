/*
** POETool: host functions that Path of Building normally gets from SimpleGraphic.
** Currently: zlib Inflate/Deflate (build codes, timeless jewel lookup tables).
** Mirrors SimpleGraphic's behaviour: zlib streams (with header), nil on failure.
*/
#include <string.h>
#include <zlib.h>
#include "lua.h"
#include "lauxlib.h"

static int ph_inflate(lua_State *L)
{
	size_t len;
	const char *src = luaL_checklstring(L, 1, &len);
	lua_Integer limit = luaL_optinteger(L, 2, 0);
	z_stream zs;
	luaL_Buffer b;
	int ret;

	memset(&zs, 0, sizeof(zs));
	if (inflateInit(&zs) != Z_OK) return 0;
	zs.next_in = (Bytef *)src;
	zs.avail_in = (uInt)len;
	luaL_buffinit(L, &b);
	do {
		char *out = luaL_prepbuffer(&b);
		zs.next_out = (Bytef *)out;
		zs.avail_out = LUAL_BUFFERSIZE;
		ret = inflate(&zs, Z_NO_FLUSH);
		if (limit > 0 && zs.total_out > (uLong)limit) {
			inflateEnd(&zs);
			return luaL_error(L, "POETOOL_BUILD_TOO_LARGE");
		}
		if (ret != Z_OK && ret != Z_STREAM_END) {
			inflateEnd(&zs);
			return 0;
		}
		luaL_addsize(&b, LUAL_BUFFERSIZE - zs.avail_out);
	} while (ret != Z_STREAM_END && (zs.avail_in > 0 || zs.avail_out == 0));
	inflateEnd(&zs);
	if (ret != Z_STREAM_END) return 0; /* truncated input */
	luaL_pushresult(&b);
	return 1;
}

static int ph_deflate(lua_State *L)
{
	size_t len;
	const char *src = luaL_checklstring(L, 1, &len);
	uLongf outLen = compressBound((uLong)len);
	luaL_Buffer b;
	char *out = luaL_buffinitsize(L, &b, (size_t)outLen);
	if (compress2((Bytef *)out, &outLen, (const Bytef *)src, (uLong)len, Z_BEST_COMPRESSION) != Z_OK) return 0;
	luaL_pushresultsize(&b, (size_t)outLen);
	return 1;
}

static const luaL_Reg ph_funcs[] = {
	{ "inflate", ph_inflate },
	{ "deflate", ph_deflate },
	{ NULL, NULL }
};

int luaopen_pobhost(lua_State *L)
{
	luaL_newlib(L, ph_funcs);
	return 1;
}
