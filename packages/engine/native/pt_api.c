/*
** POETool: the C API that JavaScript uses to drive the embedded Lua state.
** Everything crosses the boundary as strings (XML in, JSON out), which keeps the
** bridge tiny and lets the same Lua API run unchanged on native LuaJIT.
*/
#include <stdlib.h>
#include <string.h>
#include <emscripten/emscripten.h>
#include "lua.h"
#include "lualib.h"
#include "lauxlib.h"

int luaopen_bit(lua_State *L);
int luaopen_utf8(lua_State *L); /* luautf8, required as "lua-utf8" */
int luaopen_pobhost(lua_State *L);

static lua_State *L = NULL;
static char *result = NULL;
static size_t resultLen = 0;

static void set_result(const char *s, size_t n)
{
	free(result);
	result = (char *)malloc(n + 1);
	memcpy(result, s, n);
	result[n] = 0;
	resultLen = n;
}

static int traceback(lua_State *L)
{
	const char *msg = lua_tostring(L, 1);
	luaL_traceback(L, L, msg ? msg : "(non-string error)", 1);
	return 1;
}

/* Runs the function on top of the stack (with nargs args below it) under a traceback handler. */
static int protected_call(int nargs)
{
	int base = lua_gettop(L) - nargs;
	int status;
	size_t n;
	const char *s;
	lua_pushcfunction(L, traceback);
	lua_insert(L, base);
	status = lua_pcall(L, nargs, 1, base);
	s = lua_tolstring(L, -1, &n);
	if (s) set_result(s, n); else set_result("", 0);
	lua_settop(L, base - 1);
	return status;
}

EMSCRIPTEN_KEEPALIVE int pt_init(void)
{
	if (L) lua_close(L);
	L = luaL_newstate();
	if (!L) return -1;
	luaL_openlibs(L);
	luaL_requiref(L, "bit", luaopen_bit, 1); /* global `bit`, like LuaJIT */
	lua_pop(L, 1);
	luaL_getsubtable(L, LUA_REGISTRYINDEX, "_PRELOAD");
	lua_pushcfunction(L, luaopen_utf8);
	lua_setfield(L, -2, "lua-utf8");
	lua_pushcfunction(L, luaopen_pobhost);
	lua_setfield(L, -2, "pobhost");
	lua_pop(L, 1);
	return 0;
}

/* Loads and runs a Lua file. Returns 0 on success; error text via pt_result(). */
EMSCRIPTEN_KEEPALIVE int pt_dofile(const char *path)
{
	int status = luaL_loadfile(L, path);
	if (status != LUA_OK) {
		size_t n;
		const char *s = lua_tolstring(L, -1, &n);
		set_result(s ? s : "load error", s ? n : 10);
		lua_pop(L, 1);
		return status;
	}
	return protected_call(0);
}

/* Calls the global `poetool_call(name, payload)` and stores its string result. */
EMSCRIPTEN_KEEPALIVE int pt_call(const char *name, const char *payload, int payloadLen)
{
	lua_getglobal(L, "poetool_call");
	lua_pushstring(L, name);
	lua_pushlstring(L, payload, (size_t)payloadLen);
	return protected_call(2);
}

EMSCRIPTEN_KEEPALIVE const char *pt_result(void) { return result; }
EMSCRIPTEN_KEEPALIVE int pt_result_len(void) { return (int)resultLen; }
EMSCRIPTEN_KEEPALIVE int pt_memory_kb(void) { return L ? lua_gc(L, LUA_GCCOUNT, 0) : 0; }
