-- POETool engine host
--
-- Boots Path of Building PoE2 headless on either native LuaJIT (the runtime PoB ships
-- with, used as the reference) or Lua 5.2 compiled to WebAssembly (what the app uses).
-- Must run with the working directory set to PoB2's src/ folder.
--
-- PoB2's own HeadlessWrapper.lua (MIT, (c) David Gowor and PoB contributors) is loaded
-- unchanged; this file only adds runtime shims before it and an API after it.
-- Never patch PoB code here: differences between runtimes are fixed in the shims.

local isLuaJIT = type(jit) == "table" and type(jit.version) == "string"
POETOOL_RUNTIME = isLuaJIT and jit.version or _VERSION

package.path = "../runtime/lua/?.lua;../runtime/lua/?/init.lua;" .. package.path

---------------------------------------------------------------------------
-- LuaJIT compatibility shims for plain Lua 5.2
---------------------------------------------------------------------------
if not isLuaJIT then
	jit = {
		version = _VERSION, arch = "wasm32", os = "Emscripten",
		opt = { start = function() end },
		on = function() end, off = function() end, flush = function() end,
		status = function() return false end,
	}
	package.loaded.jit = jit
end

if not isLuaJIT then
	-- Lua 5.2 returns (thread, true) in the main thread; LuaJIT/5.1 return nil.
	-- PoB uses coroutine.running() to decide whether it may yield.
	local running = coroutine.running
	coroutine.running = function()
		local co, isMain = running()
		if isMain then return nil end
		return co
	end
end

-- The standalone interpreter defines `arg`; an embedded Lua state does not.
if arg == nil then
	arg = { [0] = "host.lua" }
end

if not setfenv then
	-- Lua 5.2 replaced function environments with an environment upvalue. Our runtime
	-- names it "(env)" (see native/patch-lua.py) so `_ENV` stays an ordinary name, as in LuaJIT.
	function setfenv(fn, env)
		local i = 1
		while true do
			local name = debug.getupvalue(fn, i)
			if name == "(env)" or name == "_ENV" then
				debug.upvaluejoin(fn, i, function() return env end, 1)
				break
			elseif not name then
				break
			end
			i = i + 1
		end
		return fn
	end
end

---------------------------------------------------------------------------
-- Boot PoB2
---------------------------------------------------------------------------
dofile("HeadlessWrapper.lua")

if not build then
	error("PoB failed to start: " .. tostring(launch and launch.promptMsg))
end

-- Real compression when the host provides it (WebAssembly build links zlib).
do
	local ok, pobhost = pcall(require, "pobhost")
	if ok and type(pobhost) == "table" then
		Inflate = pobhost.inflate
		Deflate = pobhost.deflate
	end
end

---------------------------------------------------------------------------
-- Deterministic JSON (sorted keys, full-precision numbers) for parity diffs
---------------------------------------------------------------------------
local format, concat, sort = string.format, table.concat, table.sort

local escapes = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
local function quote(s)
	return '"' .. s:gsub('[%c"\\]', function(c)
		return escapes[c] or format("\\u%04x", c:byte())
	end) .. '"'
end

local function encodeNumber(v)
	if v ~= v then return '"nan"' end
	if v == math.huge then return '"inf"' end
	if v == -math.huge then return '"-inf"' end
	return format("%.17g", v)
end

