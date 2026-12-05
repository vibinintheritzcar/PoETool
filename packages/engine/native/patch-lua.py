"""Patches Lua 5.2.4's standard library to match LuaJIT (5.1) behaviour where PoB relies on it.

Each patch must match exactly once, so an upstream change can never be patched silently wrong.
Usage: python3 patch-lua.py <lua-src-dir>
"""
import sys
from pathlib import Path

src = Path(sys.argv[1])

PATCHES = [
    (
        "lstate.c",
        "fixed string-hash seed so pairs() order (and any PoB tie-break) is reproducible run to run",
        "#define luai_makeseed()\t\tcast(unsigned int, time(NULL))",
        "#define luai_makeseed()\t\t0u  /* POETool: deterministic runs */",
    ),
    (
        "luaconf.h",
        "_ENV is an ordinary name in LuaJIT; PoB's dkjson declares `local _ENV = nil` and still uses globals",
        '#define LUA_ENV\t\t"_ENV"',
        '#define LUA_ENV\t\t"(env)"  /* POETool: not writable as an identifier, as in LuaJIT */',
    ),
    (
        "lstrlib.c",
        "gsub replacement: LuaJIT/5.1 turn '%x' into 'x'; 5.2 raises an error",
        """      if (!isdigit(uchar(news[i]))) {
        if (news[i] != L_ESC)
          luaL_error(ms->L, "invalid use of " LUA_QL("%c")
                           " in replacement string", L_ESC);
        luaL_addchar(b, news[i]);
      }""",
        """      if (!isdigit(uchar(news[i]))) {
        luaL_addchar(b, news[i]);  /* POETool: LuaJIT semantics */
      }""",
    ),
    (
        "lstrlib.c",
        "string.format: helper converting floats to int64 like LuaJIT on x86-64 (cvttsd2si)",
        "static int str_format (lua_State *L) {",
        """/* POETool: float -> int64 as LuaJIT does on x86-64 (cvttsd2si):
** NaN, infinities and out-of-range values become INT64_MIN. */
static long long poetool_num2i64 (lua_Number n) {
  if (!(n >= -9223372036854775808.0 && n < 9223372036854775808.0))
    return (-9223372036854775807LL - 1);
  return (long long)n;
}

static int str_format (lua_State *L) {""",
    ),
    (
        "lstrlib.c",
        "string.format %d: LuaJIT formats NaN/inf/huge values; 5.2 raises an error",
        """          LUA_INTFRM_T ni = (LUA_INTFRM_T)n;
          lua_Number diff = n - (lua_Number)ni;
          luaL_argcheck(L, -1 < diff && diff < 1, arg,
                        "not a number in proper range");""",
        """          LUA_INTFRM_T ni = poetool_num2i64(n);  /* POETool: LuaJIT semantics */""",
    ),
    (
        "lstrlib.c",
        "string.format %u/%x/%o: LuaJIT wraps negative/huge values; 5.2 raises an error",
        """          unsigned LUA_INTFRM_T ni = (unsigned LUA_INTFRM_T)n;
          lua_Number diff = n - (lua_Number)ni;
          luaL_argcheck(L, -1 < diff && diff < 1, arg,
                        "not a non-negative number in proper range");""",
        """          unsigned LUA_INTFRM_T ni = (unsigned LUA_INTFRM_T)(n >= 9223372036854775808.0
            ? poetool_num2i64(n - 18446744073709551616.0)
            : poetool_num2i64(n));  /* POETool: LuaJIT semantics */""",
    ),
    (
        "ltablib.c",
        "table.insert: LuaJIT does not bounds-check the position; 5.2 raises an error",
        """      luaL_argcheck(L, 1 <= pos && pos <= e, 2, "position out of bounds");\n""",
        """      /* POETool: no bounds check, as in LuaJIT */\n""",
    ),
    (
        "ltablib.c",
        "table.remove: LuaJIT does not bounds-check the position; 5.2 raises an error",
        """  if (pos != size)  /* validate 'pos' if given */
    luaL_argcheck(L, 1 <= pos && pos <= size + 1, 1, "position out of bounds");\n""",
        """  /* POETool: no bounds check, as in LuaJIT */\n""",
    ),
]

for filename, why, old, new in PATCHES:
    path = src / filename
    text = path.read_text()
    count = text.count(old)
    if count != 1:
        sys.exit(f"patch-lua: expected exactly one match in {filename} ({why}), found {count}")
    path.write_text(text.replace(old, new))
    print(f"patched {filename}: {why}")
