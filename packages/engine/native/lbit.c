/*
** POETool: `bit` module compatible with LuaBitOp / LuaJIT's built-in `bit` library.
** Path of Building targets LuaJIT and uses `bit.*` as a global. Lua 5.2 only ships
** `bit32` (unsigned results), so this provides LuaJIT semantics: operands are
** normalised to 32-bit integers with the 2^52+2^51 rounding trick (as lj_num2bit
** does) and results are returned as *signed* 32-bit numbers.
*/
#include <stdint.h>
#include "lua.h"
#include "lauxlib.h"

typedef int32_t SBits;
typedef uint32_t UBits;

static UBits barg(lua_State *L, int idx)
{
	union { lua_Number n; uint64_t b; } bn;
	bn.n = luaL_checknumber(L, idx);
	bn.n += 6755399441055744.0; /* 2^52 + 2^51 */
	return (UBits)bn.b;          /* low 32 bits, endian-independent */
}

#define BRET(b) lua_pushnumber(L, (lua_Number)(SBits)(b)); return 1;

static int bit_tobit(lua_State *L) { BRET(barg(L, 1)) }
static int bit_bnot(lua_State *L) { BRET(~barg(L, 1)) }

#define BIT_OP(func, opr) \
	static int func(lua_State *L) { \
		int i; UBits b = barg(L, 1); \
		for (i = lua_gettop(L); i > 1; i--) b opr barg(L, i); \
		BRET(b) \
	}
BIT_OP(bit_band, &=)
BIT_OP(bit_bor, |=)
BIT_OP(bit_bxor, ^=)

static UBits brol(UBits b, UBits n) { return n ? (b << n) | (b >> (32 - n)) : b; }
static UBits bror(UBits b, UBits n) { return n ? (b >> n) | (b << (32 - n)) : b; }

static int bit_lshift(lua_State *L) { UBits b = barg(L, 1), n = barg(L, 2) & 31; BRET(b << n) }
static int bit_rshift(lua_State *L) { UBits b = barg(L, 1), n = barg(L, 2) & 31; BRET(b >> n) }
static int bit_arshift(lua_State *L) { UBits b = barg(L, 1), n = barg(L, 2) & 31; BRET((UBits)((SBits)b >> n)) }
static int bit_rol(lua_State *L) { UBits b = barg(L, 1), n = barg(L, 2) & 31; BRET(brol(b, n)) }
static int bit_ror(lua_State *L) { UBits b = barg(L, 1), n = barg(L, 2) & 31; BRET(bror(b, n)) }

static int bit_bswap(lua_State *L)
{
	UBits b = barg(L, 1);
	b = (b >> 24) | ((b >> 8) & 0xff00) | ((b & 0xff00) << 8) | (b << 24);
	BRET(b)
}

static int bit_tohex(lua_State *L)
{
	UBits b = barg(L, 1);
	SBits n = lua_isnoneornil(L, 2) ? 8 : (SBits)barg(L, 2);
	const char *hexdigits = "0123456789abcdef";
	char buf[8];
	int i;
	if (n < 0) { n = -n; hexdigits = "0123456789ABCDEF"; }
	if (n > 8) n = 8;
	for (i = (int)n; --i >= 0;) { buf[i] = hexdigits[b & 15]; b >>= 4; }
	lua_pushlstring(L, buf, (size_t)n);
	return 1;
}

static const luaL_Reg bit_funcs[] = {
	{ "tobit", bit_tobit }, { "bnot", bit_bnot }, { "band", bit_band },
	{ "bor", bit_bor }, { "bxor", bit_bxor }, { "lshift", bit_lshift },
	{ "rshift", bit_rshift }, { "arshift", bit_arshift }, { "rol", bit_rol },
	{ "ror", bit_ror }, { "bswap", bit_bswap }, { "tohex", bit_tohex },
	{ NULL, NULL }
};

int luaopen_bit(lua_State *L)
{
	luaL_newlib(L, bit_funcs);
	return 1;
}