local encode
function encode(v)
	local t = type(v)
	if t == "number" then return encodeNumber(v)
	elseif t == "string" then return quote(v)
	elseif t == "boolean" then return tostring(v)
	elseif t == "table" then
		local keys = { }
		for k in pairs(v) do keys[#keys + 1] = tostring(k) end
		sort(keys)
		local parts = { }
		for i, k in ipairs(keys) do
			local val = v[k]
			if val == nil then val = v[tonumber(k)] end
			parts[i] = quote(k) .. ":" .. encode(val)
		end
		return "{" .. concat(parts, ",") .. "}"
	end
	return "null"
end

-- Flattens nested output tables into "a.b.c" keys, keeping only scalars.
local function flatten(src, prefix, dst, depth, seen)
	if depth > 4 or seen[src] then return end
	seen[src] = true
	for k, v in pairs(src) do
		local key = prefix .. tostring(k)
		local t = type(v)
		if t == "number" or t == "string" or t == "boolean" then
			dst[key] = v
		elseif t == "table" then
			flatten(v, key .. ".", dst, depth + 1, seen)
		end
	end
end

---------------------------------------------------------------------------
-- API (everything is string in, string out)
---------------------------------------------------------------------------
poetool = { }

function poetool.info()
	return encode({
		runtime = POETOOL_RUNTIME,
		pobVersion = launch.versionNumber,
		treeVersion = build.spec and build.spec.treeVersion or nil,
	})
end

function poetool.new_build()
	newBuild()
	return "ok"
end

function poetool.load_xml(xml)
	loadBuildFromXML(xml, "POETool")
	return "ok"
end

-- Loads a PoB build code (base64url of zlib-compressed XML), decoded exactly as PoB's import tab does.
function poetool.load_code(code)
	code = code:gsub("%s", "")
	local xml = Inflate(common.base64.decode(code:gsub("-", "+"):gsub("_", "/")))
	if not xml or xml == "" then error("Not a valid Path of Building code") end
	return poetool.load_xml(xml)
end

-- Output keys that hold references to game objects rather than calculated values.
-- Req*Item names the item/gem with the highest attribute requirement; on ties PoB picks
-- by pairs() order, which is randomised per run on both LuaJIT and Lua 5.2, so even
-- native PoB is not deterministic here. The requirement numbers themselves (ReqStr...) stay.
local referenceKeys = { ReqStrItem = true, ReqDexItem = true, ReqIntItem = true }

function poetool.output()
	local flat = { }
	local values = { }
	for k, v in pairs(build.calcsTab.mainOutput) do
		if not referenceKeys[k] then values[k] = v end
	end
	flatten(values, "", flat, 1, { })
	return encode(flat)
end

function poetool.export_xml()
	return build:SaveDB("code")
end

function poetool.export_code()
	return (common.base64.encode(Deflate(build:SaveDB("code"))):gsub("+", "-"):gsub("/", "_"))
end

-- Headline numbers and identity of the loaded build.
function poetool.summary()
	local out = build.calcsTab.mainOutput
	local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	local skillName = mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.grantedEffect.name or nil
	local stats = { }
	for _, key in ipairs({ "CombinedDPS", "TotalDPS", "FullDPS", "Life", "EnergyShield", "Mana", "Spirit", "TotalEHP",
		"Armour", "Evasion", "FireResist", "ColdResist", "LightningResist", "ChaosResist" }) do
		stats[key] = out[key]
	end
	return encode({
		className = build.spec.curClassName,
		ascendancy = build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = skillName,
		stats = stats,
	})
end

-- JSON with real arrays for sequences (the parity encoder above writes every table as an object).
local function toJson(v)
	if type(v) ~= "table" then return encode(v) end
	if next(v) == nil then return "[]" end
	if #v > 0 then
		local parts = { }
		for i = 1, #v do parts[i] = toJson(v[i]) end
		return "[" .. concat(parts, ",") .. "]"
	end
	local keys = { }
	for k in pairs(v) do keys[#keys + 1] = tostring(k) end
	sort(keys)
	local parts = { }
	for i, k in ipairs(keys) do parts[i] = quote(k) .. ":" .. toJson(v[k]) end
	return "{" .. concat(parts, ",") .. "}"
end

-- A mod line as the item tooltip shows it, without PoB's colour codes.
local function plainModLine(modLine, item)
	if modLine.variantList and item.variant and not modLine.variantList[item.variant] then return nil end
	local ok, line = pcall(itemLib.formatModLine, modLine)
	if not ok or type(line) ~= "string" then return nil end
	line = line:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):gsub("\n", " ")
	if line == "" then return nil end
	return line
end

-- Equipped gear and skill gems, for the gear/skills views and build-to-build differences.
-- Read-only: walks PoB's item and skill tabs, never changes the build.
function poetool.details()
	local gear = { }
	local itemsTab = build.itemsTab
	for _, slot in ipairs(itemsTab.orderedSlots) do
		local name = slot.slotName
		local skip = slot.nodeId or name:find("Swap") or name:find("Jewel") or name:find("Socket") or name:find("Flask") or name:find("Charm")
		local item = not skip and slot.selItemId and slot.selItemId ~= 0 and itemsTab.items[slot.selItemId]
		if item then
			local mods = { }
			for _, list in ipairs({ item.implicitModLines or { }, item.explicitModLines or { } }) do
				for _, modLine in ipairs(list) do
					local line = plainModLine(modLine, item)
					if line then mods[#mods + 1] = line end
				end
			end
			gear[#gear + 1] = {
				slot = name,
				name = item.title or item.name or "?",
				base = item.baseName or item.name or "?",
				rarity = item.rarity or "NORMAL",
				mods = mods,
			}
		end
	end

	local skills = { }
	local skillsTab = build.skillsTab
	for index, group in ipairs(skillsTab.socketGroupList or { }) do
		local active, supports = nil, { }
		for _, gem in ipairs(group.gemList or { }) do
			local gemData = gem.gemData
			if gemData and gemData.name and gem.enabled ~= false then
				local granted = gemData.grantedEffect
				if (granted and granted.support) or (gemData.tags and gemData.tags.support) then
					supports[#supports + 1] = gemData.name
				elseif not active then
					active = gemData.name
				end
			end
		end
		if active then
			skills[#skills + 1] = {
				skill = active,
				supports = supports,
				main = index == build.mainSocketGroup,
				enabled = group.enabled ~= false,
			}
		end
	end

	return toJson({ gear = gear, skills = skills })
end

function poetool.allocated_nodes()
	local ids = { }
	for id in pairs(build.spec.allocNodes) do ids[#ids + 1] = id end
	table.sort(ids)
	return "[" .. table.concat(ids, ",") .. "]"
end

-- Runs a full garbage collection and returns the live Lua heap in KB.
function poetool.gc()
	collectgarbage("collect")
	return tostring(math.floor(collectgarbage("count")))
end

-- Development only: run a Lua snippet inside the engine and return its result.
function poetool.eval(code)
	local fn = assert((loadstring or load)(code, "=eval"))
	return tostring(fn())
end

function poetool_call(name, payload)
	local fn = poetool[name]
	if not fn then error("unknown poetool call: " .. tostring(name)) end
	return fn(payload)
end
